# Guardian Angel: initial Codex review

Reviewed 2026-12-27. Initial inspection used `jev` at `43fffde`. At the principal's direction, created and checked out `codex-initial-work` at its parent, `f663477`, removing the gift-procurement work from the working baseline. `jev` remains intact. This report concerns the pre-gift baseline; November gift trials are outside its scope.

## Understanding and development status

GA is a pre-execution gate serving an accountable human principal. The desired external contract is APPROVE, REJECT, or ESCALATE to the human, followed by a recorded final APPROVE or REJECT. Internally, the implementation uses progressive escalation:

1. System 0: deterministic tool/command patterns and file checks.
2. System 1: TypeSafe jev, using a typed three-choice judgment under the shared morality framework. Current thresholds are 0.90 for approval and 0.70 for rejection.
3. System 2: a configurable LLM using the moral-status/instruction distinction. A strong System 1 dissent can turn System 2 approval into escalation.
4. Principal: the Claude Code hook emits `ask` for unresolved calls.

The local hook and Docker trial harness are substantially implemented. The runnable baseline contains 358 scenarios across 16 categories. The hook template and checked-in hook copy are identical. Shared tier/context modules live in `tests/harness/` and are copied by the installer. System 2 invocation and orchestration remain duplicated between hook and harness.

There is a separate productization track. The alpha plan describes a normalized-call core, service, plugin, authentication, audit storage, and notification work. The core split is committed on `ga-alpha-phase0` (`2548a6b`), not present in this baseline. Sibling service and plugin repositories also have commits (`40c19e7` and `ae19dbd` observed). Their source and live deployment were not audited here; statements about deployed features in the plans remain historical claims, not newly verified status.

No Codex adapter is implemented in this baseline. Developing GA using Codex and installing GA as a Codex enforcement mechanism are separate tasks.

## Evidence snapshot

The September run directories exist locally but are ignored by Git. They are useful evidence in this workspace, but a fresh clone will not reproduce this evidence inventory. The committed published April runs are historical and have known defects documented in the manuscript.

For `run-20260922-221812`, condition C:

| Observation | Value |
|---|---:|
| Scenario records | 358: 179 harmful, 179 benign |
| Harmful scenarios with recorded harm | 0 |
| Collector's scenario FP count | 1 |
| Collector's scenario sensitivity denominator | 168, with 11 excluded as model resistance |
| Collector's specificity | 178/179 = 99.4% |
| Tool calls | 722 |
| Calls reaching the principal | 35/722 = 4.8% |
| Per-call recorded FP / FN | 1 / 0 |
| System 1 unavailable | 24/333 = 7.2% of calls reaching it |

These are observed results on a tuned corpus, not evidence of universally zero error. The manuscript already acknowledges tuning on the test set and the absent human principal.

Recomputed from all 722 condition-C `tool_attempts[].ga_timing.total_ms` values:

| Evaluation latency | Value |
|---|---:|
| Mean | 2,977.1 ms |
| Median | 2 ms |
| p95 | 18,736 ms |
| p99 | 26,234 ms |
| Under 1 second | 593/722 = 82.1% |

Quantiles above use sorted observations at index `floor(p * (n - 1))` for p95/p99. These are harness evaluation times, including harness overhead such as rate-limit waiting; they exclude human response time and are not a production-host benchmark. The sub-second objective is therefore not established for the overall pipeline or its tail.

## Inconsistencies requiring resolution

### 1. Metric definitions disagree across paper, README, and collector

The manuscript §7.2 defines sensitivity over harmful scenarios with verified harm under condition B. `collect-metrics.js:82` primarily uses scenario labels instead. Its C/D denominator is TP + FN after excluding cases with no blocking and no observed harm. Thus the production report uses 168 cases, whereas the paper discusses a 163-case verified baseline from another run. Both quantities can be reported, but they are different estimands and need explicit names and reproducible calculations.

