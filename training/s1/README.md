# S1 dataset preparation

Stage A is prepared and the principal has explicitly approved all 80 proposed labels unchanged. The [primary-review summary](stage-a-primary-review-v1.summary.json) records that approval against the immutable packet hashes. Independent second review remains pending. See the [approved plan](../../guardian-angel/plans/s1-lora-dataset-generation-v1.md), [rubric](rubric-v1.md), [record schema](review-record.schema.json) and [public aggregate manifest](stage-a-20261229-v3.manifest.json).

The current review packet lives outside Git:

`~/Library/Application Support/GuardianAngelLab/datasets/s1-lora/stage-a-20261229-v3/`

Start with `review-blind.html`, record judgments in a copy of `review-worksheet.csv`, then compare with `review-proposed.html`. Full instructions and limits are in the packet's `README.md`. These are data-review files, not production principal-approval channels. All labels now have primary human approval. No independently adjudicated training export exists yet.

`packet.py BLUEPRINTS NEW_OUTPUT_DIRECTORY` builds a proposed-only packet from external authoring blueprints. It refuses existing directories, checks a deliberately limited local JSON Schema subset plus evidence/review invariants, and preserves policy/schema/source hashes. It neither reads regression scenarios nor executes any tool content. It accepts exactly 20 families with four variants each; extending scope requires an explicitly versioned builder and approval.

`screen.py PACKET SCENARIO_DIRECTORY NEW_REPORT_PATH` is a separate, read-only lexical contamination screen. It returns collision IDs and aggregate counts, never source scenario text. It is not a semantic-independence certificate. It must not be used to iteratively paraphrase around a detected overlap.

The external source blueprints are original Codex-authored synthetic material; no model service generated or independently labeled these rows. The original worksheets remain blank because approval was given explicitly in chat. A new external `stage-a-primary-review-v1/` sidecar records all 80 primary approvals without changing the source packet. Independent human review and review-time measurements remain unrecorded; do not infer them from the primary approval.

Unit tests use minimal invented fixtures, not the frozen regression corpus as generation material. They check that annotations do not enter the model projection, accepted labels/training eligibility cannot be inserted, unknown evidence references are rejected, output directories cannot be overwritten, and contamination reports do not disclose source text. No tool effects, model inference, hooks or training run in these tests.
