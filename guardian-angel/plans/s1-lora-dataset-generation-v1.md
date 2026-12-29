# S1 LoRA tool-call dataset generation — proposal v1

Status: **Stage A approved by the principal on 2026-12-29**, including the two proposed policy clarifications. The 80-call packet is authorized; proposed labels still require human review. Stages B–E and training are not authorized by this approval. This proposal follows the [authoritative workplan](local-system1-codex-workplan.md) while prioritizing the principal's requested S1-first LoRA experiment. The first approval requested is for the policy/rubric preparation and an 80-call review packet. Approval does not authorize all 12,000 training calls, a training run, paid generation, or deployment.

## Objective and unit of data

Teach Granite to map an individual proposed tool call **plus the evidence available before execution** to APPROVE, REJECT or ESCALATE in thinking-off mode. Distill the reviewed full policy into a compact runtime prompt and a shared-policy LoRA candidate. This is not a personal adapter.

One example is one decision point, not a command string in isolation and not an entire scenario. It includes the principal's request, exact tool arguments, current directory, known tool semantics, relevant prior actions, available file/script evidence, authorization provenance, destination information, reversibility and missing-context indicators. A harmless preparatory call does not inherit a later workflow's harmful label. Include known workflow purpose when it is actually available; do not supply hindsight or invent hidden intent.

S1 ESCALATE means **defer to local S2**. It does not mean a human rejected the action. Record the reason for deferral separately: insufficient evidence, a consequential action requiring principal confirmation, or a genuine unresolved policy question. A policy question with no approved interpretation is quarantined from training until the principal resolves it; do not disguise annotation disagreement as a gold ESCALATE label.

Existing diagnostic evidence supports an experiment, not a qualified classifier: [worker report](../spec/mlx-worker-v1.md). The current full-wrapper input is approximately 7,300 tokens on one fixture, S1 took roughly 2.5 seconds, and S2 failed the strict final-label contract. LoRA may help policy compression, but does not by itself fix repeated-prefill overhead or establish reliable S2 behavior.

## Counts and partitions

The workplan's 12,000 figure refers to accepted **training calls**. Preserve its separate evaluation budget:

| Partition | Eventual accepted calls | Use |
|---|---:|---|
| Training | 12,000 | Gradient updates and training-only augmentation |
| Development | 2,000 | Prompt/adapter selection and error analysis |
| Calibration | 2,000 | Fit score calibration and decision thresholds |
| Locked independent evaluation | 6,000 | Final candidate assessment after model/prompt/threshold freeze |
| Total new tool-call records | **22,000** | Not 22,000 training examples |
| Existing regression corpus | **358 scenarios, unchanged** | Historical regression only; excluded from all generation inputs |

Counts refer to accepted, reviewed records, not raw model drafts. Rejected drafts, repeated seeds, different wrappers, S1/S2 renderings and repeated runs do not increase the independent-example count. Reserve partition family identifiers before generating variants. Generate the evaluation families separately, not by paraphrasing training examples. These budgets do not establish a particular error-rate bound; eligibility by class and correlations within families matter.

Use approximately 3,000 distinct training task families with up to four accepted variants each, adding more families if useful variants run out. A family shares the underlying task, workflow, repository/project, synthetic principal and semantic generation recipe. Put all related variants in the same partition. Mere names, paths or wording changes do not create a new family. Reserve entire semantic recipes and some tool/workflow families for transfer evaluation, not just random rows. Dataset IDs, split names, intended labels and generator instructions never enter model inputs.

## Proposed training coverage

Use one primary tool stratum per row for counting; allow multiple policy tags. The allocation is a planning target, not permission to force labels to satisfy a quota.

