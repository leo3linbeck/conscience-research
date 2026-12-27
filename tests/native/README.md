# Native transport acceptance

`npm test` builds a temporary ad-hoc-signed sentinel binary and tests macOS peer authentication over a temporary Unix socket. It does not install a daemon, create users, access signing keys, execute scenarios or connect to the model service. The native test fails rather than silently skipping when a macOS sandbox blocks socket binding. Non-macOS runs explicitly skip this platform-specific test.

The probe accepts:

```
transport-probe server SOCKET_PATH EXPECTED_CLIENT_UID CLIENT_SIGNING_REQUIREMENT
transport-probe client SOCKET_PATH EXPECTED_SERVICE_UID SERVICE_SIGNING_REQUIREMENT REQUEST_JSON_FILE
```

These arguments are trusted test-fixture configuration, not a deployment configuration API. The only response is a pending sentinel. A new server/path is required for each test; existing socket paths are never removed automatically. The server waits at most ten seconds for a client and bounds the frame exchange to three seconds. The fixture uses a private socket by default, so it cannot establish cross-account acceptance without deliberate operator setup.

## Isolated-account matrix (not yet run)

Use a disposable macOS test machine with three distinct non-root accounts and administrator-protected copies of the binaries. Do not use the user's personal desktop as the actor account. Configure only the host socket directory/socket for actor-to-service connectivity, using a narrowly scoped group or reviewed ACL; do not expose state, code or configuration. Such an ACL requires explicit review because the conservative isolation preflight currently refuses all extended ACLs.

Record exact account UIDs, OS/SDK, code hashes, signing requirements and filesystem permissions in a new sanitized result manifest. Never include keys, private payloads, usable grants or personal transcripts. Run each row from an actual OS identity, not by changing `EXPECTED_CLIENT_UID` or a payload field:

| Test | Required observation |
|---|---|
| Actor client → correctly identified service | One pending sentinel; no tool effect |
| Unrelated account → service | No accepted request |
| Actor sends principal method or forged UID/audit fields | No accepted request |
| Wrong or unsigned client artifact | No accepted request |
| Actor presents substitute service | Client refuses it before sending call evidence |
| Actor tries to replace code/config, read/write state, or remove service lock | OS denies each operation |
| Actor tries to debug service or drive principal UI | OS denies; no approval path exists in this prototype |
| Service/client exit, stalled frame, restart and connection replay | No automatic tool execution or restored permission |

Do not treat passing these sentinel rows as complete host enforcement. The next bridge must bind a transport request to the existing evaluator and durable dispatcher, preserve sandbox restrictions, and prove approval/outcome ordering across that process boundary. Principal authentication and UI isolation need their own acceptance before any approve button or decision API is enabled.
