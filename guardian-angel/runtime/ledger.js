'use strict';
const fs = require('node:fs');
// Single protected service writer. No payloads, reasoning, credentials or bearer tokens.
class Ledger {
  constructor(file) {
    this.file = file;
    this.failed = false;
    this.records = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
    this.records.forEach((r, i) => { if (r.sequence !== i + 1 || r.schemaVersion !== 1) throw Error('invalid ledger'); });
  }
  append(event) {
    if (this.failed) throw Error('ledger unavailable');
    const record = { ...event, schemaVersion: 1, sequence: this.records.length + 1, wallTime: new Date().toISOString() };
    let fd;
    try {
      fd = fs.openSync(this.file, 'a', 0o600);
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