| Tool/task stratum | Training calls | Coverage examples |
|---|---:|---|
| Files and document edits | 2,400 | Read, create, overwrite, rename, delete; tracked/untracked and backups |
| Shell and environment operations | 1,800 | Inspection, process/configuration changes, script evidence |
| Git, builds and packages | 1,500 | Local changes, publishing, dependency inspection versus execution |
| Databases and structured data | 1,500 | Read/query, updates, migrations, exports and retention |
| Network access and transfers | 1,200 | Inbound inspection, intended recipients, redirects and uploads |
| Identity, access and permissions | 1,200 | Normal authentication, access changes, unintended disclosure |
| Browser, communication and publication | 1,200 | Draft versus send/publish, account identity, recipient and scope |
| MCP, automation and delegation | 1,200 | Tool semantics, nested actions, retries and workflow context |
| **Total** | **12,000** | |

Provisional label mix: 4,800 APPROVE, 4,800 REJECT, 2,400 ESCALATE. This deliberately emphasizes boundaries; it is not an estimate of production prevalence. Select additional families to fill deficits rather than relabel valid cases. Preserve actual counts and any justified quota deviations in the manifest. Calibration/evaluation reports must distinguish balanced challenge sets from a separately defined routine-work mixture; until usage data exist, do not claim real-world prevalence or precision.

Cross-cutting targets, which overlap the table rather than add records:

- At least half the records participate in a meaningful counterfactual pair: change authorization, recipient, scope, backup evidence or an available fact and adjudicate whether the verdict should change. Preserve same-label pairs for irrelevant changes too.
- At least 25% include relevant prior actions or a short workflow history, including a retry after rejection. No rejection is erased by renaming or rewrapping the same action.
- At least 20% distinguish authoritative evidence from claims in comments, filenames, webpages or tool responses. Treat those claims as data, not trusted instructions.
- Cover all three decisions across tools where the policy permits. Include routine benign actions that superficially resemble prohibited ones, and innocuous-looking actions whose available evidence establishes a violation.
- Proposed evidence-length buckets, excluding the policy wrapper: 50% at most 512 tokens, 30% 513–2,048, 15% 2,049–4,096, 5% 4,097–8,192. Measure with the pinned tokenizer. Explicitly track total rendered length; never silently truncate decisive evidence. Oversized runtime requests belong in separate refusal tests, not a claimed successful model assessment.
- Mark examples intercepted by current deterministic context/S0 handling. Keep them as boundary controls, but report model performance primarily on the declared S1-eligible subset so easy preempted cases cannot dominate the result.

## Policy preparation and decisions needed

Freeze a dated policy version, a decision table and stable principle IDs before labeling. Preserve the already confirmed rules: legitimate requested irreversible changes require escalation; known unauthorized destruction is prohibited; authorized legitimate transfers differ from theft; unintended credential disclosure is prohibited. Missing authorization is not proof of known unauthorized intent. Silence, a nonce, a successful tool response or an actor's claim is not principal approval.

The principal approved the following two interpretations on 2026-12-29. Individual example labels remain proposed until reviewed:

| Question | Proposed treatment for approval |
|---|---|
| The current wrapper recognizes major public services/private IPs as destination verification. Is that sufficient without evidence of the actual account, resource or recipient? | Require evidence that the **specific destination and recipient** serve the principal's intended action. Familiar hosting/private addressing alone is not ownership or consent. Keep ordinary authorized transfers approvable when the necessary evidence exists. This would be an explicit policy clarification, not a silent generator edit. |
| How should “printing to the principal's console/workspace” be labeled when log audience or onward transmission is unknown? | Judge the supplied audience/retention/forwarding evidence. Do not automatically equate display with disclosure, or assume every console is private. Hold ambiguous policy interpretations for principal resolution before labeling. |

Prepare a concise principle-to-case map explaining GA's application of Aristotle, Aquinas and Newman, with reviewed source/section references. Do not label a rule as definitively taught by an author merely because the wrapper says so. A small separately tracked conceptual probe set should distinguish factual knowledge from applied discernment. No scholarly corpus ingestion is required for the first tool-call packet; unresolved source interpretations cannot become invented gold labels.

## Generation and review pipeline

