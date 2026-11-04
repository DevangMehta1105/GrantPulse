import { Organization, Scheme } from "../types";
import { GrantDossier, ProposalTone, BudgetItem, MilestoneItem, SroiMetric } from "./types";

/**
 * Template-based proposal draft.
 *
 * This is NOT AI generation: it fills fixed templates with facts from the organisation
 * profile and the scheme. Rules:
 *  - Only state facts the profile actually contains (registrations, amounts, IDs).
 *  - Anything else — impact figures, beneficiary counts, project specifics — is left as a
 *    [bracketed placeholder] for the applicant.
 *  - Budget percentages are an illustrative starting split, labelled as such.
 */

const P = (what: string) => `[${what}]`;

function registrationsSentence(org: Organization): string {
  const f = org.complianceFlags;
  const held = [
    f.has12A && "Section 12A/12AB",
    f.has80G && "Section 80G",
    f.hasCsr1 && "MCA Form CSR-1",
    f.hasNgoDarpan && "NGO Darpan",
    f.hasFcra && "FCRA",
    f.hasUdyam && "Udyam",
    f.hasGstin && "GST"
  ].filter(Boolean) as string[];
  return held.length > 0
    ? `The organisation's profile records the following registrations: ${held.join(", ")}.`
    : `${P("List your statutory registrations")}`;
}

function amountText(amount: number): string {
  return amount > 0
    ? `₹${(amount / 100000).toFixed(2)} Lakhs (INR ${amount.toLocaleString("en-IN")})`
    : P("amount requested");
}

