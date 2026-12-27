# Native-to-evaluator bridge, version 1

The host transport now connects to the common Node service through inherited private pipes. The end-to-end test uses a real native socket, kernel UID/audit-token and signature checks, the shared S1/S2 evaluator, principal queue, durable dispatcher and ledger. Only the model and executed action are fakes. The action is a harmless in-process counter; no scenario payload runs. There is no principal decision endpoint.

## Ownership and messages

Trusted Node bootstrap creates the service and calls `startHostBridge({binary, socketPath, actorUid, clientRequirement, service, clock})`. `binary` and its libraries, these arguments, the Node process, source/configuration and inherited descriptors must be protected from the actor before deployment. The bridge uses a small explicit child environment. No actor-supplied path, model configuration, authentication callback or principal capability is accepted over the socket.

The native child authenticates a host request, then sends a length-bounded envelope to its parent through stdout. The envelope includes a fresh request ID, the kernel-verified expected UID, the call, and the original continuous-clock deadline. The parent reads only this child's pipe: there is no file, shared stdin listener or public endpoint for injecting `peerUid` or `kernelVerified` claims. Replies travel over the child's inherited stdin and must match the outstanding request ID. A malformed envelope, unexpected concurrency, lost pipe or expired reply terminates the bridge; it is not silently restarted.

Private pipes are a process-composition boundary, not protection from an actor with the same UID, debugger privileges or control of bootstrap. The current tests are same-account development tests; actual OS isolation remains a separate gate. The existing read-only isolation preflight must not be reinterpreted as certifying this checkout.

## Evaluation and dispatch

The parent calls the service's submission-only facade. S0 → shared S1 thinking off → S2 thinking on is unchanged; S2A remains absent. The service returns only call ID, verdict and disposition. REJECT retains the workflow stop. ESCALATE creates a durable pending request without disclosing its nonce/grant to the host. APPROVE invokes the trusted dispatcher, preserving host restrictions and refreshed-evidence binding.

A bootstrap-only `beforeDispatch` guard carries bridge liveness and the original deadline into the dispatcher. It runs before dispatch intent and again after that intent is durably written, immediately before invoking the executor. Transport failure before invocation records an unexecuted outcome; a failure after invocation remains unknown. The guard is not serialized or accepted from socket JSON. An interrupted workflow is stopped rather than silently retried under a new call ID. Native and Node code must share the same continuous clock domain; controlled clocks are not interchangeable with native timestamps in deployment.

The transport is serial, with one outstanding request, 64-KiB frames and a three-second request lifetime. This is a feasibility-test budget, not the future MLX budget. It bounds stalled pipe/frame handling, while synchronous native signature checks may still take longer; elapsed time is checked before delivery. The response connection stays open long enough for the client to verify the reply peer, bounded by the same deadline. Losing the response does not undo a recorded effect and must never trigger automatic replay. A client disconnect after submission may race with completion; the durable outcome chain remains authoritative.

Approval means the evaluator authorized this particular action; authenticating the host binary does not establish that its supplied context is true. A deployed adapter must independently gather and bind evidence, policy and namespace and account for all execution paths. The current test normalizer and fake backend do not establish classifier quality or broad host enforcement.

## Observed tests and remaining work

The integration test ad-hoc signs only generated native test binaries and pins their code-directory hashes. It verifies a native request reaching both local modes, an approved sentinel effect with a completed ledger outcome, rejection/workflow stop, unresolved principal escalation, no nonce/grant disclosure, and duplicate-call exclusion. Forged principal methods and a substitute service signature fail. Expiry during evidence refresh and loss of the bridge before dispatch produce no tool effect. Replacing the bridge does not permit replay of a recorded call ID.

`npm run build:bridge` builds the native helper; tests compile into private temporary directories. No launchd registration, service installation, account provisioning, credentials or model downloads are involved. Local Unix socket tests require an execution environment that permits temporary socket binding.

Cross-account acceptance remains unperformed. This workspace has no configured isolated test profile, and a sandboxed directory-service inventory failed; neither should be treated as proof that suitable accounts exist or do not exist. Use a provisioned disposable macOS environment and the [native acceptance matrix](../../tests/native/README.md) before deployment. Principal authentication/UI isolation, real suspend/reboot acceptance, mandatory host adapters and MLX remain pending.
