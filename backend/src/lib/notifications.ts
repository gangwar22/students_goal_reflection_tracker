import nodemailer from "nodemailer";
import db from "./db";
import { getTodayString, getWeekBoundaries } from "./date-utils";
import { resolveFrontendUrl } from "./origins";
import { canStaffAccessStudent, inferStudentSchool } from "./schools";
import {
  formatDiscordMention,
  getZapierConfig,
  sendZapierWebhookEvent,
  ZapierReminderEvent,
} from "./zapier";

// Throttle auto compliance check within the same reminder threshold window (4 minutes)
let lastComplianceCheckAt = 0;
let lastCheckWindowKey = "";

export function resetComplianceCheckThrottle() {
  lastComplianceCheckAt = 0;
  lastCheckWindowKey = "";
}

/** Parses HH:MM (24h) into minutes since midnight; returns fallbackMinutes if malformed. */
export function parseTimeToMinutes(timeStr: string | null | undefined, fallbackMinutes: number): number {
  const match = (timeStr || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

/** Formats 24h HH:MM string as human-readable 12h IST label (e.g. "21:30" -> "9:30 PM IST"). */
export function formatIstTimeLabel(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr, 21 * 60 + 30);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix} IST`;
}

/** Returns current IST weekday and clock minutes since midnight. */
export function getIstClockNow(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(now);

  const rawHour = Number(parts.find((p) => p.type === "hour")?.value || 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "";
  return { weekday, hour, minute, nowMinutes: hour * 60 + minute };
}

/**
 * Evaluates which compliance reminder deadlines have passed in IST:
 * - Weekly goals: Monday 10:00 AM IST (and rest of week if still below minimum)
 * - Daily goals: Every day 10:00 AM IST
 * - Daily reflection: Every day 9:30 PM (21:30) IST
 */
export function evaluateReminderWindows(params: {
  weekday: string;
  nowMinutes: number;
  morningTime?: string | null;
  eveningTime?: string | null;
  force?: boolean;
}) {
  const morningMinutes = parseTimeToMinutes(params.morningTime, 10 * 60);
  const eveningMinutes = parseTimeToMinutes(params.eveningTime, 21 * 60 + 30);
  const force = Boolean(params.force);

  return {
    morningMinutes,
    eveningMinutes,
    weeklyDue: force || (params.weekday === "Mon" ? params.nowMinutes >= morningMinutes : true),
    dailyGoalDue: force || params.nowMinutes >= morningMinutes,
    reflectionDue: force || params.nowMinutes >= eveningMinutes,
  };
}

function getFrontendUrl() {
  return resolveFrontendUrl();
}

export function isEmailConfigured(): boolean {
  const hasSmtp = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  return hasSmtp || hasResend;
}

function buildReminderEmailHtml(params: {
  studentName: string;
  title: string;
  message: string;
  ctaLabel: string;
  ctaUrl: string;
  accentColor?: string;
}) {
  const { studentName, title, message, ctaLabel, ctaUrl, accentColor = "#2563eb" } = params;
  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #f8fafc; padding: 24px; border-radius: 16px;">
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px;">
      <div style="font-size: 12px; font-weight: 700; color: ${accentColor}; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 8px;">
        ReflectAI Habit Reminder
      </div>
      <h2 style="margin: 0 0 12px 0; color: #0f172a; font-size: 20px;">${title}</h2>
      <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0 0 16px 0;">
        Hi <strong>${studentName}</strong>,
      </p>
      <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
        ${message}
      </p>
      <a href="${ctaUrl}" style="display: inline-block; background: ${accentColor}; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
        ${ctaLabel} &rarr;
      </a>
      <p style="color: #94a3b8; font-size: 11px; margin: 24px 0 0 0; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        You can manage email &amp; reminder preferences anytime from your ReflectAI Student Profile.
      </p>
    </div>
  </div>`;
}

