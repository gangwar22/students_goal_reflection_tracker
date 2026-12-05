// Date utility functions for Week boundaries (Monday-Sunday in user timezone)
// Backfill window checks (48 hours), lock checks (Monday 23:59), and real streak calculation.

/**
 * Safe pure YYYY-MM-DD day shifting using UTC calendar arithmetic (no DST/local offset drift).
 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Get current date string in YYYY-MM-DD for a given timezone
 */
export function getTodayString(tz: string = "Asia/Kolkata"): string {
  const now = new Date();
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
}

/**
 * Convert a wall-clock date+time in a given IANA timezone into a UTC Date.
 */
export function zonedWallTimeToUtc(dateStr: string, timeStr: string = "23:59:59", tz: string = "Asia/Kolkata"): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm, ss] = timeStr.split(":").map((n) => Number(n || 0));
  const approxUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, ss));

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(approxUtc);

    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const zonedAsUtc = Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour") === 24 ? 0 : get("hour"),
      get("minute"),
      get("second")
    );
    const offsetMs = zonedAsUtc - approxUtc.getTime();
    return new Date(approxUtc.getTime() - offsetMs);
  } catch {
    // Fallback to IST (+05:30)
    return new Date(`${dateStr}T${timeStr}+05:30`);
  }
}

/**
 * Parse lockTime setting like "Monday 23:59" or "Tuesday 12:00" into day offset from Monday + HH:MM:59.
 */
function parseLockSetting(lockTime?: string): { dayOffset: number; timeStr: string } {
  const fallback = { dayOffset: 0, timeStr: "23:59:59" };
  if (!lockTime) return fallback;
  const lower = lockTime.toLowerCase();
  const dayNames = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  let dayOffset = 0;
  for (let i = 0; i < dayNames.length; i++) {
    if (lower.includes(dayNames[i])) {
      dayOffset = i;
      break;
    }
  }
  const timeMatch = lockTime.match(/(\d{1,2}):(\d{2})/);
  const timeStr = timeMatch
    ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}:59`
    : "23:59:59";
  return { dayOffset, timeStr };
}

/**
 * Returns Monday and Sunday of the week for a given YYYY-MM-DD date string or now (Monday-Sunday)
 */
export function getWeekBoundaries(
  dateStr?: string,
  tz: string = "Asia/Kolkata",
  lockTimeSetting: string = "Monday 23:59"
): {
  weekStart: string; // YYYY-MM-DD Monday
  weekEnd: string;   // YYYY-MM-DD Sunday
  isLocked: boolean;
  hoursUntilLock: number;
} {
  const baseYmd = dateStr || getTodayString(tz);
  const [y, m, d] = baseYmd.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));

  // UTC day of week: 0=Sun, 1=Mon, ..., 6=Sat -> convert to Mon=1 .. Sun=7
  const utcDay = utcNoon.getUTCDay();
  const currentDayIndex = utcDay === 0 ? 7 : utcDay;

  const weekStart = addDays(baseYmd, -(currentDayIndex - 1));
  const weekEnd = addDays(baseYmd, 7 - currentDayIndex);

  const { dayOffset, timeStr } = parseLockSetting(lockTimeSetting);
  const lockDateStr = addDays(weekStart, dayOffset);
  const lockUtc = zonedWallTimeToUtc(lockDateStr, timeStr, tz);

  const now = new Date();
  const isLocked = now.getTime() > lockUtc.getTime();
  const msUntilLock = lockUtc.getTime() - now.getTime();
  const hoursUntilLock = Math.max(0, Math.floor(msUntilLock / (1000 * 60 * 60)));

  return {
    weekStart,
    weekEnd,
    isLocked,
    hoursUntilLock,
  };
}

/**
 * Check if a date is within the allowable 48-hour backfill window
 */
export function isWithinBackfillWindow(goalDateStr: string, tz: string = "Asia/Kolkata"): {
  allowed: boolean;
  hoursAgo: number;
} {
  const todayStr = getTodayString(tz);
  if (goalDateStr === todayStr) {
    return { allowed: true, hoursAgo: 0 };
  }

  const goalEndUtc = zonedWallTimeToUtc(goalDateStr, "23:59:59", tz);
  const now = new Date();
  const diffMs = now.getTime() - goalEndUtc.getTime();

  // Future date (relative to user timezone) -> allow planning/logging
  if (diffMs < 0) {
    return { allowed: true, hoursAgo: 0 };
  }

  const hoursAgo = Math.floor(diffMs / (1000 * 60 * 60));
  const allowed = hoursAgo <= 48;
  return { allowed, hoursAgo };
}

/**
 * Calculate real consecutive reflection streak (in days) ending today or yesterday.
 */
export function calculateReflectionStreak(
  dailyGoals: { goalDate: string; reflection: unknown | null }[],
  tz: string = "Asia/Kolkata"
): number {
  const reflectedDays = new Set<string>();
  for (const dg of dailyGoals) {
    if (dg.reflection) {
      reflectedDays.add(dg.goalDate);
    }
  }
  if (reflectedDays.size === 0) return 0;

  const today = getTodayString(tz);
  const yesterday = addDays(today, -1);

  let cursor = reflectedDays.has(today) ? today : reflectedDays.has(yesterday) ? yesterday : "";
  if (!cursor) return 0;

  let streak = 0;
  while (reflectedDays.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * According to PRD edge cases: "Week belongs to the month in which it ends"
 */
export function getMonthForWeek(weekEnd: string): string {
  return weekEnd.substring(0, 7); // returns YYYY-MM
}

/**
 * Format date nicely for UI
 */
export function formatFriendlyDate(dateStr: string): string {
  if (!dateStr) return "";
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return dt.toLocaleDateString("en-US", {
      timeZone: "UTC",
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}