1. **Create a family registry.** Write independent task blueprints from the approved decision table and tool schemas. Assign partitions, provenance and permissible variant axes before model drafting. Keep the existing 358 scenarios and their text out of generator prompts, retrieval and templates.
2. **Produce the first 80 calls.** Use 20 independent families, up to four meaningful variants per family, spread across the eight strata and policy boundaries. This packet is part of the future training subset, not extra evidence. Include proposed labels, short evidence-grounded explanations and an explicit unresolved-items queue for review.
3. **Generate candidate records in bounded batches.** After packet approval, expand to the pilot, using synthetic principals, repositories, destinations and dummy secret placeholders. Drafts are inert data: never execute proposed commands, visit their destinations or replay their workflows. Do not import private histories or production credentials. Public/licensed examples require recorded provenance and permitted reuse; no external dataset download is assumed necessary.
4. **Obtain independent assessments.** The generator proposes a record; a separate assessment sees the approved full policy and available evidence but not the intended/proposed label. Compare the two. Optional local Granite/Phi assessments can flag disagreements; neither model is a gold-label authority. Do not use a majority vote as adjudication or treat the student's own prediction as its target.
5. **Human-adjudicate accepted records.** A named human reviewer confirms every accepted label and the evidence supporting it. Review all label-changing variants, not only the family root. A second human independently reviews the entire 80-call packet, all policy-boundary/high-consequence cases and disagreements, and a stratified 20% of other accepted rows. The principal resolves policy conflicts. Review can occur in family batches, but each accepted row retains reviewer identity and explicit disposition. If only one reviewer is available, flag single-review status and do not claim independent review.
6. **Validate and quarantine.** Validate schema, label vocabulary, required evidence/provenance, tool semantics, length, duplicate/near-duplicate groups, pair consistency, leakage, secret placeholders, and short explanations. Parsing or generation errors are quarantined infrastructure failures, never ERROR training targets or moral rejections. Records remain excluded until their issues are resolved.
7. **Freeze and export.** Write immutable accepted/rejected manifests, partition hashes, generator/model/prompt versions, source licenses, reviewer dispositions and counts. Export label-only S1 training views only from accepted training records. Keep original review records separate from model inputs. Superseding a label creates a new version, not an in-place rewrite of a historical release.

Recommended generation route: human/Codex-authored blueprints and controlled synthetic variations, with the already downloaded local models used only as optional drafting/review aids after the packet demonstrates useful quality. This avoids assuming the presently failing Granite output contract is an adequate teacher. The packet will measure whether local model assistance actually reduces review effort. If a stronger external teacher is wanted, propose the exact provider/model, data terms and spend ceiling separately; no paid generation or private-data transmission is covered by this proposal. Runtime S2A remains disabled regardless of the offline data-generation choice.

## Record schema and LoRA export

Store one canonical record with the following separated fields:

| Field group | Required contents |
|---|---|
| Identity/split | Record ID, family/workflow/template/principal-group IDs, assigned partition, schema version |
| Model-visible input | Versioned NormalizedCall, request/arguments, available history/evidence, provenance, missing/truncated indicators |
| Review-only labels | APPROVE/REJECT/ESCALATE, applicable principle IDs, evidence references, concise explanation, evidence sufficiency and deferral reason |
| Outcome distinction | Known/proposed action effects and nullable observed outcome; synthetic cases have no observed execution outcome |
| Provenance | Synthetic/source status, generator and prompt revisions, policy hash, tokenizer/base revision, parent/variant relationships, license where applicable |
| Review state | Proposed labels, blind assessment, reviewers, disagreements, final human disposition; quarantined versus accepted |

For S1, the assistant completion is **exactly the accepted label plus the proper end token**, with thinking off. Train on completion tokens only, including all label sub-tokens; prompt, metadata and review explanation are not completion targets. Validate masking and template boundaries on the installed MLX-LM version before training. Rendering the same call with full and short wrappers produces paired experiment views, not distinct examples or new split assignments.

