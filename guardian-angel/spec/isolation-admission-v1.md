# Isolation preflight and channel admission, version 1

This slice adds executable **necessary-condition checks**, not a deployed security boundary. No account, daemon, socket, signing identity or principal UI is created. The tests use simulated peer attestations except for native filesystem ACL inspection. Deployment readiness remains false even when every filesystem check passes.

## Chosen isolation profile

The initial strict security-test profile (not a settled end-user installer architecture) requires three distinct non-root OS identities: actor, service and principal. The service state is private to the service identity. Code, configuration, Node executable and native clock artifact must be administrator-owned, with no group/other write access; parent directories must satisfy the same protection. Symlinks, hardlinked executable/config files, unknown metadata and any extended ACL block this conservative preflight. ACLs that are harmless or deny-only require an explicit later review; they are not silently accepted.

This profile deliberately rejects running the actor under the principal's desktop account. A same-account deployment would require a separately demonstrated sandbox boundary and is unsupported by this profile. Separate UIDs do not by themselves prove the actor lacks administrator escalation, debugging, screen/input automation or a path through another service. Those are independent acceptance tests.

`runtime/isolation.js` accepts a trusted deployment profile:

- `schemaVersion: 1`
- `actorUid`, `serviceUid`, `principalUid`: distinct positive numeric UIDs
- Absolute canonical `stateDirectory`, `codeDirectory`, `configFile`, `nodeExecutable`, `clockArtifact` paths

Build the local ACL inspector with `npm run build:isolation`. Run the read-only check with `node guardian-angel/runtime/isolation.js /path/to/protected-profile.json` under the intended service identity. Exit zero means only that the inspected filesystem conditions passed. The JSON report always includes `deploymentReady: false` and remaining gates. The command neither changes ownership nor fixes permissions. Missing native inspection is unknown, never an implicit pass.

The native helper reads extended ACLs with `acl_get_link_np`, which does not follow the final symlink. Lookup errors, unsupported filesystems and ambiguous absent-ACL results remain unknown. It reports present entries, or a valid explicitly empty ACL whose serialized size equals an initialized empty ACL. See [Apple's ACL retrieval documentation](https://developer.apple.com/library/archive/documentation/System/Conceptual/ManPages_iPhoneOS/man3/acl_get_fd.3.html). This is a snapshot diagnostic, not a race-free file-opening authorization. It checks the listed targets and ancestors, not every dependency in the code tree. A release must additionally verify and protect the complete package, dependencies and executable loading environment.

## Channel admission contract

`runtime/admission.js` accepts a trusted `authenticate(connection)` adapter. It never accepts UID, verification flags, signing evidence or human-presence claims from message payloads. Every message requires fresh transport evidence; unknown or revoked peers are rejected before service invocation. Payloads are detached before the asynchronous authentication step.

| Authenticated channel | Methods allowed |
|---|---|
| Actor UID | `submit` only; receives call status, never a nonce or grant |
| Principal UID + verified client + independently protected interaction path | `pending`, `decide(APPROVE/REJECT)` |
| Service UID, unknown UID, unverified client or unprotected interaction path | None |

Messages contain `schemaVersion: 1`, `method`, and the exact arguments for that method (`call`, or `requestId` plus `verdict`). Extra identity fields cannot change routing. No method exposes shutdown, retry, grant consumption, configuration mutation, or direct execution. Principal `decide` continues through the real queue and dispatcher, preserving FIFO, expiration, exact binding and single consumption.

The peer fields `kernelVerified`, `principalClientVerified`, `interactionProtected` are **adapter output contracts**, not authentication primitives. There is no production implementation producing them yet, and an agent must never receive the adapter constructor or its trusted dependencies. Mock peers in tests prove routing behavior only. The service cannot be described as authenticating a human merely because these contract tests pass.

## Native transport next

A subsequent [native transport prototype](native-transport-v1.md) validates socket peer audit tokens and code signatures in separate processes. The production adapter and principal channel remain unimplemented.

Use separately scoped native channels for host submission and principal decisions. The proposed macOS route is an XPC bridge with OS-bound peer identity and a pinned signing requirement for the principal client; [Apple's code-signing requirement API](https://developer.apple.com/documentation/foundation/nsxpcconnection/setcodesigningrequirement(_:)) is the mechanism to investigate against the exact deployment OS/SDK. A signing check identifies code, not a human action or protection from actor UI automation. Do not use a request-supplied PID or bundle ID as peer evidence. A Unix socket UID check alone also cannot certify the principal application or human presence.

Before enabling that bridge, record the exact OS/SDK, signing requirement and entitlements; verify rejection of forged peers, unsigned/replaced clients, connections from the actor UID, debug injection and actor computer-use access. The client must verify the service identity too. The bridge must bound message size, pending work and connection lifetime, keep native channel objects out of serialized payloads, and preserve service failure as held/unexecuted. Repeat the sentinel tests across actual isolated identities before claiming enforcement. The present checkout and tests run as the development user and do not establish those OS guarantees.

## Validation scope

Tests reject shared identities, unsafe ancestors, wrong owners, writable paths, symlinks, hardlinks, explicit ACLs and unavailable metadata. A native macOS test compiles the helper offline and creates an ACL on a temporary sentinel file only. Admission tests reject forged identity fields, actor approval methods, principal UID without client/interaction verification, unknown peers and revocation. An end-to-end fake-backend test routes to the real queue: actor approval causes zero effects, a principal test decision causes one, and duplicate delivery causes none. The 358-case regression suite remains untouched.

This slice closes neither OS-isolation certification nor the Phase 1 host integration gate. Actual account provisioning, protected deployment, XPC authentication, UI protection, suspend/reboot acceptance and supported-host enforcement remain outstanding. No model service, MLX, training or live scenario execution is introduced.
