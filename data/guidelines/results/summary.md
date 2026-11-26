# Module B results: guideline PDF to rules

Generated 2026-11-26 from 22 gold files; 6 schemes have output from every method and are scored. Micro-averaged over schemes. **Not yet scored** (some method missing): minority-research, mse-cdp, msme-innovative, msme-scip, naya-savera, ngo-st, nssh, pm-vikas, pmegp, pmfme, pms, sfurti, sisfs, standup-india, swadhar-greh, zed.

| Method | Schemes | Rule P | Rule R | Rule F1 | Field P | Field R | Exact match | Judgement share | Rejected by grounding |
|---|---|---|---|---|---|---|---|---|---|
| regex | 6 | 81.8% | 52.9% | 64.3% | 100.0% | 64.7% | 0.0% | 0.0% | – |
| llm_free | 6 | 0.0% | 0.0% | 0.0% | 2.7% | 5.9% | 0.0% | 0.0% | – |
| llm_fixed_unchecked | 6 | 87.5% | 82.4% | 84.8% | 93.8% | 88.2% | 50.0% | 54.3% | – |
| llm_fixed | 6 | 87.5% | 82.4% | 84.8% | 93.8% | 88.2% | 50.0% | 52.9% | 1 |
| regex (all schemes) | 22 | 57.1% | 47.1% | 51.6% | 71.4% | 58.8% | 4.5% | 0.0% | – |

Rule = field, operator and value all match the gold rule. Field = the right profile field was used. Judgement share = share of output items marked needs_human_judgement.

## Extraction input

Input per scheme: whole_short 9, sections 13 (whole_short = documents under 30,000 characters go in whole).
Gold quotes present in the input: 118/128 (92.2%). This caps the recall of every method.

- mse-cdp (sections): 0/7 gold quotes in the input
- msme-scip (sections): 3/4 gold quotes in the input
- zed (sections): 0/2 gold quotes in the input

## Errors of the proposed method (llm_fixed)

- **birac-big**: wrong `entityType|IN|llp;private limited;section 8`; missed `entityType|IN|llp;private limited`
- **cgtmse**: wrong `complianceFlags.hasUdyam|EQUALS|true`; missed `udyamTier|IN|medium;micro;small`
- **kerala-export**: wrong –; missed `sector|IN|manufacturing;service`
