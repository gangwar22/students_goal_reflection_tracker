import nodemailer from "nodemailer";
import db from "./db";
import { getTodayString, getWeekBoundaries } from "./date-utils";
import { resolveFrontendUrl } from "./origins";
import { canStaffAccessStudent, inferStudentSchool } from "./schools";
import { formatDiscordMention, getZapierConfig, sendZapierWebhookEvent } from "./zapier";

// Throttle auto compliance check to at most once every 10 minutes
let lastComplianceCheckAt = 0;

export function resetComplianceCheckThrottle() {
  lastComplianceCheckAt = 0;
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

/**
 * Checks compliance for all active students and dispatches in-app + email notifications:
 * 1. Weekly goals missed -> Alert Admin/Mentor + Email & In-App Weekly Goal Reminder to student
 * 2. Daily goals or reflection missed -> Warning Admin/Mentor + Email & In-App Daily Reflection Reminder to student
 */
export async function checkAndDispatchComplianceNotifications(options?: { force?: boolean }) {
  const zapierConfig = await getZapierConfig();
  const zapierConfigured = Boolean(zapierConfig.enabled && zapierConfig.webhookUrl);
  const nowMs = Date.now();
  if (!options?.force && nowMs - lastComplianceCheckAt < 10 * 60 * 1000) {
    return {
      skipped: true,
      alertsCreated: 0,
      emailsSent: 0,
      zapierSent: 0,
      emailConfigured: isEmailConfigured(),
      zapierConfigured,
    };
  }
  lastComplianceCheckAt = nowMs;

  const settings = await db.systemSetting.findFirst();
  const minWeeklyGoals = settings?.minWeeklyGoals || 3;
  const lockTime = settings?.lockTime || "Monday 23:59";
  const reminderTime = settings?.reminderTime || "20:00";

  const todayStr = getTodayString("Asia/Kolkata");
  const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata", lockTime);
  const frontendUrl = getFrontendUrl();

  const students = await db.user.findMany({
    where: { role: "student", isActive: true },
    include: {
      batch: {
        select: { school: true, name: true, track: true },
      },
      weeks: {
        where: { weekStart },
        include: { goals: true },
      },
      dailyGoals: {
        where: { goalDate: todayStr },
        include: { reflection: true },
      },
    },
  });

  const staffMembers = await db.user.findMany({
    where: {
      role: { in: ["admin", "mentor"] },
      isActive: true,
    },
    select: { id: true, name: true, email: true, role: true, allowedSchools: true },
  });

  let alertsCreated = 0;
  let emailsSent = 0;
  let zapierSent = 0;
  const missingByStaff = new Map<string, Set<string>>();
  const missingMentionsByStaff = new Map<string, Set<string>>();

  for (const student of students) {
    const currentWeek = student.weeks[0];
    const weeklyGoalCount = currentWeek?.goals?.length || 0;
    const todayDailyGoals = student.dailyGoals || [];
    const hasDailyGoal = todayDailyGoals.length > 0;
    const hasReflection = todayDailyGoals.some((g) => g.reflection !== null);
    const studentSchool = inferStudentSchool(student);
    const studentMention = formatDiscordMention(student);

    const relevantStaff = staffMembers.filter((s) => canStaffAccessStudent(s, student));

    // Rule 1: Weekly goals below minimum (Monday / Weekly Planning Reminder)
    if (weeklyGoalCount < minWeeklyGoals) {
      for (const staff of relevantStaff) {
        if (!missingByStaff.has(staff.id)) missingByStaff.set(staff.id, new Set());
        missingByStaff.get(staff.id)!.add(`${student.name} (${studentSchool} • Weekly ${weeklyGoalCount}/${minWeeklyGoals})`);
        if (!missingMentionsByStaff.has(staff.id)) missingMentionsByStaff.set(staff.id, new Set());
        missingMentionsByStaff.get(staff.id)!.add(`${studentMention} (${student.name} • ${studentSchool} • Weekly ${weeklyGoalCount}/${minWeeklyGoals})`);

        const existingAlert = await db.notification.findFirst({
          where: {
            userId: staff.id,
            title: "Monday Weekly Goals Missed",
            content: { contains: student.email },
            sentAt: { gte: new Date(`${weekStart}T00:00:00.000Z`) },
          },
        });

        if (!existingAlert) {
          await db.notification.create({
            data: {
              userId: staff.id,
              title: "Monday Weekly Goals Missed",
              content: `Student ${student.name} (${student.email}) [${studentSchool}] has set ${weeklyGoalCount}/${minWeeklyGoals} required weekly goals for week starting ${weekStart}.`,
              type: "alert",
              link: `/admin/students/${student.id}`,
              channel: "in-app",
            },
          });
          alertsCreated++;
        }
      }

      if (student.remindersEnabled !== false) {
        const existingStudentReminder = await db.notification.findFirst({
          where: {
            userId: student.id,
            title: "Monday Weekly Goals Reminder",
            sentAt: { gte: new Date(`${weekStart}T00:00:00.000Z`) },
          },
        });

        if (!existingStudentReminder) {
          const msg = `You have set ${weeklyGoalCount}/${minWeeklyGoals} weekly goals for the week starting ${weekStart}. Please add at least ${minWeeklyGoals} goals with priority weights (1x-3x) before Monday 11:59 PM IST!`;

          const emailed = await sendEmailNotification(
            student.email,
            "ReflectAI Reminder: Set Your Weekly Goals!",
            buildReminderEmailHtml({
              studentName: student.name,
              title: "Set Your Weekly Goals for This Week",
              message: msg,
              ctaLabel: "Set Weekly Goals Now",
              ctaUrl: `${frontendUrl}/app/weekly-goals`,
              accentColor: "#2563eb",
            })
          );
          if (emailed) emailsSent++;

          if (zapierConfigured) {
            const zapRes = await sendZapierWebhookEvent(
              {
                event: "weekly_reminder",
                timestamp: new Date().toISOString(),
                recipientName: student.name,
                studentName: student.name,
                recipientEmail: student.email,
                recipientRole: "student",
                school: studentSchool,
                discordUserId: student.discordUserId || null,
                discordUsername: student.discordUsername || null,
                discordMention: studentMention,
                title: "Monday Weekly Goals Reminder",
                subject: "ReflectAI Reminder: Set Your Weekly Goals!",
                pendingTask: `Set at least ${minWeeklyGoals} Weekly Goals (currently ${weeklyGoalCount}/${minWeeklyGoals})`,
                dueDate: `${lockTime} IST (Week of ${weekStart})`,
                message: msg,
                actionUrl: `${frontendUrl}/app/weekly-goals`,
                date: todayStr,
                weekStart,
                meta: {
                  weeklyGoalCount,
                  minWeeklyGoals,
                  lockTime,
                },
              },
              zapierConfig
            );
            if (zapRes.ok) zapierSent++;
          }

          await db.notification.create({
            data: {
              userId: student.id,
              title: "Monday Weekly Goals Reminder",
              content: msg,
              type: "reminder",
              link: "/app/weekly-goals",
              channel: emailed ? "email" : "in-app",
            },
          });
          alertsCreated++;
        }
      }
    }

    // Rule 2: Daily goals or daily reflection pending
    if (!hasDailyGoal || !hasReflection) {
      const issueDescription = !hasDailyGoal
        ? "did not plan any daily goals"
        : "planned daily goals but has not submitted evening reflection";

      const todayStart = new Date(`${todayStr}T00:00:00.000Z`);

      for (const staff of relevantStaff) {
        if (!missingByStaff.has(staff.id)) missingByStaff.set(staff.id, new Set());
        missingByStaff
          .get(staff.id)!
          .add(`${student.name} (${studentSchool} • ${!hasDailyGoal ? "No Daily Goals" : "No Reflection"})`);
        if (!missingMentionsByStaff.has(staff.id)) missingMentionsByStaff.set(staff.id, new Set());
        missingMentionsByStaff
          .get(staff.id)!
          .add(`${studentMention} (${student.name} • ${studentSchool} • ${!hasDailyGoal ? "No Daily Goals" : "No Reflection"})`);

        const existingDailyAlert = await db.notification.findFirst({
          where: {
            userId: staff.id,
            title: "Daily Reflection Inactivity Alert",
            content: { contains: student.email },
            sentAt: { gte: todayStart },
          },
        });

        if (!existingDailyAlert) {
          await db.notification.create({
            data: {
              userId: staff.id,
              title: "Daily Reflection Inactivity Alert",
              content: `Student ${student.name} (${student.email}) [${studentSchool}] ${issueDescription} for today (${todayStr}).`,
              type: "warning",
              link: `/admin/students/${student.id}`,
              channel: "in-app",
            },
          });
          alertsCreated++;
        }
      }

      if (student.remindersEnabled !== false) {
        const existingReminder = await db.notification.findFirst({
          where: {
            userId: student.id,
            title: "Daily Reflection Reminder",
            sentAt: { gte: todayStart },
          },
        });

        if (!existingReminder) {
          const msg = !hasDailyGoal
            ? `You haven't logged any daily goals or reflection today (${todayStr}). Add your tasks and log what you accomplished before ${reminderTime} IST!`
            : `Your daily goals for today (${todayStr}) are still waiting for an evening reflection. Log What You Did, Blockers, and Learnings before ${reminderTime} IST!`;

          const emailed = await sendEmailNotification(
            student.email,
            `ReflectAI Reminder: ${!hasDailyGoal ? "Log Today's Goals & Reflection" : "Submit Your Daily Reflection"}`,
            buildReminderEmailHtml({
              studentName: student.name,
              title: !hasDailyGoal
                ? "Daily Goals & Reflection Pending"
                : "Evening Reflection Pending",
              message: msg,
              ctaLabel: "Log Today & Reflect",
              ctaUrl: `${frontendUrl}/app/today`,
              accentColor: "#059669",
            })
          );
          if (emailed) emailsSent++;

          if (zapierConfigured) {
            const zapRes = await sendZapierWebhookEvent(
              {
                event: "daily_reminder",
                timestamp: new Date().toISOString(),
                recipientName: student.name,
                studentName: student.name,
                recipientEmail: student.email,
                recipientRole: "student",
                school: studentSchool,
                discordUserId: student.discordUserId || null,
                discordUsername: student.discordUsername || null,
                discordMention: studentMention,
                title: "Daily Reflection Reminder",
                subject: `ReflectAI Reminder: ${!hasDailyGoal ? "Log Today's Goals & Reflection" : "Submit Your Daily Reflection"}`,
                pendingTask: !hasDailyGoal
                  ? "Log Today's Daily Goals & Evening Reflection"
                  : "Submit Evening Daily Reflection",
                dueDate: `${todayStr} at ${reminderTime} IST`,
                message: msg,
                actionUrl: `${frontendUrl}/app/today`,
                date: todayStr,
                weekStart,
                meta: {
                  hasDailyGoal,
                  hasReflection,
                  reminderTime,
                },
              },
              zapierConfig
            );
            if (zapRes.ok) zapierSent++;
          }

          await db.notification.create({
            data: {
              userId: student.id,
              title: "Daily Reflection Reminder",
              content: msg,
              type: "reminder",
              link: "/app/today",
              channel: emailed ? "email" : "in-app",
            },
          });
          alertsCreated++;
        }
      }
    }
  }

  // Summary notification per Mentor/Admin listing which students haven't filled goals today
  const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
  for (const [staffId, studentLabels] of missingByStaff.entries()) {
    if (studentLabels.size === 0) continue;
    const existingSummary = await db.notification.findFirst({
      where: {
        userId: staffId,
        title: "Students Missing Goals Summary",
        sentAt: { gte: todayStart },
      },
    });
    if (!existingSummary) {
      const namesList = Array.from(studentLabels);
      const preview = namesList.slice(0, 8).join(", ");
      const suffix = namesList.length > 8 ? ` +${namesList.length - 8} more` : "";
      const summaryContent = `${namesList.length} student(s) have pending goals/reflections (${todayStr}): ${preview}${suffix}.`;
      await db.notification.create({
        data: {
          userId: staffId,
          title: "Students Missing Goals Summary",
          content: summaryContent,
          type: "alert",
          link: "/admin/at-risk",
          channel: "in-app",
        },
      });
      alertsCreated++;

      if (zapierConfigured) {
        const staff = staffMembers.find((s) => s.id === staffId);
        const mentionList = Array.from(missingMentionsByStaff.get(staffId) || []);
        if (staff?.email) {
          const zapRes = await sendZapierWebhookEvent(
            {
              event: "staff_missing_summary",
              timestamp: new Date().toISOString(),
              recipientName: staff.name || staff.role,
              recipientEmail: staff.email,
              recipientRole: staff.role as "admin" | "mentor",
              discordMentions: mentionList,
              title: "Students Missing Goals Summary",
              subject: `ReflectAI Alert: ${namesList.length} Student(s) Pending Goals/Reflection (${todayStr})`,
              pendingTask: `${namesList.length} student(s) pending weekly/daily goals or reflection`,
              dueDate: `${todayStr} at ${reminderTime} IST`,
              message: summaryContent,
              actionUrl: `${frontendUrl}/admin/at-risk`,
              date: todayStr,
              weekStart,
              meta: {
                pendingStudentsCount: namesList.length,
                pendingStudentsPreview: namesList.slice(0, 20),
                pendingDiscordMentions: mentionList.slice(0, 20),
              },
            },
            zapierConfig
          );
          if (zapRes.ok) zapierSent++;
        }
      }
    }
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
  };
}

/**
 * Returns live pending compliance summary (for Zapier scheduled digest / lookup triggers).
 */
export async function getPendingComplianceSummary() {
  const settings = await db.systemSetting.findFirst();
  const minWeeklyGoals = settings?.minWeeklyGoals || 3;
  const lockTime = settings?.lockTime || "Monday 23:59";
  const reminderTime = settings?.reminderTime || "20:00";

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
      const missingReflection = hasDailyGoal && !hasReflection;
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
    reminderTime,
    lockTime,
    pendingCount: pendingStudents.length,
    students: pendingStudents,
  };
}