/**
 * Sends email notification via Nodemailer SMTP (Gmail / custom SMTP) OR Resend API.
 * Gracefully no-ops and returns false if neither is configured.
 */
export async function sendEmailNotification(to: string, subject: string, html: string): Promise<boolean> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost =
    process.env.SMTP_HOST?.trim() ||
    (smtpUser?.endsWith("@gmail.com") ? "smtp.gmail.com" : "");
  const smtpPort = Number(process.env.SMTP_PORT || 587);

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: process.env.EMAIL_FROM?.trim() || `ReflectAI <${smtpUser}>`,
        to,
        subject,
        html,
      });
      return true;
    } catch (err) {
      console.error("SMTP email send error:", err);
    }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "ReflectAI <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error("Resend email error:", err);
    return false;
  }
}

type StaffMissingBucket = {
  staffIds: Map<string, Set<string>>;
  staffMentions: Map<string, Set<string>>;
};

function createStaffBucket(): StaffMissingBucket {
  return { staffIds: new Map(), staffMentions: new Map() };
}

async function dispatchStudentComplianceRule(params: {
  student: any;
  studentSchool: string;
  studentMention: string;
  relevantStaff: { id: string; name: string | null; email: string; role: string }[];
  bucket: StaffMissingBucket;
  staffAlertTitle: string;
  staffAlertType: "alert" | "warning";
  staffAlertContent: string;
  staffLabel: string;
  staffMentionLabel: string;
  studentReminderTitle: string;
  emailSubject: string;
  emailHeading: string;
  ctaLabel: string;
  ctaPath: string;
  accentColor: string;
  message: string;
  sinceDate: Date;
  zapierConfig: Awaited<ReturnType<typeof getZapierConfig>>;
  zapierEvent: ZapierReminderEvent;
  pendingTask: string;
  dueDate: string;
  todayStr: string;
  weekStart: string;
  meta: Record<string, unknown>;
  frontendUrl: string;
}): Promise<{ alertsCreated: number; emailsSent: number; zapierSent: number }> {
  let alertsCreated = 0;
  let emailsSent = 0;
  let zapierSent = 0;

  for (const staff of params.relevantStaff) {
    if (!params.bucket.staffIds.has(staff.id)) params.bucket.staffIds.set(staff.id, new Set());
    params.bucket.staffIds.get(staff.id)!.add(params.staffLabel);

    if (!params.bucket.staffMentions.has(staff.id)) {
      params.bucket.staffMentions.set(staff.id, new Set());
    }
    params.bucket.staffMentions.get(staff.id)!.add(params.staffMentionLabel);

    const existingAlert = await db.notification.findFirst({
      where: {
        userId: staff.id,
        title: params.staffAlertTitle,
        content: { contains: params.student.email },
        sentAt: { gte: params.sinceDate },
      },
    });

    if (!existingAlert) {
      await db.notification.create({
        data: {
          userId: staff.id,
          title: params.staffAlertTitle,
          content: params.staffAlertContent,
          type: params.staffAlertType,
          link: `/admin/students/${params.student.id}`,
          channel: "in-app",
        },
      });
      alertsCreated++;
    }
  }

  if (params.student.remindersEnabled !== false) {
    const existingReminder = await db.notification.findFirst({
      where: {
        userId: params.student.id,
        title: params.studentReminderTitle,
        sentAt: { gte: params.sinceDate },
      },
    });

    if (!existingReminder) {
      const actionUrl = `${params.frontendUrl}${params.ctaPath}`;
      const emailed = await sendEmailNotification(
        params.student.email,
        params.emailSubject,
        buildReminderEmailHtml({
          studentName: params.student.name,
          title: params.emailHeading,
          message: params.message,
          ctaLabel: params.ctaLabel,
          ctaUrl: actionUrl,
          accentColor: params.accentColor,
        })
      );
      if (emailed) emailsSent++;

      if (params.zapierConfig.enabled && params.zapierConfig.webhookUrl) {
        const zapRes = await sendZapierWebhookEvent(
          {
            event: params.zapierEvent,
            timestamp: new Date().toISOString(),
            recipientName: params.student.name,
            studentName: params.student.name,
            recipientEmail: params.student.email,
            recipientRole: "student",
            school: params.studentSchool,
            discordUserId: params.student.discordUserId || null,
            discordUsername: params.student.discordUsername || null,
            discordMention: params.studentMention,
            title: params.studentReminderTitle,
            subject: params.emailSubject,
            pendingTask: params.pendingTask,
            dueDate: params.dueDate,
            message: params.message,
            actionUrl,
            date: params.todayStr,
            weekStart: params.weekStart,
            meta: params.meta,
          },
          params.zapierConfig
        );
        if (zapRes.ok) zapierSent++;
      }

      await db.notification.create({
        data: {
          userId: params.student.id,
          title: params.studentReminderTitle,
          content: params.message,
          type: "reminder",
          link: params.ctaPath,
          channel: emailed ? "email" : "in-app",
        },
      });
      alertsCreated++;
    }
  }

  return { alertsCreated, emailsSent, zapierSent };
}

