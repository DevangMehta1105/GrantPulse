"use client";

import type { DocAnalysis } from "@/lib/docs/analyze";
import React, { createContext, useContext, useState, useEffect } from "react";
import { 
  Organization, 
  Scheme, 
  UserDocument, 
  Application, 
  ApplicationState, 
  GrantExpense, 
  EvaluationResult,
  DocumentType
} from "../lib/types";
import { evaluateSchemeEligibility } from "../lib/ast-engine/evaluator";
import { buildFlagEvidence } from "../lib/ast-engine/evidence";
import { recheckDocuments, type RecheckChange } from "../lib/docs/recheck";
import { buildAnalyzedDocument } from "../lib/docs/record";
import { buildDemoData, isDemoId } from "../lib/demo";

/** Demo records cached in the browser, kept when the database list replaces the local one. */
function localDemo<T>(key: string, owner: (x: T) => string): T[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed.filter((x: T) => isDemoId(owner(x))) : [];
  } catch {
    return [];
  }
}

/** Document ids are made in upload handlers, never during render. */
const newDocumentId = () => `doc-${Date.now()}`;
import { combineReadiness, type Readiness } from "../lib/ast-engine/readiness";
import { createTransitionLog, canTransition } from "../lib/fsm/state-machine";
import { validateDocumentOcr, calculateDocumentReadiness } from "../lib/ocr/validator";
import { isSupabaseConfigured } from "../lib/supabase/client";
import {
  fetchOrganizationsFromDb,
  fetchSchemesFromDb,
  fetchUserDocumentsFromDb,
  fetchApplicationsFromDb,
  fetchGrantExpensesFromDb,
  insertOrganizationToDb,
  insertSchemesToDb,
  insertUserDocumentToDb,
  deleteUserDocumentFromDb,
  saveApplicationToDb,
  insertGrantExpenseToDb,
  getLastDbError,
  clearLastDbError
} from "../lib/supabase/service";
import { CATALOG } from "../data/catalog";
import { LEGACY_FIXTURE_NOTE } from "../lib/supabase/scheme-row";

/**
 * The curated catalog (static code) is always the base set. Other schemes (user uploads,
 * legacy rows) are added only if they don't collide with a catalog entry by id or title.
 * Anything without a provenance label (e.g. old localStorage copies of the fixture
 * "crawler" output) is labelled synthetic_demo, never presented as real catalog data.
 */
function titleKey(s: { title?: string }) {
  return (s.title || "").toLowerCase().replace(/[^a-z0-9]/g, "").trim();
}

function labelUnlabelledScheme(s: Scheme): Scheme {
  if (s.dataSource && s.provenance) return s;
  const isUpload = s.sourceType === "csv";
  return {
    ...s,
    dataSource: isUpload ? "uploaded_file" : "synthetic_demo",
    provenance: {
      sourceUrl: s.officialPortalUrl,
      lastVerifiedAt: null,
      notes: isUpload ? "Imported from a file supplied by a user. Not checked by GrantPulse." : LEGACY_FIXTURE_NOTE
    }
  };
}

function mergeWithCatalog(extra: Scheme[]): Scheme[] {
  const ids = new Set(CATALOG.schemes.map(s => s.id));
  const titles = new Set(CATALOG.schemes.map(titleKey));
  const out = [...CATALOG.schemes];
  for (const raw of extra) {
    if (!raw || !raw.title) continue;
    const s = labelUnlabelledScheme(raw);
    const key = titleKey(s);
    if (ids.has(s.id) || titles.has(key)) continue;
    ids.add(s.id);
    titles.add(key);
    out.push(s);
  }
  return out;
}

function cacheNonCatalogSchemes(all: Scheme[]) {
  const catalogIds = new Set(CATALOG.schemes.map(s => s.id));
  try {
    localStorage.setItem("grantpulse_schemes", JSON.stringify(all.filter(s => !catalogIds.has(s.id))));
  } catch {}
}

/** Describes where the text checked for a document came from. */
export interface AddDocumentOptions {
  fileSize: number;
  textSource: NonNullable<UserDocument["textSource"]>;
  /** Result of the offline document checks (src/lib/docs). When given, it replaces the old regex check. */
  analysis?: DocAnalysis;
  ocrConfidence?: number;
}

