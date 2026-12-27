# Native authenticated host transport prototype, version 1

This slice implements a native macOS Unix-domain transport and an offline sentinel probe. Peer identity comes from `getpeereid` and `LOCAL_PEERTOKEN` on the connected socket. The peer audit token is passed to `SecCodeCopyGuestWithAttributes` and the resulting code object is checked with `SecCodeCheckValidity` against a trusted signing requirement. Both client and server perform this check. UID, PID, bundle ID, signing requirements and verification flags in JSON have no authority.

Apple documents [kernel-provided Unix peer credentials](https://developer.apple.com/library/archive/documentation/System/Conceptual/ManPages_iPhoneOS/man3/getpeereid.3.html) and [code lookup from guest attributes](https://developer.apple.com/documentation/security/seccodecopyguestwithattributes(_:_:_:_:)). The installed SDK exposes `LOCAL_PEERTOKEN` in `sys/un.h` and `kSecGuestAttributeAudit` in `SecCode.h`. Failures obtaining either identity or a valid code object refuse delivery; there is no PID-only or unsigned fallback.

The initial XPC design remains a packaging option. An anonymous `NSXPCListenerEndpoint` must be transferred over an [existing XPC connection](https://developer.apple.com/documentation/foundation/nsxpclistenerendpoint); it cannot bootstrap the separate-process test by ordinary file archiving. This slice uses a local socket so testing requires neither a registered Mach service nor launchd installation. The rejected bootstrap prototype is not retained as working code.

## Wire and lifecycle contract

A frame is a four-byte network-order unsigned length followed by UTF-8 JSON, bounded to 65,536 bytes. Reads and writes have a three-second continuous-clock deadline; partial/stalled frames cannot renew it. Oversized lengths are rejected before allocating their payload. Host requests have exactly `schemaVersion: 1`, `method: 'submit'`, and object `call`. No principal endpoint or approval operation exists. The full normalized-call validator remains the evaluator's responsibility when the bridge is integrated.

The probe accepts one connection and one request, verifies identity before reading and again before sentinel delivery, and then exits. The client verifies the server before sending and after receiving. The kernel audit token is never accepted from a frame. Socket descriptors are noninheritable, connection I/O is nonblocking, and closed peers cannot terminate the process with SIGPIPE. A preexisting socket path is never removed or taken over. The test socket lives in a private temporary directory. No TCP listener, model dispatch or tool action occurs: the response is always `pending`.

Signing checks are synchronous Security-framework operations and cannot be interrupted by this I/O deadline; the server checks elapsed time again before delivery. Production scheduling must separately bound verification workload and connections. Socket passing/inheritance, client exec transitions, process replacement, code-loading environment and debugger access still require deployment-specific tests. A signed executable is not proof of a human action.

## Observed tests

Built and tested on macOS 26.7.3 with installed SDK 27.3. `npm run build:transport` builds the local probe without downloads. The tests build into a temporary directory and ad-hoc sign that generated test binary; no user signing identity or private key is accessed. They pin the resulting code-directory hash using a Security-framework requirement, rather than trusting a self-asserted bundle identifier. Release packaging still needs protected, reviewed requirements and artifacts.

Two separate native processes under the development UID successfully exchange a host sentinel. Wrong expected UID, wrong client signature requirement, wrong server signature requirement, unsigned test client, forged principal operations, injected identity flags, boolean schema version, oversized frames, malformed JSON and a stalled partial frame produce no accepted sentinel. On architectures that refuse to launch unsigned code, the unsigned case demonstrates OS refusal rather than reaching the library's signature check. The local socket test requires permission to bind a temporary Unix socket; a restricted execution sandbox may deny it, in which case it must fail visibly, not be relabeled as passing.

These are **cross-process, same-account** tests. A mismatched expected UID tests rejection; it is not a substitute for running real clients under different UIDs. No isolated service/principal accounts have been provisioned. No protected principal UI is present or enabled. The probe is not yet connected to the Node evaluator/service; it cannot execute a tool, consume a grant or certify host enforcement.

## Remaining acceptance

The next integration must provision a disposable test environment with distinct actor, service and principal identities, protected code/configuration and state, and a tightly scoped connect permission on the host socket. The service's state must remain private even when the actor may connect. Protect the native-to-Node bridge so an actor cannot inject fabricated peer attestations through stdin, files or an API. Complete the real-UID and tamper matrix in [native acceptance instructions](../../tests/native/README.md) before using the transport as an enforcement boundary.

Principal authentication remains disabled. It requires a separately protected application/channel, proof that actor automation/debug access cannot drive it, and per-action human confirmation. Kernel identity and a code signature alone must never set `interactionProtected` or produce a human approval. Live host integration, real suspend/reboot tests, MLX and training remain deferred.
