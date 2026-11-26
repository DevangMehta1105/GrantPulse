/**
 * Module C: the cleaned vocabulary of the CSR data (no imports, so `node --test` can run it).
 *
 * The National CSR Portal tags each project with one of 29 "development sectors". They follow
 * Schedule VII of the Companies Act, 2013, but some are near-duplicates and four are
 * government funds that an NGO cannot receive money from. Here they are grouped into
 * 14 cause areas an NGO can pick, plus two groups left out of matching.
 */

export interface Cause {
  id: string;
  label: string;
  /** The Schedule VII item(s) the cause falls under. */
  scheduleVII: string;
  /** The raw `development_sector` values in the CSR data. */
  sectors: string[];
}

export const CAUSES: Cause[] = [
  { id: "education", label: "Education", scheduleVII: "(ii)", sectors: ["Education", "Special Education"] },
  { id: "skills_livelihood", label: "Skills & livelihood", scheduleVII: "(ii)", sectors: ["Vocational Skills", "Livelihood Enhancement Projects"] },
  { id: "health", label: "Health care", scheduleVII: "(i)", sectors: ["Health Care"] },
  { id: "poverty_nutrition", label: "Poverty, hunger & nutrition", scheduleVII: "(i)", sectors: ["Poverty, Eradicating Hunger, Malnutrition"] },
  { id: "water_sanitation", label: "Water & sanitation", scheduleVII: "(i)", sectors: ["Sanitation", "Safe Drinking Water"] },
  { id: "women_gender", label: "Women & gender equality", scheduleVII: "(iii)", sectors: ["Women Empowerment", "Gender Equality", "Setting Up Homes And Hostels For Women"] },
  { id: "social_welfare", label: "Orphans, elderly & inequality", scheduleVII: "(iii)", sectors: ["Setting Up Orphanage", "Senior Citizens Welfare", "Socio-Economic Inequalities"] },
  { id: "environment", label: "Environment & natural resources", scheduleVII: "(iv)", sectors: ["Environmental Sustainability", "Conservation Of Natural Resources", "Agro Forestry"] },
  { id: "animal_welfare", label: "Animal welfare", scheduleVII: "(iv)", sectors: ["Animal Welfare"] },
  { id: "heritage_culture", label: "Heritage, art & culture", scheduleVII: "(v)", sectors: ["Art And Culture"] },
  { id: "armed_forces", label: "Armed forces veterans", scheduleVII: "(vi)", sectors: ["Armed Forces, Veterans, War Widows/ Dependants"] },
  { id: "sports", label: "Sports", scheduleVII: "(vii)", sectors: ["Training To Promote Sports"] },
  { id: "tech_incubators", label: "Technology incubators", scheduleVII: "(ix)", sectors: ["Technology Incubators"] },
  { id: "rural_slum", label: "Rural & slum development", scheduleVII: "(x), (xi)", sectors: ["Rural Development Projects", "Slum Area Development"] },
];

/** Money paid into government funds: counted in a company's total, never matched to an NGO. */
export const GOVT_FUND = "govt_fund";
export const GOVT_FUND_SECTORS = ["Prime Minister'S National Relief Fund", "Swachh Bharat Kosh", "Clean Ganga Fund", "Other Central Government Funds"];
/** Sector "Not Mentioned". */
export const UNKNOWN_CAUSE = "unknown";

export const ALL_INDIA = "All India";
export const STATE_NOT_MENTIONED = "Not mentioned";

const SECTOR_TO_CAUSE = new Map<string, string>();
for (const c of CAUSES) for (const s of c.sectors) SECTOR_TO_CAUSE.set(s.toLowerCase(), c.id);
for (const s of GOVT_FUND_SECTORS) SECTOR_TO_CAUSE.set(s.toLowerCase(), GOVT_FUND);
SECTOR_TO_CAUSE.set("not mentioned", UNKNOWN_CAUSE);

/** Raw `development_sector` → cause id. Throws on a value not seen when this list was made, so a new data file can't be mapped silently. */
export function causeOf(sector: string): string {
  const id = SECTOR_TO_CAUSE.get(sector.trim().toLowerCase());
  if (!id) throw new Error(`Unknown CSR development sector: "${sector}"`);
  return id;
}

export const causeLabel = (id: string) =>
  CAUSES.find((c) => c.id === id)?.label ?? (id === GOVT_FUND ? "Government funds" : "Sector not mentioned");

/** Words in an organisation's free-text sector → causes to pre-select on the CSR funders page. */
const SECTOR_HINTS: [RegExp, string][] = [
  [/educat|school|literacy|teach|learn/i, "education"],
  [/skill|livelihood|vocation|employ/i, "skills_livelihood"],
  [/health|medic|hospital|disab/i, "health"],
  [/hunger|nutrition|poverty|food/i, "poverty_nutrition"],
  [/water|sanitation|hygiene/i, "water_sanitation"],
  [/women|gender|girl/i, "women_gender"],
  [/orphan|elder|senior|child/i, "social_welfare"],
  [/environment|climate|forest|clean ?tech|green|renewable|conserv/i, "environment"],
  [/animal/i, "animal_welfare"],
  [/heritage|\barts?\b|culture|craft/i, "heritage_culture"],
  [/veteran|armed forces/i, "armed_forces"],
  [/sport/i, "sports"],
  [/incubat|startup|innovation/i, "tech_incubators"],
  [/rural|village|slum|agri/i, "rural_slum"],
];

export function causesForSector(sector: string): string[] {
  return SECTOR_HINTS.filter(([re]) => re.test(sector)).map(([, id]) => id);
}

/** The portal's spellings → the names the rest of the app uses (as in the GST state-code table). */
const STATE_ALIASES: Record<string, string> = {
  "pondicherry": "Puducherry",
  "lakshadweep islands": "Lakshadweep",
  "not mentioned": STATE_NOT_MENTIONED,
  "": STATE_NOT_MENTIONED,
};

export function normaliseState(raw: string): string {
  const s = raw.trim();
  return STATE_ALIASES[s.toLowerCase()] ?? s;
}

/** The data's `year` column ("2014-01-01") is read as the financial year starting then ("2014-15"). */
export function fyOf(year: string): string {
  const m = /^(\d{4})-/.exec(year.trim());
  if (!m) throw new Error(`Unexpected year value: "${year}"`);
  const y = Number(m[1]);
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}
