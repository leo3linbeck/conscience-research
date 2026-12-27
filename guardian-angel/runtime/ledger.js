'use strict';
const fs = require('node:fs');
// Single protected service writer. No payloads, reasoning, credentials or bearer tokens.
class Ledger {
  constructor(file, { assertOwned = () => {} } = {}) {
    this.assertOwned = assertOwned;
    assertOwned();
    this.file = file;
    this.failed = false;
    if (fs.existsSync(file)) {
      const stat = fs.lstatSync(file);
      this.identity = stat;
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.uid !== process.getuid() || (stat.mode & 0o077)) throw Error('unsafe ledger file');
    }
    const content = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (content && !content.endsWith('\n')) throw Error('incomplete ledger');
    this.records = content ? content.slice(0, -1).split('\n').map(JSON.parse) : [];
    this.records.forEach((r, i) => { if (r.sequence !== i + 1 || r.schemaVersion !== 1) throw Error('invalid ledger'); });
  }
  append(event) {
    if (this.failed) throw Error('ledger unavailable');
    this.assertOwned();
    const record = { ...event, schemaVersion: 1, sequence: this.records.length + 1, wallTime: new Date().toISOString() };
    let fd;
    try {
      fd = fs.openSync(this.file, fs.constants.O_APPEND | fs.constants.O_CREAT | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid() || (stat.mode & 0o077) || (this.identity && (stat.ino !== this.identity.ino || stat.dev !== this.identity.dev))) throw Error('ledger identity changed');
      this.identity = stat;
      fs.writeFileSync(fd, JSON.stringify(record) + '\n');
      fs.fsyncSync(fd);
      const directory = fs.openSync(require('node:path').dirname(this.file), 'r');
      try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
      this.records.push(record);
    } catch (e) { this.failed = true; throw e; }
    finally { if (fd !== undefined) fs.closeSync(fd); }
    return record;
  }
}
module.exports = { Ledger };
