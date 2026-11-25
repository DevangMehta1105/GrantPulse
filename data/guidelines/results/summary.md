# Module B results: guideline PDF to rules

Generated 2026-11-25 from 22 gold files; 1 schemes have output from every method and are scored. Micro-averaged over schemes. **Not yet scored** (some method missing): birac-big, cgtmse, ddrs, kerala-export, kerala-scaleup, minority-research, mse-cdp, msme-innovative, msme-scip, naya-savera, ngo-st, nssh, pm-vikas, pmegp, pmfme, pms, sfurti, sisfs, standup-india, swadhar-greh, zed.

| Method | Schemes | Rule P | Rule R | Rule F1 | Field P | Field R | Exact match | Judgement share | Rejected by grounding |
|---|---|---|---|---|---|---|---|---|---|
| regex | 1 | 80.0% | 80.0% | 80.0% | 100.0% | 100.0% | 0.0% | 0.0% | – |
| llm_free | 1 | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | – |
| llm_fixed_unchecked | 1 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 16.7% | – |
| llm_fixed | 1 | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 16.7% | 0 |
| regex (all schemes) | 22 | 57.1% | 47.1% | 51.6% | 71.4% | 58.8% | 4.5% | 0.0% | – |

Rule = field, operator and value all match the gold rule. Field = the right profile field was used. Judgement share = share of output items marked needs_human_judgement.

## Extraction input

Input per scheme: whole_short 9, sections 13 (whole_short = documents under 30,000 characters go in whole).
Gold quotes present in the input: 118/128 (92.2%). This caps the recall of every method.

- mse-cdp (sections): 0/7 gold quotes in the input
- msme-scip (sections): 3/4 gold quotes in the input
- zed (sections): 0/2 gold quotes in the input

## Errors of the proposed method (llm_fixed)

None.
