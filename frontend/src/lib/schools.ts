export type SchoolCode = "SOP" | "SOF" | "SOB";

export const SCHOOLS: {
  code: SchoolCode;
  name: string;
  shortDesc: string;
}[] = [
  {
    code: "SOP",
    name: "School of Programming",
    shortDesc: "Full Stack & AI/ML",
  },
  {
    code: "SOF",
    name: "School of Finance",
    shortDesc: "Accounting & Finance",
  },
  {
    code: "SOB",
    name: "School of Business",
    shortDesc: "Management & Growth",
  },
];

export function getSchoolBadgeClass(school?: string | null) {
  if (school === "SOF") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (school === "SOB") return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-blue-50 text-blue-700 border-blue-200";
}