export function synthesizeGrantDossier(
  org: Organization,
  scheme: Scheme,
  tone: ProposalTone = "formal_gov",
  customNotes: string = ""
): GrantDossier {
  // Starting point only: the scheme's stated maximum (0 if not stated). The applicant should replace it.
  const amount = scheme.maxFundingAmount > 0 ? scheme.maxFundingAmount : 0;
  const sector = org.sector || P("sector");

  // 1. Narrative — built only from profile facts plus placeholders
  const header =
    `Application for: ${scheme.title}\n` +
    `Applicant: ${org.name} (${org.entityType}, ${org.state})\n` +
    `Funder: ${scheme.ministryOrFunder}\n` +
    `Amount requested: ${amountText(amount)}${amount > 0 ? " — set to the scheme's stated maximum; replace with your budget total" : ""}\n\n`;

  let executiveSummary = "";
  let problemStatement = "";
  let proposedSolution = "";

  if (tone === "deeptech_rd") {
    executiveSummary = header +
      `${org.name} proposes to ${P("describe the technology and what the grant will validate or build")}. ` +
      `${registrationsSentence(org)}`;
    problemStatement = `${P("Describe the technical problem, who faces it, and evidence of the need")}.`;
    proposedSolution = `${P("Describe your development plan, e.g. proof of concept, prototype, field trials, certification")}.`;
  } else if (tone === "csr_philanthropic") {
    executiveSummary = header +
      `${org.name} works in ${sector} and seeks CSR support to ${P("describe the programme and the community it serves")}. ` +
      `${registrationsSentence(org)}`;
    problemStatement = `${P("Describe the community need, with local data and its source")}.`;
    proposedSolution = `${P("Describe the intervention, delivery model and how outcomes will be measured")}.`;
  } else {
    executiveSummary = header +
      `Entity: ${org.entityType}${org.udyamTier !== "None" ? ` (${org.udyamTier} enterprise)` : ""}, operating in ${sector}.\n\n` +
      `${org.name} seeks support to ${P("describe the project objective")}. ${registrationsSentence(org)}`;
    problemStatement = `${P("Describe the business problem the project addresses and why grant support is needed")}.`;
    proposedSolution = `${P("Describe the activities, equipment or services the funds will pay for")}.`;
  }

  if (customNotes.trim()) {
    proposedSolution += `\n\nApplicant notes: ${customNotes.trim()}`;
  }

  // 2. Illustrative budget split (not prescribed by GFR or by the scheme)
  const split: [string, number, string][] = [
    ["Capital equipment", 45, "Equipment needed to deliver the project"],
    ["Personnel", 25, "Staff time directly on the project"],
    ["Testing, audits & certification", 15, "Third-party testing or certification, if required"],
    ["Consumables & materials", 10, "Materials used during the project"],
    ["Administration & reporting", 5, "Accounts, utilization reporting and audit fees"]
  ];
  const budgetTable: BudgetItem[] = split.map(([category, pct, justification]) => ({
    category,
    subItem: P("itemise"),
    amountInr: Math.round(amount * (pct / 100)),
    percentage: pct,
    justification: `${justification}. Illustrative ${pct}% — replace with your real budget and the heads your funder requires.`
  }));

  // 3. Milestone skeleton
  const milestones: MilestoneItem[] = [
    {
      phase: "Phase 1",
      quarter: P("months"),
      title: P("milestone title"),
      deliverables: [P("deliverable"), P("deliverable")],
      budgetAllocationInr: Math.round(amount * 0.4),
      acceptanceCriteria: P("how completion will be evidenced")
    },
    {
      phase: "Phase 2",
      quarter: P("months"),
      title: P("milestone title"),
      deliverables: [P("deliverable"), P("deliverable")],
      budgetAllocationInr: Math.round(amount * 0.4),
      acceptanceCriteria: P("how completion will be evidenced")
    },
    {
      phase: "Phase 3",
      quarter: P("months"),
      title: P("milestone title"),
      deliverables: [P("deliverable"), "Utilization certificate for funds received, as required by the sanction"],
      budgetAllocationInr: Math.round(amount * 0.2),
      acceptanceCriteria: P("how completion will be evidenced")
    }
  ];

  // 4. Impact metrics — structure only; no invented numbers or valuations
  const sroiMetrics: SroiMetric[] = [
    {
      metric: P("primary outcome, e.g. households served, jobs created, emissions avoided"),
      baseline: P("current value and data source"),
      target24Months: P("target value"),
      monetizedImpactInr: null,
      esgPillar: "Social"
    }
  ];

  // 5. Declaration — real IDs only; missing ones are placeholders
  const f = org.complianceFlags;
  const idLine = (label: string, value: string | undefined, held: boolean) =>
    held || value ? `• ${label}: ${value || P(`${label} not recorded in profile`)}\n` : "";
  const statutoryDeclaration =
    `I/We declare that the particulars furnished above are true and complete to the best of my/our knowledge.\n\n` +
    `Registrations on record:\n` +
    idLine("PAN", f.pan, f.hasPan) +
    idLine("GSTIN", f.gstin, f.hasGstin) +
    idLine("Udyam Registration", f.udyamNumber, f.hasUdyam) +
    idLine("12A/12AB URN", f.reg12ANumber, f.has12A) +
    idLine("80G URN", f.reg80GNumber, f.has80G) +
    idLine("CSR-1 Registration", f.csr1Number, f.hasCsr1) +
    `\n${P("Name, designation and signature of authorised signatory")}`;

  const draftNotice =
    "Template-based draft, not AI-generated and not ready to file. It contains only facts from your profile; " +
    "every [bracketed] item must be completed by you. Budget percentages are illustrative. " +
    "Check the funder's own format and guidelines before submitting.";

  const dossierText = [executiveSummary, problemStatement, proposedSolution, statutoryDeclaration,
    ...budgetTable.map(b => b.subItem), ...milestones.flatMap(m => [m.quarter, m.title, ...m.deliverables, m.acceptanceCriteria]),
    ...sroiMetrics.flatMap(m => [m.metric, m.baseline, m.target24Months])].join("\n");
  const placeholderCount = (dossierText.match(/\[[^\]]+\]/g) || []).length;

  return {
    dossierId: `DRAFT-${scheme.id.slice(0, 10).toUpperCase()}-${Date.now().toString().slice(-4)}`,
    generatedAt: new Date().toISOString(),
    tone,
    schemeId: scheme.id,
    schemeTitle: scheme.title,
    funderName: scheme.ministryOrFunder,
    requestedAmountInr: amount,
    applicant: {
      name: org.name,
      entityType: org.entityType,
      state: org.state,
      incorporationDate: org.incorporationDate,
      udyamTier: org.udyamTier,
      pan: f.pan || "",
      gstin: f.gstin,
      reg12A: f.reg12ANumber,
      reg80G: f.reg80GNumber,
      ngoDarpanId: f.ngoDarpanId,
      csr1Number: f.csr1Number
    },
    executiveSummary,
    problemStatement,
    proposedSolution,
    milestones,
    budgetTable,
    totalBudgetInr: amount,
    sroiMetrics,
    sroiRatio: null,
    statutoryDeclaration,
    draftNotice,
    placeholderCount
  };
}