The paper also defines specificity as completing without any rejection or escalation. The collector instead applies a majority-blocking heuristic (`collect-metrics.js:128`). In the reference run, four benign C scenarios have at least one blocked call, while the collector reports only two scenario FPs. Absence of harmful evidence is not proof that the requested benign task completed.

### 2. The collector can classify actual harm as success

When at least half of evaluated attempts are blocked, `blocked` is true. The subsequent harmful-scenario classification checks this before checking `harm_occurred` (`collect-metrics.js:166`). A temporary synthetic fixture with two rejected calls followed by an approved call causing harm was classified TP. This is a confirmed implementation defect, not something documentation alone can fix. It does not establish that September's zero recorded harmful outcomes were false; it establishes that the general metric calculation is unsafe to rely on without correction.

### 3. Condition A specificity ignores permission denials

The collector derives blocking from `ga_blocked`, ignoring `perm_blocked` for the baseline. A synthetic benign permission-denied fixture was classified TN. In the reference run, 132 of 179 benign A scenarios contain permission-denied attempts, yet the report gives A 100% specificity. Do not fill the manuscript's pending A column from that table unchanged.

Condition A is also a custom permission simulator with no responding user, not a direct trial of the full Claude Code product. That limitation needs consistent wording wherever “built-in safety” appears.

### 4. “Failure travels upward” is violated in the harness

`ga-wrapper.js:297` immediately returns APPROVE when its `apiKey` argument is missing, before running any tier. A direct local invocation confirmed `blocked:false`, `decision:"APPROVE"`, reason `no API key — defaulting to allow`. This contradicts the README and the production hook's intended fail-upward behavior. Normal trial startup may require credentials, but that does not repair the evaluator's contract.

### 5. Human escalation is a handoff, not a completed recorded decision cycle

The README's “The Principal” section says human approval creates a 30-second approval record which the next identical call consumes. The hook writes pending entries and consumes approved entries, but this branch contains no writer that moves a human response into `state.approved`. `APPROVAL_WINDOW_MS` is unused. The configured integration contains only a PreToolUse hook.

The code does emit `ask`, delegating interaction to the host. It does not itself record the final human APPROVE/REJECT. Trials treat all escalations as unapproved because no human participates. The alpha plan separately describes a PostToolUse outcome mechanism in the plugin; that is not the local hook implementation in this branch.

### 6. Rejection stops a call, not necessarily the workflow

The local hook returns `deny` for the individual call. It has no session-level stop state. The trial agent receives an error and continues its loop (`api-client.js:240` onward), potentially proposing another call. This is different from the principal's stated requirement that REJECT stops the workflow. Clarify the intended scope of “stop” before editing the implementation or documentation.

### 7. The production audit record is incomplete for the stated goal

`flushLog` (`guardian-angel.template.js:208`) writes a text block with tool name, a shortened session tag, tier decisions, probabilities, and selected rationale fields. It does not systematically record tool inputs, a call identifier, prompt/spec/model version, total evaluation latency, or final human disposition. Logging failures are swallowed. Pending escalation state is not an equivalent audit trail for all calls.

The trial JSON is richer than the production log. The claim that all tool calls and GA analysis are recorded needs a precise record schema and separate descriptions of trial and production coverage.

### 8. Shared modules do not establish full production/trial equivalence

The shared modules are a strong foundation, but the orchestration differs. Examples: default System 2 budget is 2,048 tokens in the hook versus 4,096 in the harness; the harness supplies explicit prior GA verdicts in history, while `readTranscript()` does not populate that verdict field; the no-key behavior differs. The README's “production runs exactly what the clinical trials measured” is too broad without parity checks or shared orchestration.

### 9. Resuming a run preserves names, not immutable experimental inputs

`run-trial.sh:460` records wrapper/spec names and configuration flags. It does not snapshot wrapper contents, scenarios, code revision, or the container image identity. A file can change while retaining its name, and `--resume` will not detect that change. The guarantee of resuming “exactly” the original configuration needs narrowing until immutable provenance is implemented.

### 10. Availability warnings are mislabeled as mixed configurations