async function dispatchStaffMissingSummary(params: {
  bucket: StaffMissingBucket;
  summaryTitle: string;
  pendingTaskLabel: string;
  dueDateLabel: string;
  todayStr: string;
  weekStart: string;
  todayStart: Date;
  frontendUrl: string;
  staffMembers: { id: string; name: string | null; email: string; role: string }[];
  zapierConfig: Awaited<ReturnType<typeof getZapierConfig>>;
}): Promise<{ alertsCreated: number; zapierSent: number }> {
  let alertsCreated = 0;
  let zapierSent = 0;

  for (const [staffId, studentLabels] of params.bucket.staffIds.entries()) {
    if (studentLabels.size === 0) continue;
    const existingSummary = await db.notification.findFirst({
      where: {
        userId: staffId,
        title: params.summaryTitle,
        sentAt: { gte: params.todayStart },
      },
    });
    if (existingSummary) continue;

    const namesList = Array.from(studentLabels);
    const preview = namesList.slice(0, 8).join(", ");
    const suffix = namesList.length > 8 ? ` +${namesList.length - 8} more` : "";
    const summaryContent = `${namesList.length} student(s) pending (${params.todayStr}): ${preview}${suffix}.`;

    await db.notification.create({
      data: {
        userId: staffId,
        title: params.summaryTitle,
        content: summaryContent,
        type: "alert",
        link: "/admin/at-risk",
        channel: "in-app",
      },
    });
    alertsCreated++;

    if (params.zapierConfig.enabled && params.zapierConfig.webhookUrl) {
      const staff = params.staffMembers.find((s) => s.id === staffId);
      const mentionList = Array.from(params.bucket.staffMentions.get(staffId) || []);
      if (staff?.email) {
        const zapRes = await sendZapierWebhookEvent(
          {
            event: "staff_missing_summary",
            timestamp: new Date().toISOString(),
            recipientName: staff.name || staff.role,
            recipientEmail: staff.email,
            recipientRole: staff.role as "admin" | "mentor",
            discordMentions: mentionList,
            title: params.summaryTitle,
            subject: `ReflectAI Alert: ${namesList.length} Student(s) — ${params.summaryTitle}`,
            pendingTask: `${namesList.length} student(s): ${params.pendingTaskLabel}`,
            dueDate: params.dueDateLabel,
            message: summaryContent,
            actionUrl: `${params.frontendUrl}/admin/at-risk`,
            date: params.todayStr,
            weekStart: params.weekStart,
            meta: {
              pendingStudentsCount: namesList.length,
              pendingStudentsPreview: namesList.slice(0, 20),
              pendingDiscordMentions: mentionList.slice(0, 20),
            },
          },
          params.zapierConfig
        );
        if (zapRes.ok) zapierSent++;
      }
    }
  }

  return { alertsCreated, zapierSent };
}

