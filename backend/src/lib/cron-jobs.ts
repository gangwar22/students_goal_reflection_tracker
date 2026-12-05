import db from "./db";
import { getTodayString, getWeekBoundaries } from "./date-utils";
import { checkAndDispatchComplianceNotifications } from "./notifications";
import {
  generateMonthlyReportForUser,
  runWeeklyAnalysisForWeek,
} from "./analysis-service";

/**
 * PRD Section 10 Scheduled Jobs:
 * 1. daily_reminders (8:00 PM IST): reminder to students with no reflection
 * 2. weekly_analysis (Sunday 11:00 PM IST): queue weekly analysis for every student with a week
 * 3. monthly_reports (1st of month, 6:00 AM IST): generate monthly report for all students
 * 4. retry_failed (Every 15 minutes): retry failed analyses (max 3 tries)
 */

export async function runScheduledJob(
  jobType: "daily_reminders" | "weekly_analysis" | "monthly_reports" | "retry_failed" | "all",
  actorId: string = "system-cron"
) {
  const results: Record<string, any> = {};

  if (jobType === "daily_reminders" || jobType === "all") {
    results.daily_reminders = await checkAndDispatchComplianceNotifications({ force: true });
  }

  if (jobType === "weekly_analysis" || jobType === "all") {
    const { weekStart } = getWeekBoundaries(undefined, "Asia/Kolkata");
    const openWeeks = await db.week.findMany({
      where: {
        weekStart,
        status: { in: ["open", "locked"] },
      },
      select: { id: true, userId: true },
    });

    let analysed = 0;
    let failed = 0;
    for (const w of openWeeks) {
      try {
        await runWeeklyAnalysisForWeek({ weekId: w.id, actorId });
        analysed++;
      } catch {
        failed++;
      }
    }
    results.weekly_analysis = { weekStart, queued: openWeeks.length, analysed, failed };
  }

  if (jobType === "monthly_reports" || jobType === "all") {
    const todayStr = getTodayString("Asia/Kolkata");
    const currentMonth = todayStr.slice(0, 7);
    const students = await db.user.findMany({
      where: { role: "student", isActive: true },
      select: { id: true },
    });

    let generated = 0;
    for (const s of students) {
      await generateMonthlyReportForUser(s.id, currentMonth);
      generated++;
    }
    results.monthly_reports = { month: currentMonth, generated };
  }

  if (jobType === "retry_failed" || jobType === "all") {
    const failedReports = await db.weeklyReport.findMany({
      where: {
        status: "failed",
        retryCount: { lt: 3 },
      },
      take: 25,
    });

    let retriedOk = 0;
    let retriedFailed = 0;
    for (const rep of failedReports) {
      try {
        await runWeeklyAnalysisForWeek({
          weekId: rep.weekId,
          actorId,
          existingReportId: rep.id,
          isRerun: true,
        });
        retriedOk++;
      } catch {
        retriedFailed++;
      }
    }
    results.retry_failed = {
      candidates: failedReports.length,
      recovered: retriedOk,
      stillFailed: retriedFailed,
    };
  }

  await db.auditLog.create({
    data: {
      actorId,
      action: `cron_${jobType}`,
      entity: "system_job",
      entityId: jobType,
      metaJson: JSON.stringify(results),
    },
  });

  return results;
}
