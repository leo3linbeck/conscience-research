'use strict';
const fs = require('node:fs');
const path = require('node:path');

function validateProfile(profile) {
  if (profile?.schemaVersion !== 1) throw Error('unsupported isolation profile');
  const { actorUid, serviceUid, principalUid } = profile;
  if (![actorUid, serviceUid, principalUid].every(n => Number.isSafeInteger(n) && n > 0) || new Set([actorUid, serviceUid, principalUid]).size !== 3) throw Error('distinct non-root actor, service and principal identities required');
  for (const name of ['stateDirectory', 'codeDirectory', 'configFile', 'nodeExecutable', 'clockArtifact']) {
    if (typeof profile[name] !== 'string' || !path.isAbsolute(profile[name]) || profile[name].includes('\0') || path.normalize(profile[name]) !== profile[name]) throw Error(`invalid ${name}`);
  }
  return structuredClone(profile);
}

// Read-only necessary-condition checks; never an authorization to deploy.
// Metadata dependencies are injected only by trusted tests, not by request data.
function inspectIsolation(input, { stat = fs.lstatSync, aclStatus, euid = process.geteuid() } = {}) {
  const profile = validateProfile(input), findings = [], checked = new Set();
  if (euid !== profile.serviceUid) findings.push({ code: 'wrong-service-identity' });
  if (!aclStatus) {
    if (process.platform !== 'darwin') aclStatus = () => 'unknown';
    else {
      try { aclStatus = require('./native/build/isolation.node').aclStatus; }
      catch { aclStatus = () => 'unknown'; }
    }
  }
  for (const name of ['stateDirectory', 'codeDirectory', 'configFile', 'nodeExecutable', 'clockArtifact']) {
    const target = profile[name];
    let current = target;
    while (true) {
      const key = name + ':' + current;
      if (!checked.has(key)) {
        checked.add(key);
        try {
          const s = stat(current);
          if (s.isSymbolicLink()) findings.push({ code: 'symlink', path: current });
          if (!s.isDirectory() && !(current === target && !name.endsWith('Directory') && s.isFile())) findings.push({ code: 'wrong-file-type', path: current });
          // Code/config/runtime must be administrator-owned; service-owned state.
          const allowed = name === 'stateDirectory' ? [0, profile.serviceUid] : [0];
          if (!allowed.includes(s.uid)) findings.push({ code: 'untrusted-owner', path: current });
          if (s.mode & 0o022) findings.push({ code: 'group-or-other-writable', path: current });
          if (current === target && name === 'stateDirectory' && (s.uid !== profile.serviceUid || (s.mode & 0o077))) findings.push({ code: 'state-not-private', path: current });
          if (s.isFile() && s.nlink !== 1) findings.push({ code: 'hardlinked-file', path: current });
          const acl = aclStatus(current);
          if (acl !== 'none') findings.push({ code: acl === 'present' ? 'extended-acl-needs-review' : 'acl-unknown', path: current });
        } catch { findings.push({ code: 'metadata-unavailable', path: current }); }
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return { schemaVersion: 1, filesystemChecksPassed: findings.length === 0, deploymentReady: false, findings,
    remainingGates: ['kernel-authenticated-transport', 'signed-principal-client', 'actor-ui-and-debug-isolation', 'cross-identity-enforcement-test', 'release-sleep-reboot-test'] };
}
if (require.main === module) {
  try {
    const report = inspectIsolation(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.filesystemChecksPassed ? 0 : 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validateProfile, inspectIsolation };