let schedulerStarted = false;

/**
 * Runs an automatic background reminder check every 15 minutes in IST
 * so students receive Daily & Weekly reminders via Email + In-App automatically.
 */
export function startNotificationScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const runTick = async () => {
    try {
      const settings = await db.systemSetting.findFirst();
      const reminderTime = settings?.reminderTime || "20:00";
      const [remH, remM] = reminderTime.split(":").map((n) => Number(n || 0));

      const istNowParts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        weekday: "short",
        hour12: false,
      }).formatToParts(new Date());

      const h = Number(istNowParts.find((p) => p.type === "hour")?.value || 0);
      const m = Number(istNowParts.find((p) => p.type === "minute")?.value || 0);
      const weekday = istNowParts.find((p) => p.type === "weekday")?.value || "";

      const nowMinutes = h * 60 + m;
      const reminderMinutes = remH * 60 + remM;

      // Trigger automatic dispatch on Mondays (after 10:00 AM IST) or daily at/after configured reminderTime
      if (nowMinutes >= reminderMinutes || (weekday === "Mon" && h >= 10)) {
        await checkAndDispatchComplianceNotifications({ force: false });
      }
    } catch (err) {
      console.error("Background notification scheduler tick error:", err);
    }
  };

  setInterval(runTick, 15 * 60 * 1000);
}
