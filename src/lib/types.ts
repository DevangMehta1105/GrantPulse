import type { CheckResult } from "./docs/checks.ts";
import type { DocStatus } from "./docs/analyze.ts";
import type { FlagEvidence } from "./ast-engine/evidence.ts";
// Core Domain Types for GrantPulse Operating System

export type EntityType = 'Private Limited' | 'LLP' | 'Trust' | 'Society' | 'Section 8' | 'Proprietorship' | 'Partnership';
export type UdyamTier = 'Micro' | 'Small' | 'Medium' | 'None';
export type GrantType = 'Subsidy' | 'Reimbursement' | 'Equity-free Grant' | 'Concessional Loan' | 'CSR Grant';

export interface ComplianceFlags {
  hasGstin: boolean;
  gstin?: string;
  hasPan: boolean;
  pan?: string;
  hasUdyam: boolean;
  udyamNumber?: string;
  has12A: boolean;
  reg12ANumber?: string;
  has80G: boolean;
  reg80GNumber?: string;
  hasNgoDarpan: boolean;
  ngoDarpanId?: string;
  hasFcra: boolean;
  fcraNumber?: string;
  hasCsr1: boolean;
  csr1Number?: string;
  isWomanLed?: boolean;
  isScStLed?: boolean;
  isGreenfield?: boolean;
}

export interface Organization {
  id: string;
  name: string;
  entityType: EntityType;
  turnoverInr: number; // in INR
  incorporationDate: string;
  yearsOfOperation: number;
  udyamTier: UdyamTier;
  state: string;
  sector: string;
  complianceFlags: ComplianceFlags;
  missionDescription: string;
  contactEmail: string;
  created_at: string;
}

// Abstract Syntax Tree (AST) Types for Eligibility
export type AstOperator = 'AND' | 'OR' | 'NOT' | 'GTE' | 'LTE' | 'EQUALS' | 'IN' | 'CONTAINS';

export interface AstConditionNode {
  field: string; // e.g. 'turnoverInr', 'complianceFlags.has80G', 'entityType', 'udyamTier'
  operator: 'GTE' | 'LTE' | 'EQUALS' | 'IN' | 'CONTAINS';
  value: string | number | boolean | string[];
  description: string; // Human readable rule explanation
  /** Set for rules extracted from a guideline PDF (module B): the sentence the rule came from. */
  source?: RuleSource;
}

/** Where an extracted rule came from: the exact sentence in the official PDF, and its review. */
export interface RuleSource {
  quote: string;
  page?: number;
  pdf: string; // file name in data/guidelines/
  sourceUrl?: string; // official URL of that PDF
  review: 'approved' | 'edited';
  reviewedOn: string; // ISO date
}

export interface AstGroupNode {
  operator: 'AND' | 'OR' | 'NOT';
  children: AstNode[];
  description?: string;
}

export type AstNode = AstConditionNode | AstGroupNode;

export interface TraceNode {
  id: string;
  type: 'group' | 'condition';
  operator: AstOperator;
  description: string;
  passed: boolean;
  reason: string;
  children?: TraceNode[];
  actualValue?: any;
  targetValue?: any;
  source?: RuleSource;
  /** For "must hold X" rules: what backs the answer (a checked document, or only the profile). */
  evidence?: FlagEvidence;
}

export interface EvaluationResult {
  isEligible: boolean;
  matchScore: number; // 0 to 100
  passedRulesCount: number;
  totalRulesCount: number;
  trace: TraceNode;
  missingRequirements: string[];
  criticalPasses: string[];
}

export interface RequiredDocumentDef {
  docType: string;
  name: string;
  isMandatory: boolean;
  validationRegex?: string;
  description: string;
}

/**
 * Where a record came from. Every record shown on screen must carry one of these
 * so users can tell real data from demo data. Never default to 'curated_catalog'
 * or 'live_sandbox' for data that did not actually come from there.
 */
export type DataSource = 'curated_catalog' | 'uploaded_file' | 'live_sandbox' | 'synthetic_demo';

export interface SchemeProvenance {
  /** Catalog release this entry belongs to (only for curated_catalog). */
  catalogVersion?: string;
  /** Official page the entry should be checked against. */
  sourceUrl?: string;
  /** ISO date a person last checked this entry against sourceUrl. null = never verified. */
  lastVerifiedAt: string | null;
  verifiedBy?: string;
  /** Known caveats: what was changed, what still needs checking. */
  notes?: string;
  /** Set when the eligibility rules were extracted from the official guideline PDF and reviewed. */
  rulesSource?: {
    pdf: string;
    sourceUrl?: string;
    method: string; // extraction method, e.g. "llm_fixed"
    reviewedOn: string;
    reviewer: string;
    /** Criteria a machine can't check; a person must judge them. Shown, not evaluated. */
    manualChecks: { quote: string; page?: number; description?: string }[];
  };
}