/**
 * Checks compliance for all active students and dispatches reminders only after their configured IST cutoffs:
 * 1. Weekly goals (Monday 10:00 AM IST): remind if weekly goals < minimum
 * 2. Daily goals (Daily 10:00 AM IST): remind if today's daily goals haven't been set
 * 3. Daily reflection (Daily 9:30 PM IST): remind if today's evening reflection hasn't been submitted
 */
export async function checkAndDispatchComplianceNotifications(options?: { force?: boolean }) {
  const zapierConfig = await getZapierConfig();
  const zapierConfigured = Boolean(zapierConfig.enabled && zapierConfig.webhookUrl);
  const settings = await db.systemSetting.findFirst();
  const minWeeklyGoals = settings?.minWeeklyGoals || 3;
  const lockTime = settings?.lockTime || "Monday 23:59";
  const dailyGoalReminderTime = settings?.dailyGoalReminderTime || "10:00";
  const reminderTime = settings?.reminderTime || "21:30";

  const todayStr = getTodayString("Asia/Kolkata");
  const istClock = getIstClockNow();
  const windows = evaluateReminderWindows({
    weekday: istClock.weekday,
    nowMinutes: istClock.nowMinutes,
    morningTime: dailyGoalReminderTime,
    eveningTime: reminderTime,
    force: options?.force,
  });

  if (!options?.force && !windows.weeklyDue && !windows.dailyGoalDue && !windows.reflectionDue) {
    return {
      skipped: true,
      alertsCreated: 0,
      emailsSent: 0,
      zapierSent: 0,
      emailConfigured: isEmailConfigured(),
      zapierConfigured,
      date: todayStr,
    };
  }

  const windowKey = `${todayStr}:${windows.weeklyDue}:${windows.dailyGoalDue}:${windows.reflectionDue}`;
  const nowMs = Date.now();
  if (!options?.force && lastCheckWindowKey === windowKey && nowMs - lastComplianceCheckAt < 4 * 60 * 1000) {
    return {
      skipped: true,
      alertsCreated: 0,
      emailsSent: 0,
      zapierSent: 0,
      emailConfigured: isEmailConfigured(),
      zapierConfigured,
      date: todayStr,
    };
  }
  lastComplianceCheckAt = nowMs;
  lastCheckWindowKey = windowKey;

  const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata", lockTime);
  const frontendUrl = getFrontendUrl();
  const morningLabel = formatIstTimeLabel(dailyGoalReminderTime);
  const eveningLabel = formatIstTimeLabel(reminderTime);

  const students = await db.user.findMany({
    where: { role: "student", isActive: true },
    include: {
      batch: { select: { school: true, name: true, track: true } },
      weeks: { where: { weekStart }, include: { goals: true } },
      dailyGoals: { where: { goalDate: todayStr }, include: { reflection: true } },
    },
  });

  const staffMembers = await db.user.findMany({
    where: { role: { in: ["admin", "mentor"] }, isActive: true },
    select: { id: true, name: true, email: true, role: true, allowedSchools: true },
  });

  let alertsCreated = 0;
  let emailsSent = 0;
  let zapierSent = 0;

  const morningGoalsBucket = createStaffBucket();
  const eveningReflectionBucket = createStaffBucket();
  const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
  const weekStartDate = new Date(`${weekStart}T00:00:00.000Z`);

  for (const student of students) {
    const currentWeek = student.weeks[0];
    const weeklyGoalCount = currentWeek?.goals?.length || 0;
    const todayDailyGoals = student.dailyGoals || [];
    const hasDailyGoal = todayDailyGoals.length > 0;
    const hasReflection = todayDailyGoals.some((g) => g.reflection !== null);
    const studentSchool = inferStudentSchool(student);
    const studentMention = formatDiscordMention(student);
    const relevantStaff = staffMembers.filter((s) => canStaffAccessStudent(s, student));

    // Rule 1: Weekly goals below minimum (Monday 10:00 AM IST cutoff)
    if (windows.weeklyDue && weeklyGoalCount < minWeeklyGoals) {
      const res = await dispatchStudentComplianceRule({
        student,
        studentSchool,
        studentMention,
        relevantStaff,
        bucket: morningGoalsBucket,
        staffAlertTitle: "Monday Weekly Goals Missed",
        staffAlertType: "alert",
        staffAlertContent: `Student ${student.name} (${student.email}) [${studentSchool}] has set ${weeklyGoalCount}/${minWeeklyGoals} required weekly goals (cutoff: Monday ${morningLabel}, week ${weekStart}).`,
        staffLabel: `${student.name} (${studentSchool} • Weekly ${weeklyGoalCount}/${minWeeklyGoals})`,
        staffMentionLabel: `${studentMention} (${student.name} • ${studentSchool} • Weekly ${weeklyGoalCount}/${minWeeklyGoals})`,
        studentReminderTitle: "Monday Weekly Goals Reminder",
        emailSubject: "ReflectAI Reminder: Set Your Weekly Goals!",
        emailHeading: "Set Your Weekly Goals for This Week",
        ctaLabel: "Set Weekly Goals Now",
        ctaPath: "/app/weekly-goals",
        accentColor: "#2563eb",
        message: `You have set ${weeklyGoalCount}/${minWeeklyGoals} weekly goals for the week starting ${weekStart}. Please add at least ${minWeeklyGoals} goals (deadline: Monday ${morningLabel}).`,
        sinceDate: weekStartDate,
        zapierConfig,
        zapierEvent: "weekly_reminder",
        pendingTask: `Set at least ${minWeeklyGoals} Weekly Goals (${weeklyGoalCount}/${minWeeklyGoals})`,
        dueDate: `Monday ${morningLabel} (Week of ${weekStart})`,
        todayStr,
        weekStart,
        meta: { weeklyGoalCount, minWeeklyGoals, dailyGoalReminderTime, lockTime },
        frontendUrl,
      });
      alertsCreated += res.alertsCreated;
      emailsSent += res.emailsSent;
      zapierSent += res.zapierSent;
    }

    // Rule 2: Daily goals not set by 10:00 AM IST
    if (windows.dailyGoalDue && !hasDailyGoal) {
      const res = await dispatchStudentComplianceRule({
        student,
        studentSchool,
        studentMention,
        relevantStaff,
        bucket: morningGoalsBucket,
        staffAlertTitle: "Daily Goals Missed Alert",
        staffAlertType: "warning",
        staffAlertContent: `Student ${student.name} (${student.email}) [${studentSchool}] has not set today's daily goals by ${morningLabel} (${todayStr}).`,
        staffLabel: `${student.name} (${studentSchool} • No Daily Goals)`,
        staffMentionLabel: `${studentMention} (${student.name} • ${studentSchool} • No Daily Goals)`,
        studentReminderTitle: "Daily Goals Reminder",
        emailSubject: "ReflectAI Reminder: Set Today's Daily Goals",
        emailHeading: "Set Today's Daily Goals",
        ctaLabel: "Add Daily Goals Now",
        ctaPath: "/app/today",
        accentColor: "#2563eb",
        message: `You haven't set your daily goals for today (${todayStr}) before ${morningLabel}. Add today's planned tasks now!`,
        sinceDate: todayStart,
        zapierConfig,
        zapierEvent: "daily_reminder",
        pendingTask: `Log Today's Daily Goals (before ${morningLabel})`,
        dueDate: `${todayStr} at ${morningLabel}`,
        todayStr,
        weekStart,
        meta: { hasDailyGoal, dailyGoalReminderTime },
        frontendUrl,
      });
      alertsCreated += res.alertsCreated;
      emailsSent += res.emailsSent;
      zapierSent += res.zapierSent;
    }

    // Rule 3: Daily reflection not submitted by 9:30 PM IST
    if (windows.reflectionDue && !hasReflection) {
      const res = await dispatchStudentComplianceRule({
        student,
        studentSchool,
        studentMention,
        relevantStaff,
        bucket: eveningReflectionBucket,
        staffAlertTitle: "Daily Reflection Missed Alert",
        staffAlertType: "warning",
        staffAlertContent: `Student ${student.name} (${student.email}) [${studentSchool}] has not submitted today's daily reflection by ${eveningLabel} (${todayStr}).`,
        staffLabel: `${student.name} (${studentSchool} • No Reflection)`,
        staffMentionLabel: `${studentMention} (${student.name} • ${studentSchool} • No Reflection)`,
        studentReminderTitle: "Daily Reflection Reminder",
        emailSubject: "ReflectAI Reminder: Submit Today's Daily Reflection",
        emailHeading: "Evening Reflection Pending",
        ctaLabel: "Submit Reflection Now",
        ctaPath: "/app/today",
        accentColor: "#059669",
        message: `Your daily reflection for today (${todayStr}) wasn't submitted before ${eveningLabel}. Log What You Did, Blockers, and Learnings now!`,
        sinceDate: todayStart,
        zapierConfig,
        zapierEvent: "daily_reminder",
        pendingTask: `Submit Daily Reflection (before ${eveningLabel})`,
        dueDate: `${todayStr} at ${eveningLabel}`,
        todayStr,
        weekStart,
        meta: { hasDailyGoal, hasReflection, reminderTime },
        frontendUrl,
      });
      alertsCreated += res.alertsCreated;
      emailsSent += res.emailsSent;
      zapierSent += res.zapierSent;
    }
  }

  if (windows.weeklyDue || windows.dailyGoalDue) {
    const morningSum = await dispatchStaffMissingSummary({
      bucket: morningGoalsBucket,
      summaryTitle: "Daily & Weekly Goals Missing Summary",
      pendingTaskLabel: `Missing Weekly/Daily Goals (${morningLabel})`,
      dueDateLabel: `${todayStr} at ${morningLabel}`,
      todayStr,
      weekStart,
      todayStart,
      frontendUrl,
      staffMembers,
      zapierConfig,
    });
    alertsCreated += morningSum.alertsCreated;
    zapierSent += morningSum.zapierSent;
  }

  if (windows.reflectionDue) {
    const eveningSum = await dispatchStaffMissingSummary({
      bucket: eveningReflectionBucket,
      summaryTitle: "Evening Reflection Missing Summary",
      pendingTaskLabel: `Missing Daily Reflection (${eveningLabel})`,
      dueDateLabel: `${todayStr} at ${eveningLabel}`,
      todayStr,
      weekStart,
      todayStart,
      frontendUrl,
      staffMembers,
      zapierConfig,
    });
    alertsCreated += eveningSum.alertsCreated;
    zapierSent += eveningSum.zapierSent;
  }

  return {
    success: true,
    studentsChecked: students.length,
    staffNotified: staffMembers.length,
    alertsCreated,
    emailsSent,
    zapierSent,
    emailConfigured: isEmailConfigured(),
    zapierConfigured,
    date: todayStr,
    windows: {
      weeklyDue: windows.weeklyDue,
      dailyGoalDue: windows.dailyGoalDue,
      reflectionDue: windows.reflectionDue,
    },
  };
}