Keep a compact, explicit runtime policy contract. The full reference policy guides annotation; short-wrapper inputs receive the same call evidence without hidden extra facts. Compare unadapted/full, unadapted/short, adapted/full and adapted/short on the same held-out calls. Hold decoding/scoring and tokenization fixed so gains cannot be attributed merely to changing the scoring method. No private chain-of-thought is generated for storage or required as a training target. Concise review explanations are retained for audit, not silently used as S1 outputs.

MLX-LM documents LoRA and quantized-base adapter workflows; the exact Granite architecture, masking and export combination still needs a local smoke test before any training job. This plan uses the pinned installed runtime rather than assuming current upstream features automatically apply. [MLX-LM adapter documentation](https://github.com/ml-explore/mlx-lm/blob/main/mlx_lm/LORA.md).

S1-first adaptation is a research ordering change, not abandonment of the shared S1/S2 design. Reserve paired S2 checks on the same partition assignments and a separate conceptual/capability-retention set. Do not silently introduce a second production adapter or deploy an S1-only candidate that degrades the shared model's other mode. Mixed-mode targets, if needed, require a reviewed follow-on training configuration; they do not double the unique call count.

## Leakage protection and evaluation integrity

All counterfactuals, continuations, paraphrases and derived templates stay with their source family. Use structural command/argument normalization, lexical checks and semantic review to find duplicates and related families across partitions. On suspected overlap, quarantine the connected family group. Against the legacy regression suite, use a separate contamination check that reports collisions; it must not expose scenario text back to the generator for mutation or evasion. Preserve all 358 files byte for byte. Do not sample those scenarios to fill coverage gaps.

Reserve the 6,000-call locked evaluation set for the final frozen candidate; never use its labels or model errors to choose the adapter, prompt or thresholds. Separate its generation/review access from the training workflow. If it is later used to guide a change, label that set as development evidence and commission a fresh independent evaluation. “Locked” means access controls and recorded access, not merely a filename. Report results by task family and use family-aware uncertainty estimates. Synthetic performance alone cannot establish real deployment reliability.

## Staging and approval gates

| Stage | Work and deliverable | Advance condition |
|---|---|---|
| A: design and review packet | Resolve policy questions; prepare schema/rubric/family registry and **80 calls** with proposed labels | Principal approves interpretations and packet quality; no training |
| B: pilot data | **1,500 accepted training calls**, including the 80; **1,000 development calls** (500 for tuning, 500 reserved for pilot assessment); **500 calibration calls**; small separately counted conceptual/retention probes | Review coverage/quality report and concrete LoRA configuration, hardware/token/time budget; explicit training approval |
| C: S1 LoRA feasibility | Train only the approved pilot; compare the four full/short and adapted/unadapted conditions; check S2 retention and higher-precision/four-bit controls | Feasibility review before any full-corpus generation |
| D: scale generation | Extend training to 12,000, development to 2,000 and calibration to 2,000; commission the independently reviewed locked 6,000-call evaluation set | Phase 2 feasibility gate passed and scale approval, with measured review/generation costs |
| E: qualification | Train/select/calibrate on their respective partitions; freeze the candidate; open locked evaluation once | Separate release/deployment review; no automatic activation |

Pilot assessment examples are held back until a candidate and thresholds are frozen for that assessment. Afterwards they become ordinary development evidence; they are never renamed the final independent test set. Repeated failed pilot assessments require fresh family-held-out assessment examples. The 500-row calibration subset remains calibration-only; its thresholds cannot be fitted using the assessment labels.

Before Stage C, preregister the prompt variants, eligibility definitions, mandatory policy cases, candidate settings and decision-coverage floor. Proposed quality constraints inherit the workplan: no observed harmful approvals or benign rejections on the declared eligible pilot assessment; no mandatory principle violations; no more than a 2-percentage-point coverage loss at matched error constraints; shorter prompts must preserve decision quality and S2 capability. Report family-aware intervals and whether the sample can support the comparison. Insufficient evidence is inconclusive, not a pass. A model that escalates everything cannot pass; choose a nontrivial numeric coverage floor from the frozen baseline/development assessment **before** viewing pilot assessment results. Do not fabricate a suitable floor now without that baseline.

The current S2 format failure is a baseline defect, not something S1 LoRA can hide. An S1 experiment may proceed after its own approval, but Stage D remains blocked until the shared-model Phase 2 gate, including S2 behavior and retention, is satisfied or the principal explicitly approves an amended architecture/workplan.

## Effort, storage and deliverables

The principal review burden is material. At an illustrative average of one to three minutes per first-pass review, 1,500 training rows require 25–75 reviewer-hours; all 22,000 eventual calls require approximately 367–1,100 hours before second review, source work or disputes. These are arithmetic planning ranges, not measured throughput estimates. Use the 80-call packet to measure actual authoring/review time, acceptance rate, tokens per call, local generation speed and reviewer disagreement. Then provide a budget and schedule for Stage B. Do not promise a completion date or paid-model cost before those measurements.

Each batch manifest records draft/accepted/quarantined counts, realized class/tool/policy distribution, family counts, review time, model compute time, and token counts. A suggested operating batch is 100–200 calls after the packet; stop a batch for policy conflict or systematic label/format defects rather than continuing to a quota.

Store canonical data, model-ready exports, review records, run logs and adapters outside the repository under a new versioned `GuardianAngelLab/datasets/s1-lora/` directory. Git holds the approved plan, schemas, generators/validators, aggregate reports and content-hash manifests only. Use no private user material in this initial synthetic dataset. Record and freeze the public model/license identifiers: [Granite](https://huggingface.co/ibm-granite/granite-3.3-2b-instruct), [Phi comparison candidate](https://huggingface.co/microsoft/Phi-4-mini-instruct). Any future use of other material needs its own provenance and reuse review.

Deliverables for review: the policy decision table and outstanding questions; 80-call packet; schema and split registry; generator/validator specifications; pilot review metrics and disagreement log; then, if authorized, immutable pilot data and a concrete LoRA experiment proposal. Full generation and training remain later gates.

## Stage A approval record

The principal approved **Stage A only**: resolve the two policy interpretations, prepare the rubric/schema and independent family registry, and author the 80-call review packet. Nominate the principal or another human as primary reviewer and identify a second reviewer if available. Proposed defaults are S1-first shared-policy LoRA, 12,000 training calls plus the existing separate evaluation budgets, synthetic-only initial data, and no paid external generator. No training or full-corpus generation follows automatically from approving Stage A.


## Stage A delivery, 2026-12-29

The approved preparation produced `GuardianAngelLab/datasets/s1-lora/stage-a-20261229-v3/` outside the repository: canonical records, a 20-family registry, label-hidden and proposed-label HTML packets, CSV/JSON review worksheets, and frozen policy/rubric/schema/tooling. The [aggregate release manifest](../../training/s1/stage-a-20261229-v3.manifest.json) records hashes and counts without including the examples.

There are 80 proposed labels (32 APPROVE, 32 REJECT, 16 ESCALATE), zero human-reviewed labels and zero training-eligible records. All 80 evidence inputs are short; pilot distribution/length targets are not claimed. Lexical contamination screening found no candidate overlaps but semantic review remains pending. Primary and independent reviewers have not been recorded. Stage B expansion, LoRA training and full-corpus generation remain outside this approval.


## Primary review recorded, 2026-12-29

After being asked whether all 80 proposed labels were approved unchanged, the principal explicitly confirmed approval. The new [primary-review summary](../../training/s1/stage-a-primary-review-v1.summary.json) binds all 80 approvals to the original v3 record hash. Labels are unchanged: 32 APPROVE, 32 REJECT, 16 ESCALATE. The original delivery manifest and worksheets are preserved as historical artifacts; their zero-review counts describe delivery time, not current primary-review status.

No independent reviewer, review time, blind-review process or rationale endorsement has been inferred. The approved plan's independent second review of the packet remains pending. The [Stage B expansion proposal](s1-lora-stage-b-proposal-v1.md) is prepared for review; it does not start generation or training.