export interface Scheme {
  id: string;
  /** 'scraped' is legacy (rows written by the old fixture "crawler"); treat as unverified curated data. */
  sourceType: 'curated' | 'manual' | 'csv' | 'scraped';
  sourcePortal: string; // e.g. 'myScheme.gov.in', 'csrxchange.gov.in', 'birac.nic.in'
  dataSource: DataSource;
  provenance: SchemeProvenance;
  title: string;
  ministryOrFunder: string;
  description: string;
  grantType: GrantType;
  /** in INR. 0 means the amount is not stated / varies — never substitute a guess. */
  maxFundingAmount: number;
  minFundingAmount?: number;
  subsidyPercentage?: number;
  deadline: string;
  sector: string[];
  eligibilityAst: AstGroupNode;
  requiredDocuments: RequiredDocumentDef[];
  tags: string[];
  officialPortalUrl?: string;
  created_at: string;
}

export type ApplicationState = 
  | 'Discovered'
  | 'Docs Verified'
  | 'Drafting'
  | 'Applied'
  | 'Under Review'
  | 'Sanctioned'
  | 'Rejected';

export interface StateTransitionLog {
  fromState: ApplicationState | 'Genesis';
  toState: ApplicationState;
  timestamp: string;
  actor: string;
  actionNote: string;
  previousHash: string;
  hash: string; // SHA-256(previousHash + timestamp + toState + actor + actionNote)
}

export interface Application {
  id: string;
  orgId: string;
  schemeId: string;
  currentState: ApplicationState;
  externalApplicationId?: string;
  filingReceiptUrl?: string;
  matchScore: number;
  matchTrace?: TraceNode;
  requestedAmount: number;
  sanctionedAmount?: number;
  stateHistory: StateTransitionLog[];
  created_at: string;
  updated_at: string;
}

export type DocumentType = 
  | 'GSTIN_CERTIFICATE'
  | 'PAN_CARD'
  | 'UDYAM_CERTIFICATE'
  | '12A_REGISTRATION'
  | '80G_REGISTRATION'
  | 'NGO_DARPAN_CERTIFICATE'
  | 'CSR1_CERTIFICATE'
  | 'FCRA_CERTIFICATE'
  | 'AUDITED_FINANCIALS'
  | 'PROJECT_PROPOSAL';

export interface UserDocument {
  id: string;
  orgId: string;
  docType: DocumentType;
  fileName: string;
  fileSize: number;
  fileUrl: string;
  uploadedAt: string;
  /**
   * Result of an automatic FORMAT check (regex on text the user supplied).
   * 'VERIFIED' means "the ID pattern was found", NOT that the issuing authority confirmed it.
   * Use documentStatusLabel() for user-facing text.
   */
  verificationStatus: 'VERIFIED' | 'FAILED' | 'PENDING_REVIEW';
  /** How the text that was checked was obtained. */
  textSource?: 'extracted_from_text_file' | 'typed_by_user' | 'synthetic_demo' | 'pdf_text_layer' | 'ocr';
  ocrExtractedData?: {
    extractedId?: string;
    extractedName?: string;
    issueDate?: string;
    expiryDate?: string;
    rawTextSnippet?: string;
    confidenceScore: number;
    /** Results of the offline checks in src/lib/docs (absent on documents saved before Phase 2). */
    checks?: CheckResult[];
    docStatus?: DocStatus;
    validity?: { fromAy: string; toAy: string; expiresOn: string };
    /** Mean OCR word confidence 0-100, when the text came from OCR. */
    ocrConfidence?: number;
    /** Company number read from the document, if any (checked against the profile). */
    cin?: string;
    /** When the checks were last re-run on the saved fields (see src/lib/docs/recheck.ts). */
    recheckedAt?: string;
  };
  validationErrors?: string[];
  verifiedAt?: string;
}

export type ExpenseCategory =
  | 'Capital Equipment'
  | 'Manpower & Salaries'
  | 'Testing, Audits & Certification'
  | 'Travel & Field Operations'
  | 'Consumables & Supplies'
  | 'Overheads / Admin';

export interface GrantExpense {
  id: string;
  applicationId: string;
  category: ExpenseCategory;
  amount: number;
  invoiceNumber: string;
  vendorName: string;
  /** Link to the voucher in the document vault. Empty string = no voucher attached. */
  invoiceUrl: string;
  /**
   * True only when a voucher is attached AND the expense is within its budget head.
   * GrantPulse does not audit expenses; this is a bookkeeping flag, not a compliance certification.
   */
  isCompliant: boolean;
  complianceNotes?: string;
  timestamp: string;
}

export interface CounterfactualSimulationResult {
  unlockedSchemes: {
    scheme: Scheme;
    matchScore: number;
    fundingAmount: number;
    unlockedByFixing: string[];
  }[];
  totalPotentialFundingDelta: number;
  highLeverageFixes: {
    action: string;
    schemesUnlockedCount: number;
    fundingDeltaInr: number;
  }[];
}