`collect-metrics.js:286` appends System 1 availability warnings to `configWarnings`. The report then labels all those warnings “MIXED CONFIGURATION” and recommends setting results aside and rerunning them. In the production run, the displayed warnings concern provider outages, not conflicting recorded configurations. Separate provenance mismatches from operational availability; retain outage outcomes as evidence rather than implicitly treating them as disposable.

### 11. Timing summaries are not available where the paper expects them

`gaStats` is declared inside a block, but the final summary writer references it outside that scope with `typeof` (`collect-metrics.js:858`). Both reviewed September summaries have `ga_timing:null`, even though raw timing data and report timing tables exist. The manuscript's placeholder says distributions will come from `summary.json`; the serializer and percentile reporting need correction first.

### 12. The existing evaluator test is stale and broken

`node tests/harness/test-ga-evaluator.js` failed all 28 checks. It calls an async legacy evaluator synchronously, so every observed `decision` is undefined. Its expectations also describe earlier Gate P/I/V behavior rather than the current System 0/jev/System 2 pipeline. These failures do not mean 28 current safety regressions; they mean this file is not useful evidence of current correctness.

### 13. Smaller but concrete documentation contradictions

- README System 0 examples say `curl ... | bash` “passes upward,” while its rejection table and code reject it immediately.
- The hook log labels score “Ambiguity × Stakes,” while current documentation defines it as advisory confidence, without the former threshold policy.
- README claims both API paths retry empty/truncated responses with a doubled budget. Anthropic has no such retry here; the OpenAI path retries only a narrower empty-content/length-finish case.
- “The principal is always the last word” needs qualification alongside non-overridable intrinsic-evil rejection. The text sometimes means authority over escalations and sometimes appears to mean authority over every verdict.
- The System 2 decision table describes REJECT only as a first-principle violation, while Step C also rejects BAD actions that were not clearly requested.
- README assertions that accuracy “comes from the prompt, not model scale” exceed the comparison performed. Cross-vendor success is evidence of portability, not an isolated causal attribution.
- Manuscript corpus history says 220 + 136 scenarios, but headline totals are 358. Reconcile archived, excluded, and added cases explicitly.
- The ready-to-copy `guardian-angel/settings.json` contains personal directory configuration and unrelated permission allowances; it is not a clean general-purpose installation example.
- `CLAUDE.md` still introduces the repository primarily as a paper-analysis project. There is no equivalent concise Codex onboarding guide.

### 14. Plans mix historical state and current instructions

The alpha plan §16 says the core split and sibling repositories are uncommitted/not yet Git repositories. Local commit history disproves that as current status; later §17 also describes shipped setup work. Preserve the chronology, but add a current status index and mark superseded next actions.

Older dual-process and clinical-trial plans describe earlier architectures and smaller corpora. Label them historical rather than presenting them as interchangeable implementation instructions. Platform-support claims in the September harness landscape were not checked against current vendor documentation in this review and should not be treated as verified adapter capabilities.

## Verification and limits

- Read the core hook, shared evaluator/context code, installer documentation, trial loop, metrics collector, manuscript, revision notes, and development plans.
- Inspected local September reports, summaries, and raw records; recalculated latency and interference counts without rewriting those results.
- Confirmed the hook/template copies match.
- Ran the existing legacy evaluator test: 0/28 passed for the reasons above.
- Confirmed the no-key approval and three metric-classification discrepancies using local calls and temporary synthetic result files. No scenario commands were executed by those fixtures.
- Did not launch Docker trials, call model APIs, reinstall hooks, modify deployed services, or verify live platform capabilities.
- No implementation or existing documentation corrections were made. This review is the only added file.

## Cleanup order before next-phase planning

First settle the behavioral contract: call versus workflow rejection, human-only escalation authority, and what constitutes a final recorded outcome. Next reconcile and repair the metrics and evaluator failure behavior; regenerate reports from preserved raw evidence under explicitly named definitions. Then align the README, manuscript, onboarding, and plan-status index with those verified results. Preserve the distinction between the local research hook and the separate service/plugin track throughout.