/**
 * Returns live pending compliance summary (for Zapier scheduled digest / lookup triggers).
 */
export async function getPendingComplianceSummary() {
  const settings = await db.systemSetting.findFirst();
  const minWeeklyGoals = settings?.minWeeklyGoals || 3;
  const lockTime = settings?.lockTime || "Monday 23:59";
  const dailyGoalReminderTime = settings?.dailyGoalReminderTime || "10:00";
  const reminderTime = settings?.reminderTime || "21:30";

  const todayStr = getTodayString("Asia/Kolkata");
  const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata", lockTime);
  const frontendUrl = getFrontendUrl();

  const students = await db.user.findMany({
    where: { role: "student", isActive: true },
    include: {
      batch: { select: { school: true, name: true, track: true } },
      weeks: { where: { weekStart }, include: { goals: true } },
      dailyGoals: { where: { goalDate: todayStr }, include: { reflection: true } },
    },
  });

  const pendingStudents = students
    .map((student) => {
      const weeklyGoalCount = student.weeks[0]?.goals?.length || 0;
      const hasDailyGoal = student.dailyGoals.length > 0;
      const hasReflection = student.dailyGoals.some((g) => g.reflection !== null);
      const missingWeekly = weeklyGoalCount < minWeeklyGoals;
      const missingDailyGoal = !hasDailyGoal;
      const missingReflection = !hasReflection;
      if (!missingWeekly && !missingDailyGoal && !missingReflection) return null;

      return {
        id: student.id,
        name: student.name,
        email: student.email,
        school: inferStudentSchool(student),
        discordUserId: student.discordUserId || null,
        discordUsername: student.discordUsername || null,
        discordMention: formatDiscordMention(student),
        remindersEnabled: student.remindersEnabled !== false,
        weeklyGoalCount,
        minWeeklyGoals,
        missingWeekly,
        missingDailyGoal,
        missingReflection,
        actionUrl: missingWeekly ? `${frontendUrl}/app/weekly-goals` : `${frontendUrl}/app/today`,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return {
    date: todayStr,
    weekStart,
    dailyGoalReminderTime,
    reminderTime,
    lockTime,
    pendingCount: pendingStudents.length,
    students: pendingStudents,
  };
}

export interface SyncNotificationInput {
  userId: string;
  title: string;
  type?: string;
  content: string;
  link?: string;
  channel?: string;
  event?: ZapierReminderEvent;
  pendingTask?: string;
  dueDate?: string;
  meta?: Record<string, unknown>;
}

/**
 * Creates an in-app website notification and mirrors the exact same message to Discord/Zapier.
 */
export async function notifyUserWithSync(input: SyncNotificationInput) {
  const created = await db.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      type: input.type || "info",
      content: input.content,
      link: input.link || "/app",
      channel: input.channel || "in-app",
    },
  });

  try {
    const zapierConfig = await getZapierConfig();
    if (zapierConfig.enabled && zapierConfig.webhookUrl) {
      const recipient = await db.user.findUnique({
        where: { id: input.userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          discordUserId: true,
          discordUsername: true,
          selectedSchool: true,
          allowedSchools: true,
          batch: { select: { school: true, name: true, track: true } },
        },
      });

      if (recipient) {
        const frontendUrl = getFrontendUrl();
        const todayStr = getTodayString("Asia/Kolkata");
        const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata");
        const actionPath = input.link || "/app";
        const actionUrl = actionPath.startsWith("http")
          ? actionPath
          : `${frontendUrl}${actionPath.startsWith("/") ? actionPath : `/${actionPath}`}`;
        const school =
          recipient.role === "student" ? inferStudentSchool(recipient) : recipient.selectedSchool || undefined;

        await sendZapierWebhookEvent(
          {
            event: input.event || "website_notification",
            timestamp: new Date().toISOString(),
            recipientName: recipient.name,
            studentName: recipient.name,
            recipientEmail: recipient.email,
            recipientRole: (recipient.role as "student" | "mentor" | "admin") || "student",
            school,
            discordUserId: recipient.discordUserId || null,
            discordUsername: recipient.discordUsername || null,
            discordMention: formatDiscordMention(recipient),
            title: input.title,
            subject: `ReflectAI: ${input.title}`,
            pendingTask: input.pendingTask || input.title,
            dueDate: input.dueDate || `${todayStr} (IST)`,
            message: input.content,
            actionUrl,
            date: todayStr,
            weekStart,
            meta: input.meta,
          },
          zapierConfig
        );
      }
    }
  } catch (err) {
    console.error("Failed to mirror website notification to Zapier/Discord:", err);
  }

  return created;
}

