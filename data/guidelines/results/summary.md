# Module B results: guideline PDF to rules

Generated 2026-11-24 from 22 gold files. Micro-averaged over schemes.

| Method | Schemes | Rule P | Rule R | Rule F1 | Field P | Field R | Exact match | Judgement share | Rejected by grounding |
|---|---|---|---|---|---|---|---|---|---|
| regex | 22 | 36.5% | 37.3% | 36.9% | 51.9% | 52.9% | 4.5% | 0.0% | – |
| llm_free | 1 | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | – |
| llm_fixed_unchecked | 1 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 66.7% | – |
| llm_fixed | 1 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 66.7% | 0 |

Rule = field, operator and value all match the gold rule. Field = the right profile field was used. Judgement share = share of output items marked needs_human_judgement.

## Errors of the proposed method (llm_fixed)

None.
