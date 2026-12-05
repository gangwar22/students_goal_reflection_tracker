export const VALID_SCHOOLS = ["SOP", "SOF", "SOB"] as const;
export type SchoolCode = (typeof VALID_SCHOOLS)[number];

export interface SchoolMeta {
  code: SchoolCode;
  name: string;
  tagline: string;
}

export const SCHOOL_META: Record<SchoolCode, SchoolMeta> = {
  SOP: {
    code: "SOP",
    name: "School of Programming",
    tagline: "Software Engineering, Full Stack & AI / ML",
  },
  SOF: {
    code: "SOF",
    name: "School of Finance",
    tagline: "Financial Accounting, Taxation & Corporate Finance",
  },
  SOB: {
    code: "SOB",
    name: "School of Business",
    tagline: "Business Management, Marketing & Entrepreneurship",
  },
};

export function normalizeSchool(input?: string | null): SchoolCode | null {
  if (!input || typeof input !== "string") return null;
  const upper = input.trim().toUpperCase();
  if (upper === "SOP" || upper === "SOF" || upper === "SOB") {
    return upper;
  }
  return null;
}

export function normalizeSchoolList(list?: (string | null | undefined)[] | null): SchoolCode[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<SchoolCode>();
  for (const item of list) {
    const code = normalizeSchool(item);
    if (code) seen.add(code);
  }
  return VALID_SCHOOLS.filter((s) => seen.has(s));
}

export function inferBatchSchool(batch: { school?: string | null; name: string; track?: string | null }): SchoolCode {
  const explicit = normalizeSchool(batch.school);
  if (explicit) return explicit;
  const text = `${batch.name} ${batch.track || ""}`.toLowerCase();
  if (text.includes("finance") || text.includes("accounting") || text.includes("sof")) return "SOF";
  if (text.includes("business") || text.includes("marketing") || text.includes("sob")) return "SOB";
  return "SOP";
}

export function inferStudentSchool(student: {
  selectedSchool?: string | null;
  allowedSchools?: string[] | null;
  batch?: { school?: string | null; name: string; track?: string | null } | null;
}): SchoolCode {
  const sel = normalizeSchool(student.selectedSchool);
  if (sel) return sel;
  if (student.batch) return inferBatchSchool(student.batch);
  const allowed = normalizeSchoolList(student.allowedSchools);
  if (allowed.length > 0) return allowed[0];
  return "SOP";
}

export function getStaffAllowedSchools(staffUser: {
  role: string;
  allowedSchools?: string[] | null;
}): SchoolCode[] | null {
  if (staffUser.role !== "mentor") return null; // Admin has access to all schools
  return normalizeSchoolList(staffUser.allowedSchools);
}

export function canStaffAccessStudent(
  staffUser: { role: string; allowedSchools?: string[] | null },
  student: {
    selectedSchool?: string | null;
    allowedSchools?: string[] | null;
    batch?: { school?: string | null; name: string; track?: string | null } | null;
  }
): boolean {
  const mentorSchools = getStaffAllowedSchools(staffUser);
  if (mentorSchools === null) return true; // Admin
  if (mentorSchools.length === 0) return false;
  const studentSchool = inferStudentSchool(student);
  return mentorSchools.includes(studentSchool);
}

