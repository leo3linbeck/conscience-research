# Guardian Angel integration code

Read the [repository README](../README.md), [Phase 0 record](../PHASE0.md), and [local-system workplan](plans/local-system1-codex-workplan.md).

The hook/template and installer here are the **legacy research integration**. They still use remote jev and a remote evaluator called S2. The target local S1/S2, optional external S2A, durable principal decision ledger, timed FIFO approval protocol, and cross-harness certification remain implementation work.

Shared S0, S1 and context modules live in `tests/harness/`; the installer copies them. Shared modules do not make hook and trial orchestration equivalent. The trial runner now stops on REJECT and pauses on ESCALATE. The hook denies or asks for one call and does not yet establish a session stop latch, authenticated final human-decision recording, or one-time timed approval consumption. The prior 30-second approval-record claim was not supported by a complete writer/consumer workflow.

Logs are diagnostic legacy logs, not a complete durable outcome ledger. Some error paths and host coverage remain integration work. Provider retry behavior differs by backend. S0 rejects its matched remote-code pipe patterns rather than passing them upward; S0 heuristics are not proofs that all allowed calls are safe. Model score text is advisory, not calibrated probability.

`settings.json` is a minimal legacy hook example with no personal directory grants. Installation modifies the user's Claude configuration and is not needed to develop or test Phase 1. This branch has not been deployed as the user's enforcement hook.

The [Phase 1 runtime contract](spec/local-runtime-v1.md) documents the new offline reference core, tests, and remaining service/host integration gates. This does not change the legacy installer or select remote backends for the local path.
