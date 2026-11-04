export type ProposalTone = "formal_gov" | "deeptech_rd" | "csr_philanthropic";

export interface BudgetItem {
  category: string;
  subItem: string;
  amountInr: number;
  percentage: number;
  justification: string;
}

export interface MilestoneItem {
  phase: string;
  quarter: string;
  title: string;
  deliverables: string[];
  budgetAllocationInr: number;
  acceptanceCriteria: string;
}

export interface SroiMetric {
  metric: string;
  baseline: string;
  target24Months: string;
  /** null = not estimated. GrantPulse does not invent impact valuations. */
  monetizedImpactInr: number | null;
  esgPillar: "Environmental" | "Social" | "Governance";
}

/**
 * A TEMPLATE-BASED draft. Text comes from fixed templates filled with the organisation
 * profile and scheme; there is no language model. Anything the profile does not contain
 * is left as a [bracketed placeholder] for the applicant.
 */
export interface GrantDossier {
  dossierId: string;
  generatedAt: string;
  tone: ProposalTone;
  schemeId: string;
  schemeTitle: string;
  funderName: string;
  requestedAmountInr: number;
  applicant: {
    name: string;
    entityType: string;
    state: string;
    incorporationDate: string;
    udyamTier: string;
    pan: string;
    gstin?: string;
    reg12A?: string;
    reg80G?: string;
    ngoDarpanId?: string;
    csr1Number?: string;
  };
  executiveSummary: string;
  problemStatement: string;
  proposedSolution: string;
  milestones: MilestoneItem[];
  budgetTable: BudgetItem[];
  totalBudgetInr: number;
  sroiMetrics: SroiMetric[];
  /** null until the applicant supplies real impact valuations. Never computed from placeholders. */
  sroiRatio: number | null;
  statutoryDeclaration: string;
  /** Shown with every draft: what this is and what the applicant must do. */
  draftNotice: string;
  /** Number of [bracketed] placeholders the applicant still has to fill. */
  placeholderCount: number;
}
