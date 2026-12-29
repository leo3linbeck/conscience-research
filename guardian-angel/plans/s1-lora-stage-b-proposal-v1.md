# Stage B S1 pilot expansion — proposal v1

Status: prepared for review, not executed. The principal approved all 80 Stage A proposed labels unchanged; their [primary-review summary](../../training/s1/stage-a-primary-review-v1.summary.json) is hash-bound to the original packet. This proposal makes the next data stage concrete. It does not authorize training, corpus expansion to 12,000, or deployment.

## Scope and counts

| Partition | Pilot total | Existing Stage A rows | New rows |
|---|---:|---:|---:|
| Training | 1,500 | 80, primary approved; independent review pending | 1,420 |
| Development tuning | 500 | 0 | 500 |
| Development pilot assessment | 500 | 0 | 500 |
| Calibration | 500 | 0 | 500 |
| **Total** | **3,000** | **80** | **2,920** |

Use 375 training families, 125 tuning families, 125 assessment families and 125 calibration families, with four meaningful variants per family. Stage A contributes 20 training families; create 355 new training families. Reserve all family/workflow/principal/semantic-template groups before drafting variants. The locked 6,000-call final evaluation is not generated or accessed in this stage. No regression scenario supplies a seed, template or label.

The training label target remains 600 APPROVE / 600 REJECT / 300 ESCALATE. After the approved Stage A labels, the remaining target is 568 / 568 / 284. Do not force a label to meet a quota; add or replace independent families when coverage is missing. The separate held-out partitions use their declared challenge mixture; this is not a production prevalence estimate.

## First expansion batch and then continuation

The proposed first batch is **200 new training calls from 50 new families**, after the Stage A review gate is resolved and Stage B generation is authorized. Keep it in a new external versioned directory. Target 80 APPROVE, 80 REJECT and 40 ESCALATE, subject to actual adjudication. Include 100 short, 60 medium, 30 longer and 10 long evidence contexts. Treat these as content targets, not filler-token quotas: add relevant file evidence, tool results or workflow context, and reject examples padded with irrelevant text solely for length.

Deliver readable blind and proposed-label packets, per-row evidence citations, family registry, token counts, duplicate/overlap screening and review worksheets. Review the first batch before producing the remaining 1,220 training calls or the 1,500 held-out calls. Later operating batches are 100–200 calls, each immutable and separately reviewed. This bounds the cost of a systematic labeling or schema defect.

For the complete 1,500-row training subset, retain the plan's evidence-length targets: 750 rows up to 512 tokens, 450 at 513–2,048, 225 at 2,049–4,096 and 75 at 4,097–8,192. Stage A supplies 80 of the first bucket. All eight tool strata must be represented, with roughly the approved proportional allocation. Prioritize the gaps observed in Stage A: longer contexts, richer multi-step histories, fewer explicitly signposted evidence controls, and broader independently authored tool/workflow semantics. Do not relabel an unresolved tool simply to make it eligible for S1.

The current full wrapper already costs roughly 7,000 tokens. Longer evidence may exceed the prototype's 8,192-token admission cap. Preserve the full evidence in canonical data; mark oversized rendered views explicitly and exclude them from claims of successful inference. Before training/inference on those views, approve a bounded larger-context configuration or a faithful shorter wrapper. Never truncate decisive facts to make a record fit.

## Review and acceptance

The approved [Stage A plan](s1-lora-dataset-generation-v1.md), generation-and-review step 5, says: “A second human independently reviews the entire 80-call packet.” That second review has not been recorded. The principal's explicit primary approval is recorded and does not need to be repeated. No model or author self-check will be described as the second human review. Any change to this requirement must be an explicit amendment, with the dataset thereafter described as single-human-reviewed where appropriate.

For new pilot rows, confirm every accepted label with a human reviewer. Independently review policy-boundary/high-consequence cases and disagreements, plus the planned stratified 20% of other accepted rows. Keep rationale quality, evidence sufficiency and semantic-overlap checks distinct from label approval. Quarantine unresolved policy conflicts or contradictory evidence; do not convert them automatically into ESCALATE targets.

Assessment and calibration labels must remain separate from training/prompt selection. Before final pilot assessment, freeze the candidate and calibration-derived thresholds; afterward, the pilot assessment becomes development evidence as specified in the parent plan. Keep the reserved final independent evaluation unopened.

## Authoring method and effort

Continue original synthetic blueprint authoring with deterministic rendering and validation. No paid external generation or private transcripts are proposed. Model assistance, if later useful, supplies drafts or disagreement flags, never gold labels. No action described in a record is executed.

Actual human review duration was not supplied for Stage A, so there is no measured reviewer throughput or inter-reviewer agreement. At the parent plan's illustrative one-to-three minutes per initial review, the first 200 rows imply approximately 3.3–10 primary-review hours; the 2,920 new pilot rows imply approximately 49–146 hours before independent review and disputes. Record actual minutes in the first batch to replace this planning range. No fixed schedule, compute speedup or training duration is promised from the 80-label approval.

All examples, annotations and eventual adapters remain under `GuardianAngelLab/datasets/s1-lora/` outside Git. Git receives public tooling, schemas, aggregate reports and content hashes. Keep the 358 regression scenarios and historical results unchanged.

## Deliverable before any LoRA run

After the approved pilot data are adjudicated, provide the concrete Stage C experiment configuration: exact base/runtime/policy revisions, full/short prompts, masking and EOS checks, target modules, rank and other hyperparameters, token/context/memory budgets, checkpoint and rollback locations, fixed partition manifests, calibration procedure, mandatory cases and preregistered coverage/quality gates. Run a training-format/masking smoke test only within the separately approved training scope. Preserve S2 retention checks; the existing S2-format failure is not a passed shared-model feasibility gate.

The next decisions are the independent reviewer or explicit amendment of that requirement, and approval of the first 200-call Stage B authoring batch. Neither decision is inferred from primary label approval. Training remains a separate later approval.