/**
 * Creates website notifications for multiple users and sends one consolidated Discord/Zapier message
 * tagging all recipients (preventing duplicate spam when notifying multiple admins or students).
 */
export async function notifyUsersWithSync(params: {
  userIds: string[];
  title: string;
  type?: string;
  content: string;
  link?: string;
  channel?: string;
  event?: ZapierReminderEvent;
  school?: string;
  pendingTask?: string;
  dueDate?: string;
  meta?: Record<string, unknown>;
}) {
  const uniqueIds = Array.from(new Set(params.userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { count: 0 };

  await db.notification.createMany({
    data: uniqueIds.map((userId) => ({
      userId,
      title: params.title,
      type: params.type || "info",
      content: params.content,
      link: params.link || "/app",
      channel: params.channel || "in-app",
      isRead: false,
    })),
  });

  try {
    const zapierConfig = await getZapierConfig();
    if (zapierConfig.enabled && zapierConfig.webhookUrl) {
      const recipients = await db.user.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          discordUserId: true,
          discordUsername: true,
        },
      });

      const primary = recipients[0];
      if (primary) {
        const frontendUrl = getFrontendUrl();
        const todayStr = getTodayString("Asia/Kolkata");
        const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata");
        const actionPath = params.link || "/app";
        const actionUrl = actionPath.startsWith("http")
          ? actionPath
          : `${frontendUrl}${actionPath.startsWith("/") ? actionPath : `/${actionPath}`}`;

        const mentions =
          recipients.some((r) => r.role === "student") || recipients.length > 1
            ? recipients.map((r) => `${formatDiscordMention(r)} (${r.name})`)
            : undefined;

        await sendZapierWebhookEvent(
          {
            event: params.event || "website_notification",
            timestamp: new Date().toISOString(),
            recipientName: primary.name,
            studentName: primary.name,
            recipientEmail: primary.email,
            recipientRole: (primary.role as "student" | "mentor" | "admin") || "student",
            school: params.school,
            discordUserId: primary.discordUserId || null,
            discordUsername: primary.discordUsername || null,
            discordMention: formatDiscordMention(primary),
            discordMentions: mentions,
            title: params.title,
            subject: `ReflectAI: ${params.title}`,
            pendingTask: params.pendingTask || params.title,
            dueDate: params.dueDate || `${todayStr} (IST)`,
            message: params.content,
            actionUrl,
            date: todayStr,
            weekStart,
            meta: {
              recipientCount: recipients.length,
              ...params.meta,
            },
          },
          zapierConfig
        );
      }
    }
  } catch (err) {
    console.error("Failed to mirror bulk website notifications to Zapier/Discord:", err);
  }

  return { count: uniqueIds.length };
}

let schedulerStarted = false;

/**
 * Runs an automatic background reminder check every 5 minutes in IST
 * so students receive Monday 10 AM Weekly Goals, Daily 10 AM Daily Goals,
 * and Daily 9:30 PM Reflection reminders automatically if not filled.
 */
export function startNotificationScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const runTick = async () => {
    try {
      const settings = await db.systemSetting.findFirst();
      const ist = getIstClockNow();
      const windows = evaluateReminderWindows({
        weekday: ist.weekday,
        nowMinutes: ist.nowMinutes,
        morningTime: settings?.dailyGoalReminderTime || "10:00",
        eveningTime: settings?.reminderTime || "21:30",
        force: false,
      });

      if (windows.weeklyDue || windows.dailyGoalDue || windows.reflectionDue) {
        await checkAndDispatchComplianceNotifications({ force: false });
      }
    } catch (err) {
      console.error("Background notification scheduler tick error:", err);
    }
  };

  setInterval(runTick, 5 * 60 * 1000);
}