interface AppContextType {
  organizations: Organization[];
  currentOrg: Organization;
  setCurrentOrgId: (id: string) => void;
  addOrganization: (org: Organization) => void;
  /** Synthetic demo organisations (ids "demo-..."), kept in the browser only. */
  hasDemoData: boolean;
  loadDemoData: () => void;
  removeDemoData: () => void;
  schemes: Scheme[];
  addScheme: (scheme: Scheme) => void;
  batchAddSchemes: (newSchemes: Scheme[]) => void;
  documents: UserDocument[];
  addDocument: (docType: DocumentType, fileName: string, rawText: string, options: AddDocumentOptions) => { success: boolean; document: UserDocument; error?: string; recheckChanges?: RecheckChange[] };
  deleteDocument: (docId: string) => void;
  /** Re-runs the offline checks on all saved documents of the current organisation. */
  recheckOrgDocuments: () => RecheckChange[];
  applications: Application[];
  moveApplicationState: (
    appId: string, 
    targetState: ApplicationState, 
    actionNote: string,
    externalAppId?: string,
    sanctionedAmount?: number
  ) => Promise<{ success: boolean; error?: string }>;
  createNewApplication: (schemeId: string, requestedAmount: number) => Promise<Application>;
  expenses: GrantExpense[];
  addExpense: (expense: Omit<GrantExpense, "id" | "timestamp">) => void;
  getOrgEvaluation: (schemeId: string) => EvaluationResult | null;
  getOrgDocumentReadiness: (schemeId: string) => ReturnType<typeof calculateDocumentReadiness>;
  /** Rules (with document evidence) and mandatory documents combined into one explained score. */
  getOrgReadiness: (schemeId: string) => Readiness | null;
  /** True only when Supabase is configured AND the last load succeeded. */
  isCloudConnected: boolean;
  /** Last database error, shown to the user instead of silently falling back. */
  cloudError: string | null;
  isHydrating: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const EMPTY_ORGANIZATION: Organization = {
  id: "",
  name: "No Organization Enrolled",
  entityType: "Private Limited",
  turnoverInr: 0,
  incorporationDate: new Date().toISOString().split("T")[0],
  yearsOfOperation: 0,
  udyamTier: "None",
  state: "National",
  sector: "General",
  complianceFlags: {
    hasGstin: false,
    hasPan: false,
    hasUdyam: false,
    has12A: false,
    has80G: false,
    hasNgoDarpan: false,
    hasFcra: false,
    hasCsr1: false
  },
  missionDescription: "Register your organization to start grant eligibility evaluations.",
  contactEmail: "",
  created_at: new Date().toISOString()
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [currentOrgId, setCurrentOrgId] = useState<string>("");
  const [schemes, setSchemes] = useState<Scheme[]>(CATALOG.schemes);
  const [documents, setDocuments] = useState<UserDocument[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [expenses, setExpenses] = useState<GrantExpense[]>([]);
  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isHydrating, setIsHydrating] = useState<boolean>(true);

  // Initialize immediately from localStorage cache on browser mount, then hydrate fresh from Supabase
  useEffect(() => {
    try {
      const cachedSchemes = localStorage.getItem("grantpulse_schemes");
      if (cachedSchemes) {
        const parsed = JSON.parse(cachedSchemes);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // The cache only holds non-catalog schemes; the catalog always comes from code.
          setSchemes(mergeWithCatalog(parsed));
        }
      }
      const cachedOrgs = localStorage.getItem("grantpulse_orgs");
      if (cachedOrgs) {
        const parsed = JSON.parse(cachedOrgs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrganizations(parsed);
          const savedCurrentOrgId = localStorage.getItem("grantpulse_current_org_id");
          if (savedCurrentOrgId && parsed.some((o: Organization) => o.id === savedCurrentOrgId)) {
            setCurrentOrgId(savedCurrentOrgId);
          } else {
            setCurrentOrgId(parsed[0].id);
          }
        }
      }
      const cachedDocs = localStorage.getItem("grantpulse_docs");
      if (cachedDocs) {
        const parsed = JSON.parse(cachedDocs);
        if (Array.isArray(parsed) && parsed.length > 0) setDocuments(parsed);
      }
      const cachedApps = localStorage.getItem("grantpulse_apps");
      if (cachedApps) {
        const parsed = JSON.parse(cachedApps);
        if (Array.isArray(parsed) && parsed.length > 0) setApplications(parsed);
      }
      const cachedExps = localStorage.getItem("grantpulse_exps");
      if (cachedExps) {
        const parsed = JSON.parse(cachedExps);
        if (Array.isArray(parsed) && parsed.length > 0) setExpenses(parsed);
      }
    } catch (e) {
      console.warn("Could not read from local cache:", e);
    }

    async function hydrateFromSupabase() {
      clearLastDbError();
      try {
        // eslint-disable-next-line prefer-const
        let [orgs, dbSchemes, docs, apps, exps] = await Promise.all([
          fetchOrganizationsFromDb(),
          fetchSchemesFromDb(),
          fetchUserDocumentsFromDb(),
          fetchApplicationsFromDb(),
          fetchGrantExpensesFromDb()
        ]);

        if (orgs.length > 0) {
          orgs = [...orgs, ...localDemo<Organization>("grantpulse_orgs", o => o.id)];
          setOrganizations(orgs);
          try {
            localStorage.setItem("grantpulse_orgs", JSON.stringify(orgs));
          } catch {}
          setCurrentOrgId(prev => {
            const chosen = prev || orgs[0].id;
            try { localStorage.setItem("grantpulse_current_org_id", chosen); } catch {}
            return chosen;
          });
        }

        if (dbSchemes.length > 0) {
          const merged = mergeWithCatalog(dbSchemes);
          setSchemes(merged);
          cacheNonCatalogSchemes(merged);
        }

        if (docs.length > 0) {
          docs = [...docs, ...localDemo<UserDocument>("grantpulse_docs", d => d.orgId)];
          setDocuments(docs);
          try {
            localStorage.setItem("grantpulse_docs", JSON.stringify(docs));
          } catch {}
        }

        if (apps.length > 0) {
          apps = [...apps, ...localDemo<Application>("grantpulse_apps", a => a.orgId)];
          setApplications(apps);
          try {
            localStorage.setItem("grantpulse_apps", JSON.stringify(apps));
          } catch {}
        }

        if (exps.length > 0) {
          setExpenses(exps);
          try {
            localStorage.setItem("grantpulse_exps", JSON.stringify(exps));
          } catch {}
        }

        if (isSupabaseConfigured) {
          const dbErr = getLastDbError();
          setIsCloudConnected(!dbErr);
          setCloudError(dbErr);
        }
      } catch (e) {
        console.warn("Could not hydrate from Supabase:", e);
        if (isSupabaseConfigured) {
          setIsCloudConnected(false);
          setCloudError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        setIsHydrating(false);
      }
    }

    hydrateFromSupabase();
  }, []);

  const currentOrg = organizations.find(o => o.id === currentOrgId) || organizations[0] || EMPTY_ORGANIZATION;

  const handleSetCurrentOrgId = (id: string) => {
    setCurrentOrgId(id);
    try {
      localStorage.setItem("grantpulse_current_org_id", id);
    } catch {}
  };

  const addOrganization = (org: Organization) => {
    setOrganizations(prev => {
      const updated = [org, ...prev];
      try { localStorage.setItem("grantpulse_orgs", JSON.stringify(updated)); } catch {}
      return updated;
    });
    handleSetCurrentOrgId(org.id);
    if (isSupabaseConfigured) {
      insertOrganizationToDb(org);
    }
  };

  /** Loads the two synthetic demo organisations with their checked documents (browser only). */
  const loadDemoData = () => {
    const demo = buildDemoData();
    const orgs = [...demo.orgs, ...organizations.filter(o => !isDemoId(o.id))];
    const docs = [...demo.docs, ...documents.filter(d => !isDemoId(d.orgId))];
    setOrganizations(orgs);
    setDocuments(docs);
    try {
      localStorage.setItem("grantpulse_orgs", JSON.stringify(orgs));
      localStorage.setItem("grantpulse_docs", JSON.stringify(docs));
    } catch {}
    handleSetCurrentOrgId(demo.orgs[0].id);
  };

  /** Removes the demo organisations and everything attached to them; real data is untouched. */
  const removeDemoData = () => {
    const orgs = organizations.filter(o => !isDemoId(o.id));
    const docs = documents.filter(d => !isDemoId(d.orgId));
    const apps = applications.filter(a => !isDemoId(a.orgId));
    setOrganizations(orgs);
    setDocuments(docs);
    setApplications(apps);
    try {
      localStorage.setItem("grantpulse_orgs", JSON.stringify(orgs));
      localStorage.setItem("grantpulse_docs", JSON.stringify(docs));
      localStorage.setItem("grantpulse_apps", JSON.stringify(apps));
    } catch {}
    if (isDemoId(currentOrgId)) handleSetCurrentOrgId(orgs[0]?.id ?? "");
  };

  const addScheme = (newScheme: Scheme) => {
    setSchemes(prev => {
      const updated = mergeWithCatalog([newScheme, ...prev.filter(s => titleKey(s) !== titleKey(newScheme))]);
      cacheNonCatalogSchemes(updated);
      return updated;
    });
    if (isSupabaseConfigured) {
      insertSchemesToDb([newScheme]);
    }
  };

  const batchAddSchemes = async (newSchemes: Scheme[]) => {
    setSchemes(prev => {
      const incoming = new Set(newSchemes.map(titleKey));
      const updated = mergeWithCatalog([...newSchemes, ...prev.filter(s => !incoming.has(titleKey(s)))]);
      cacheNonCatalogSchemes(updated);
      return updated;
    });
    if (isSupabaseConfigured) {
      await insertSchemesToDb(newSchemes);
    }
  };

  const addDocument = (
    docType: DocumentType,
    fileName: string,
    rawText: string,
    options: AddDocumentOptions
  ): { success: boolean; document: UserDocument; error?: string; recheckChanges?: RecheckChange[] } => {
    if (options.analysis) return addAnalyzedDocument(docType, fileName, rawText, options, options.analysis);
    // Types without offline checks (FCRA, NGO Darpan, financials, proposal): format check only.
    const check = validateDocumentOcr(docType, rawText);
    const newDoc: UserDocument = {
      id: newDocumentId(),
      orgId: currentOrg.id,
      docType,
      fileName,
      fileSize: options.fileSize,
      // The file itself is not uploaded to storage yet; only the checked metadata is kept.
      fileUrl: "",
      uploadedAt: new Date().toISOString(),
      verificationStatus: check.isValid ? "VERIFIED" : "FAILED",
      textSource: options.textSource,
      ocrExtractedData: {
        extractedId: check.extractedId,
        confidenceScore: check.confidenceScore,
        rawTextSnippet: rawText.slice(0, 300)
      },
      validationErrors: check.errors,
      verifiedAt: check.isValid ? new Date().toISOString() : undefined
    };

    // Only keep documents whose format check passed
    if (check.isValid) {
      setDocuments(prev => {
        const updated = [newDoc, ...prev];
        try { localStorage.setItem("grantpulse_docs", JSON.stringify(updated)); } catch {}
        return updated;
      });
      if (isSupabaseConfigured) {
        insertUserDocumentToDb(newDoc);
      }
      return { success: true, document: newDoc };
    }
    return {
      success: false,
      document: newDoc,
      error: check.errors?.join("; ") || `The expected ${docType.replace(/_/g, " ")} number format was not found in the text.`
    };
  };

  const addAnalyzedDocument = (
    docType: DocumentType,
    fileName: string,
    rawText: string,
    options: AddDocumentOptions,
    analysis: DocAnalysis
  ): { success: boolean; document: UserDocument; error?: string; recheckChanges?: RecheckChange[] } => {
    const newDoc = buildAnalyzedDocument({
      id: newDocumentId(),
      orgId: currentOrg.id,
      docType,
      fileName,
      fileSize: options.fileSize,
      textSource: options.textSource,
      rawText,
      analysis,
      ocrConfidence: options.ocrConfidence
    });
    const problems = newDoc.validationErrors ?? [];
    if (analysis.status === "unreadable") {
      return { success: false, document: newDoc, error: problems.join(" ") || "No registration number could be read." };
    }
    // Keep documents that failed a check too: the vault shows what is wrong so it can be fixed.
    // Only VERIFIED documents count towards scheme readiness.
    // A new upload of the same type replaces the old one.
    const replaced = documents.filter(d => d.orgId === newDoc.orgId && d.docType === newDoc.docType);
    if (isSupabaseConfigured) replaced.forEach(d => deleteUserDocumentFromDb(d.id));
    const next = [newDoc, ...documents.filter(d => !(d.orgId === newDoc.orgId && d.docType === newDoc.docType))];
    // The new document may change the cross-checks of the ones already saved (e.g. a PAN
    // uploaded after the GST certificate), so re-check the organisation's other documents.
    const { all, changes } = recheckIn(next, newDoc.id);
    saveDocuments(all, all.filter(d => d.orgId === newDoc.orgId));
    return { success: true, document: newDoc, recheckChanges: changes };
  };

  /** Re-checks the current organisation's documents in `list`; `keepId` (just analysed) is kept as is. */
  const recheckIn = (list: UserDocument[], keepId?: string) => {
    const org = { name: currentOrg.name, entityType: currentOrg.entityType, state: currentOrg.state };
    const mine = list.filter(d => d.orgId === currentOrg.id);
    const { documents: rechecked, changes } = recheckDocuments(mine, org);
    const byId = new Map(rechecked.filter(d => d.id !== keepId).map(d => [d.id, d]));
    return { all: list.map(d => byId.get(d.id) ?? d), changes: changes.filter(c => c.docId !== keepId) };
  };

  const saveDocuments = (all: UserDocument[], changed: UserDocument[]) => {
    setDocuments(all);
    try { localStorage.setItem("grantpulse_docs", JSON.stringify(all)); } catch {}
    if (isSupabaseConfigured) changed.forEach(d => insertUserDocumentToDb(d));
  };

  /** "Re-check all": re-runs the offline checks on the saved fields of every document. */
  const recheckOrgDocuments = (): RecheckChange[] => {
    if (!currentOrg.id) return [];
    const { all, changes } = recheckIn(documents);
    saveDocuments(all, all.filter(d => d.orgId === currentOrg.id));
    return changes;
  };

  const deleteDocument = (docId: string) => {
    setDocuments(prev => {
      const updated = prev.filter(d => d.id !== docId);
      try { localStorage.setItem("grantpulse_docs", JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (isSupabaseConfigured) {
      deleteUserDocumentFromDb(docId);
    }
  };

  const getOrgEvaluation = (schemeId: string): EvaluationResult | null => {
    if (!currentOrg || !currentOrg.id) return null;
    const scheme = schemes.find(s => s.id === schemeId);
    if (!scheme) return null;
    // Uploaded documents are evidence for the "must hold X" rules (module A -> rule engine).
    const evidence = buildFlagEvidence(documents.filter(d => d.orgId === currentOrg.id));
    return evaluateSchemeEligibility(scheme.eligibilityAst, currentOrg, evidence);
  };

  const getOrgReadiness = (schemeId: string): Readiness | null => {
    const scheme = schemes.find(s => s.id === schemeId);
    const evaluation = getOrgEvaluation(schemeId);
    if (!scheme || !evaluation) return null;
    return combineReadiness(evaluation, scheme.requiredDocuments, getOrgDocumentReadiness(schemeId));
  };

  const getOrgDocumentReadiness = (schemeId: string) => {
    const scheme = schemes.find(s => s.id === schemeId);
    if (!scheme || !currentOrg || !currentOrg.id) {
      return { score: 0, mandatoryTotal: 0, mandatoryVerified: 0, missingMandatory: [], verifiedDocs: [] };
    }
    const orgDocs = documents.filter(d => d.orgId === currentOrg.id);
    return calculateDocumentReadiness(scheme.requiredDocuments, orgDocs);
  };

  const moveApplicationState = async (
    appId: string, 
    targetState: ApplicationState, 
    actionNote: string,
    externalAppId?: string,
    sanctionedAmount?: number
  ): Promise<{ success: boolean; error?: string }> => {
    const app = applications.find(a => a.id === appId);
    if (!app) return { success: false, error: "Application not found" };

    const scheme = schemes.find(s => s.id === app.schemeId);
    const readiness = scheme ? getOrgDocumentReadiness(scheme.id) : undefined;

    const guardCheck = canTransition(app.currentState, targetState, {
      documentReadinessScore: readiness?.score,
      externalAppId: externalAppId || app.externalApplicationId,
      sanctionedAmount: sanctionedAmount ?? app.sanctionedAmount
    });

    if (!guardCheck.allowed) {
      return { success: false, error: guardCheck.reason };
    }

    const lastLog = app.stateHistory[app.stateHistory.length - 1];
    const prevHash = lastLog ? lastLog.hash : "0000000000000000000000000000000000000000000000000000000000000000";

    const newLog = await createTransitionLog(
      app.currentState,
      targetState,
      "Workspace user",
      actionNote || `Moved to ${targetState}`,
      prevHash
    );

    let updatedAppObj: Application | null = null;

    setApplications(prev => {
      const updated = prev.map(a => {
        if (a.id === appId) {
          updatedAppObj = {
            ...a,
            currentState: targetState,
            externalApplicationId: externalAppId || a.externalApplicationId,
            sanctionedAmount: sanctionedAmount ?? a.sanctionedAmount,
            updated_at: new Date().toISOString(),
            stateHistory: [...a.stateHistory, newLog]
          };
          return updatedAppObj;
        }
        return a;
      });
      try { localStorage.setItem("grantpulse_apps", JSON.stringify(updated)); } catch {}
      return updated;
    });

    if (isSupabaseConfigured && updatedAppObj) {
      saveApplicationToDb(updatedAppObj);
    }

    return { success: true };
  };

  const createNewApplication = async (schemeId: string, requestedAmount: number): Promise<Application> => {
    const scheme = schemes.find(s => s.id === schemeId);
    const evalResult = getOrgEvaluation(schemeId);

    const genesisLog = await createTransitionLog(
      "Genesis",
      "Discovered",
      "GrantPulse rule engine",
      `Started preparing "${scheme?.title || schemeId}" (rules passed: ${evalResult?.matchScore || 0}%)`,
      "0000000000000000000000000000000000000000000000000000000000000000"
    );

    const newApp: Application = {
      id: `app-${Date.now()}`,
      orgId: currentOrg.id,
      schemeId,
      currentState: "Discovered",
      matchScore: evalResult?.matchScore || 0,
      matchTrace: evalResult?.trace,
      requestedAmount,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      stateHistory: [genesisLog]
    };

    setApplications(prev => {
      const updated = [newApp, ...prev];
      try { localStorage.setItem("grantpulse_apps", JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (isSupabaseConfigured) {
      // applications.scheme_id references schemes(id): make sure catalog entries exist in the DB first.
      if (scheme) await insertSchemesToDb([scheme]);
      const saved = await saveApplicationToDb(newApp);
      if (!saved) setCloudError(getLastDbError() || "Could not save the application to the database. It is kept in this browser only.");
    }

    return newApp;
  };

  const addExpense = (expense: Omit<GrantExpense, "id" | "timestamp">) => {
    const newExp: GrantExpense = {
      ...expense,
      id: `exp-${Date.now()}`,
      timestamp: new Date().toISOString()
    };
    setExpenses(prev => {
      const updated = [newExp, ...prev];
      try { localStorage.setItem("grantpulse_exps", JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (isSupabaseConfigured) {
      insertGrantExpenseToDb(newExp);
    }
  };

  return (
    <AppContext.Provider
      value={{
        organizations,
        currentOrg,
        setCurrentOrgId: handleSetCurrentOrgId,
        addOrganization,
        hasDemoData: organizations.some(o => isDemoId(o.id)),
        loadDemoData,
        removeDemoData,
        schemes,
        addScheme,
        batchAddSchemes,
        documents,
        addDocument,
        deleteDocument,
        recheckOrgDocuments,
        applications,
        moveApplicationState,
        createNewApplication,
        expenses,
        addExpense,
        getOrgEvaluation,
        getOrgDocumentReadiness,
        getOrgReadiness,
        isCloudConnected,
        cloudError,
        isHydrating
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
