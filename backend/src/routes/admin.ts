import { Router, Request, Response } from "express";
import db from "../lib/db";
import { hashPassword, requireAdmin, requireStaff } from "../lib/auth";
import { calculateReflectionStreak, getTodayString, getWeekBoundaries } from "../lib/date-utils";
import { statusFromScore } from "../lib/ai-engine";
import { runWeeklyAnalysisForWeek } from "../lib/analysis-service";
import { runScheduledJob } from "../lib/cron-jobs";
import {
  notifyUserWithSync,
  resetComplianceCheckThrottle,
  sendEmailNotification,
} from "../lib/notifications";
import { resolveFrontendUrl } from "../lib/origins";
import { formatDiscordMention, getZapierConfig, isValidWebhookUrl, sendZapierWebhookEvent } from "../lib/zapier";
import {
  canStaffAccessStudent,
  getStaffAllowedSchools,
  inferBatchSchool,
  inferStudentSchool,
  normalizeSchool,
  normalizeSchoolList,
  SCHOOL_META,
  VALID_SCHOOLS,
} from "../lib/schools";

const router = Router();

async function getScopedStudentIds(
  staffUser: NonNullable<Express.Request["user"]>
): Promise<string[] | null> {
  if (staffUser.role !== "mentor") return null;
  const allStudents = await db.user.findMany({
    where: { role: "student" },
    select: {
      id: true,
      selectedSchool: true,
      allowedSchools: true,
      batch: { select: { school: true, name: true, track: true } },
    },
  });
  return allStudents.filter((s) => canStaffAccessStudent(staffUser, s)).map((s) => s.id);
}

// GET /api/admin/overview
router.get("/overview", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const settings = await db.systemSetting.findFirst();
    const minGoals = settings?.minWeeklyGoals || 3;
    const { weekStart, weekEnd } = getWeekBoundaries(
      undefined,
      "Asia/Kolkata",
      settings?.lockTime || "Monday 23:59"
    );

    const scopedIds = await getScopedStudentIds(user);
    const studentWhere: any = { role: "student" };
    if (scopedIds !== null) {
      studentWhere.id = { in: scopedIds };
    }

    const students = await db.user.findMany({
      where: studentWhere,
      select: { id: true },
    });
    const studentIds = students.map((s) => s.id);
    const totalStudents = students.length;

    const activeStudentIds = await db.dailyGoal.findMany({
      where: {
        userId: { in: studentIds },
        goalDate: { gte: weekStart, lte: weekEnd },
      },
      select: { userId: true },
      distinct: ["userId"],
    });

    const weeksWithGoals = await db.week.findMany({
      where: {
        userId: { in: studentIds },
        weekStart,
      },
      include: {
        _count: { select: { goals: true } },
      },
    });
    const studentsWithMinGoals = weeksWithGoals.filter((w) => w._count.goals >= minGoals).length;
    const weeklyGoalComplianceRate =
      totalStudents > 0 ? Math.round((studentsWithMinGoals / totalStudents) * 100) : 0;

    const generatedReportsCount = await db.weeklyReport.count({
      where: { status: "done", userId: { in: studentIds } },
    });
    const failedReportsCount = await db.weeklyReport.count({
      where: { status: "failed", userId: { in: studentIds } },
    });
    const totalAttempts = generatedReportsCount + failedReportsCount;
    const reportSuccessRate =
      totalAttempts > 0 ? Math.round((generatedReportsCount / totalAttempts) * 100) : 100;

    const ratedReports = await db.weeklyReport.findMany({
      where: {
        userId: { in: studentIds },
        fairnessRating: { in: ["fair", "unfair"] },
      },
      select: { fairnessRating: true },
    });
    const fairCount = ratedReports.filter((r) => r.fairnessRating === "fair").length;
    const fairnessRate =
      ratedReports.length > 0 ? Math.round((fairCount / ratedReports.length) * 100) : null;

    const reportsThisWeek = await db.weeklyReport.findMany({
      where: {
        userId: { in: studentIds },
        status: "done",
        week: { weekStart },
      },
      select: { overallPercent: true },
    });
    const avgWeeklyPercent =
      reportsThisWeek.length > 0
        ? Math.round(reportsThisWeek.reduce((acc, r) => acc + r.overallPercent, 0) / reportsThisWeek.length)
        : 0;

    const totalDailyGoalsThisWeek = await db.dailyGoal.count({
      where: {
        userId: { in: studentIds },
        goalDate: { gte: weekStart, lte: weekEnd },
      },
    });
    const totalReflectedThisWeek = await db.reflection.count({
      where: {
        dailyGoal: {
          userId: { in: studentIds },
          goalDate: { gte: weekStart, lte: weekEnd },
        },
      },
    });
    const reflectionCompletionRate =
      totalDailyGoalsThisWeek > 0
        ? Math.round((totalReflectedThisWeek / totalDailyGoalsThisWeek) * 100)
        : 0;

    const pendingDisputesCount = await db.dispute.count({
      where: { status: "pending", userId: { in: studentIds } },
    });

    const recentReports = await db.weeklyReport.findMany({
      where: { userId: { in: studentIds } },
      take: 8,
      orderBy: { generatedAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
        week: true,
      },
    });

    res.json({
      metrics: {
        totalStudents,
        activeThisWeek: activeStudentIds.length,
        averageWeeklyPercent: avgWeeklyPercent,
        reflectionCompletionRate,
        weeklyGoalComplianceRate,
        reportSuccessRate,
        fairnessRate,
        fairnessVotes: ratedReports.length,
        reportsGenerated: generatedReportsCount,
        reportsFailed: failedReportsCount,
        pendingDisputes: pendingDisputesCount,
        currentWeek: `${weekStart} to ${weekEnd}`,
      },
      recentReports,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

function buildAdminStudentRow(
  s: {
    id: string;
    name: string;
    email: string;
    selectedSchool: string | null;
    allowedSchools: string[];
    mentorId: string | null;
    isActive: boolean;
    timezone: string;
    batch: { id: string; name: string; school: string | null; track: string | null } | null;
    weeklyReports: { overallPercent: number }[];
    dailyGoals: { goalDate: string; reflection: unknown | null }[];
  },
  todayStr: string
) {
  const latestReport = s.weeklyReports[0];
  const weeklyPercent = latestReport ? Math.round(latestReport.overallPercent) : null;

  const past2Reports = s.weeklyReports.slice(0, 2);
  const lowScoresFor2Weeks =
    past2Reports.length >= 2 && past2Reports.every((r) => r.overallPercent < 40);

  const lastDaily = s.dailyGoals[0];
  const lastActiveDate = lastDaily ? lastDaily.goalDate : null;

  let inactiveDays = 999;
  if (lastActiveDate) {
    const lastDate = new Date(lastActiveDate);
    const today = new Date(todayStr);
    inactiveDays = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
  }

  const streak = calculateReflectionStreak(s.dailyGoals as any, s.timezone || "Asia/Kolkata");

  const isAtRisk =
    (weeklyPercent !== null && weeklyPercent < 40) ||
    lowScoresFor2Weeks ||
    inactiveDays >= 3;

  let riskReason = "";
  if (lowScoresFor2Weeks) {
    riskReason = "Weekly % below 40 for 2 consecutive weeks";
  } else if (weeklyPercent !== null && weeklyPercent < 40) {
    riskReason = "Weekly % below 40%";
  } else if (inactiveDays >= 3) {
    riskReason = `No entries for ${inactiveDays >= 999 ? "ever" : `${inactiveDays} days`}`;
  }

  let monthlyPercent: number | null = null;
  if (s.weeklyReports.length > 0) {
    const sum = s.weeklyReports.reduce((acc, r) => acc + r.overallPercent, 0);
    monthlyPercent = Math.round(sum / s.weeklyReports.length);
  }

  return {
    id: s.id,
    name: s.name,
    email: s.email,
    school: inferStudentSchool(s),
    batchName: s.batch?.name || "Unassigned",
    mentorId: s.mentorId,
    weeklyPercent,
    monthlyPercent,
    streak,
    lastActive: lastActiveDate || "Never",
    inactiveDays,
    isAtRisk,
    riskReason,
    isActive: s.isActive,
  };
}

// GET /api/admin/courses — Admin-only: Returns SOP, SOF, and SOB courses with their students
router.get("/courses", requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const todayStr = getTodayString();
    const allowedSchools = getStaffAllowedSchools(user);
    const visibleSchools = allowedSchools !== null ? allowedSchools : [...VALID_SCHOOLS];

    const scopedIds = await getScopedStudentIds(user);
    const where: any = { role: "student" };
    if (scopedIds !== null) {
      where.id = { in: scopedIds };
    }

    const students = await db.user.findMany({
      where,
      include: {
        batch: true,
        weeklyReports: {
          where: { status: "done" },
          orderBy: { generatedAt: "desc" },
          take: 4,
        },
        dailyGoals: {
          orderBy: { goalDate: "desc" },
          take: 30,
          include: { reflection: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const rows = students.map((s) => buildAdminStudentRow(s, todayStr));

    const courses = visibleSchools.map((code) => {
      const schoolStudents = rows.filter((r) => r.school === code);
      const scored = schoolStudents.filter((r) => r.weeklyPercent !== null);
      const averageWeeklyPercent =
        scored.length > 0
          ? Math.round(scored.reduce((sum, r) => sum + (r.weeklyPercent || 0), 0) / scored.length)
          : 0;
      const atRiskCount = schoolStudents.filter((r) => r.isAtRisk).length;

      return {
        code,
        name: SCHOOL_META[code].name,
        tagline: SCHOOL_META[code].tagline,
        studentCount: schoolStudents.length,
        atRiskCount,
        averageWeeklyPercent,
        students: schoolStudents,
      };
    });

    res.json({ courses, isAdmin: user.role === "admin" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/students
router.get("/students", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const batchId = req.query.batch as string | undefined;
    const schoolFilter = normalizeSchool(req.query.school as string | undefined);
    const riskOnly = req.query.risk === "true";
    const searchQuery = (req.query.q as string) || "";
    const todayStr = getTodayString();

    const scopedIds = await getScopedStudentIds(user);
    const where: any = { role: "student" };
    if (batchId) where.batchId = batchId;
    if (scopedIds !== null) {
      where.id = { in: scopedIds };
    }

    if (searchQuery.trim()) {
      where.OR = [
        { name: { contains: searchQuery.trim(), mode: "insensitive" } },
        { email: { contains: searchQuery.trim(), mode: "insensitive" } },
      ];
    }

    const students = await db.user.findMany({
      where,
      include: {
        batch: true,
        weeklyReports: {
          where: { status: "done" },
          orderBy: { generatedAt: "desc" },
          take: 4,
        },
        dailyGoals: {
          orderBy: { goalDate: "desc" },
          take: 30,
          include: { reflection: true },
        },
      },
      orderBy: { name: "asc" },
    });

    let studentRows = students.map((s) => buildAdminStudentRow(s, todayStr));
    if (schoolFilter) {
      studentRows = studentRows.filter((s) => s.school === schoolFilter);
    }
    const filtered = riskOnly ? studentRows.filter((s) => s.isAtRisk) : studentRows;
    res.json({ students: filtered });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/students/:id
router.get("/students/:id", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const studentId = String(req.params.id);
    const student = await db.user.findUnique({
      where: { id: studentId },
      include: {
        batch: true,
        weeks: {
          orderBy: { weekStart: "desc" },
          include: {
            goals: {
              orderBy: [{ order: "asc" }, { createdAt: "asc" }],
              include: {
                dailyGoals: {
                  include: { reflection: true },
                },
              },
            },
            reports: { orderBy: { generatedAt: "desc" } },
          },
        },
        monthlyReports: { orderBy: { month: "desc" } },
        learnings: { orderBy: { date: "desc" }, take: 40 },
      },
    });

    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    if (user.role === "mentor" && !canStaffAccessStudent(user, student)) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const mentorComments = await db.mentorComment.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
    });

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "view_student_detail",
        entity: "user",
        entityId: studentId,
        metaJson: JSON.stringify({ studentEmail: student.email }),
      },
    });

    res.json({ student, mentorComments });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/students/:id/nudge
router.post("/students/:id/nudge", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const student = await db.user.findUnique({
      where: { id: String(req.params.id) },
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

    if (!student) {
      res.status(404).json({ error: "Student not found" });
      return;
    }

    if (user.role === "mentor" && !canStaffAccessStudent(user, student)) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const customMessage =
      req.body?.message?.trim() ||
      `Hi ${student.name}, ${user.name} (${user.role}) sent you a check-in nudge. Please log your daily goals and evening reflection today!`;

    const emailed = await sendEmailNotification(
      student.email,
      "ReflectAI: Program Check-in Reminder",
      `<p>${customMessage}</p>`
    );

    const zapRes = await sendZapierWebhookEvent({
      event: "manual_nudge",
      timestamp: new Date().toISOString(),
      recipientName: student.name,
      studentName: student.name,
      recipientEmail: student.email,
      recipientRole: "student",
      school: inferStudentSchool(student),
      discordUserId: student.discordUserId || null,
      discordUsername: student.discordUsername || null,
      discordMention: formatDiscordMention(student),
      title: "Check-In Nudge from Program Staff",
      subject: "ReflectAI: Program Check-in Reminder",
      pendingTask: "Log Today's Daily Goals & Evening Reflection",
      dueDate: `${getTodayString("Asia/Kolkata")} at 20:00 IST`,
      message: customMessage,
      actionUrl: `${resolveFrontendUrl(req)}/app/today`,
      meta: {
        nudgedByName: user.name,
        nudgedByRole: user.role,
      },
    });

    const notification = await db.notification.create({
      data: {
        userId: student.id,
        title: "Check-In Nudge from Program Staff",
        type: "reminder",
        content: customMessage,
        link: "/app/today",
        channel: emailed ? "email" : zapRes.ok ? "zapier" : "in-app",
      },
    });

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "nudge_at_risk_student",
        entity: "user",
        entityId: student.id,
        metaJson: JSON.stringify({
          studentEmail: student.email,
          emailed,
          zapierSent: zapRes.ok,
        }),
      },
    });

    const channels = [emailed ? "Email" : null, zapRes.ok ? "Zapier" : null, "In-App"].filter(
      Boolean
    );

    res.json({
      success: true,
      message: `Check-in nudge sent to ${student.name} (${channels.join(" + ")}).`,
      notification,
      zapierSent: zapRes.ok,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/batches
router.get("/batches", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const mentorSchools = getStaffAllowedSchools(user);
    const batches = await db.batch.findMany({
      include: {
        users: {
          where: { role: "student" },
          include: {
            weeklyReports: {
              orderBy: { generatedAt: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const visibleBatches =
      mentorSchools !== null
        ? batches.filter((b) => mentorSchools.includes(inferBatchSchool(b)))
        : batches;

    const batchStats = visibleBatches.map((b) => {
      const studentCount = b.users.length;
      let scoreSum = 0;
      let scoredStudentsCount = 0;

      for (const st of b.users) {
        const rep = st.weeklyReports[0];
        if (rep) {
          scoreSum += rep.overallPercent;
          scoredStudentsCount++;
        }
      }

      const avgPercent = scoredStudentsCount > 0 ? Math.round(scoreSum / scoredStudentsCount) : 0;

      return {
        id: b.id,
        name: b.name,
        school: inferBatchSchool(b),
        track: b.track,
        startDate: b.startDate,
        endDate: b.endDate,
        studentCount,
        averagePercent: avgPercent,
      };
    });

    res.json({ batches: batchStats });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/batches
router.post("/batches", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { name, school, track, description, levelOrder, prerequisiteTrack, startDate, endDate } = req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: "Batch name is required" });
      return;
    }

    const batchSchool = normalizeSchool(school) || "SOP";
    const mentorSchools = getStaffAllowedSchools(user);
    if (mentorSchools !== null && !mentorSchools.includes(batchSchool)) {
      res.status(403).json({ error: `Forbidden: You do not have access to school ${batchSchool}.` });
      return;
    }

    const batch = await db.batch.create({
      data: {
        name: String(name).trim(),
        school: batchSchool,
        track: track || (batchSchool === "SOF" ? "Financial Accounting" : batchSchool === "SOB" ? "Business Management" : "Full Stack"),
        description: description?.trim() || null,
        levelOrder: Number(levelOrder) || 1,
        prerequisiteTrack: prerequisiteTrack?.trim() || null,
        startDate: new Date(startDate || new Date()),
        endDate: new Date(endDate || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)),
      },
    });

    res.json({ batch });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/admin/batches
router.patch("/batches", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { id, name, school, track, startDate, endDate } = req.body;
    if (!id) {
      res.status(400).json({ error: "Batch id is required" });
      return;
    }

    const existing = await db.batch.findUnique({ where: { id: String(id) } });
    if (!existing) {
      res.status(404).json({ error: "Batch not found" });
      return;
    }
    const mentorSchools = getStaffAllowedSchools(user);
    const parsedSchool = normalizeSchool(school);
    if (
      mentorSchools !== null &&
      (!mentorSchools.includes(inferBatchSchool(existing)) ||
        (parsedSchool && !mentorSchools.includes(parsedSchool)))
    ) {
      res.status(403).json({ error: "Forbidden: You can only manage batches in your assigned school." });
      return;
    }

    const data: any = {};
    if (name && String(name).trim()) data.name = String(name).trim();
    if (parsedSchool) data.school = parsedSchool;
    if (track) data.track = String(track).trim();
    if (startDate) data.startDate = new Date(startDate);
    if (endDate) data.endDate = new Date(endDate);

    const batch = await db.batch.update({
      where: { id: String(id) },
      data,
    });
    res.json({ batch });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/admin/batches
router.delete("/batches", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = req.query.id as string | undefined;
    if (!id) {
      res.status(400).json({ error: "Batch id is required" });
      return;
    }
    await db.user.updateMany({ where: { batchId: id }, data: { batchId: null } });
    await db.batch.delete({ where: { id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/disputes
router.get("/disputes", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const scopedIds = await getScopedStudentIds(user);
    const where: any = scopedIds !== null ? { userId: { in: scopedIds } } : {};

    const disputes = await db.dispute.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
        goalScore: {
          include: {
            dailyGoal: {
              include: {
                reflection: true,
                weeklyGoal: true,
              },
            },
            report: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ disputes });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/disputes/:id
router.post("/disputes/:id", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const disputeId = String(req.params.id);
    const { action, overrideScore, adminNotes } = req.body;

    const dispute = await db.dispute.findUnique({
      where: { id: disputeId },
      include: {
        goalScore: {
          include: {
            report: {
              include: {
                week: {
                  include: {
                    goals: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
                  },
                },
              },
            },
            dailyGoal: true,
          },
        },
      },
    });

    if (!dispute) {
      res.status(404).json({ error: "Dispute not found" });
      return;
    }

    const scopedIds = await getScopedStudentIds(user);
    if (scopedIds !== null && !scopedIds.includes(dispute.userId)) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const weekId = dispute.goalScore.report.weekId;

    if (action === "reject") {
      const updatedDispute = await db.dispute.update({
        where: { id: disputeId },
        data: {
          status: "rejected",
          resolvedBy: user.name,
          resolvedAt: new Date(),
          adminNotes: adminNotes?.trim() || "Dispute reviewed and original AI score upheld.",
        },
      });

      await notifyUserWithSync({
        userId: dispute.userId,
        title: "Score Dispute Reviewed",
        type: "alert",
        content: `Your score dispute was reviewed. Decision: Score upheld. Note: ${adminNotes || "No change made."}`,
        link: `/app/reports?weekId=${weekId}`,
        event: "dispute_resolved",
      });

      res.json({ dispute: updatedDispute, message: "Dispute rejected" });
      return;
    }

    const settings = await db.systemSetting.findFirst();
    const achievedThreshold = settings?.scoreThresholdAchieved ?? 80;
    const partialThreshold = settings?.scoreThresholdPartial ?? 40;

    const newScore = Math.max(0, Math.min(100, Number(overrideScore)));
    const newStatus = statusFromScore(newScore, achievedThreshold, partialThreshold);

    await db.goalScore.update({
      where: { id: dispute.goalScoreId },
      data: {
        score: newScore,
        status: newStatus,
        reason: `[Override by ${user.name}] ${dispute.goalScore.reason}`,
      },
    });

    const reportId = dispute.goalScore.reportId;
    const allScoresForReport = await db.goalScore.findMany({
      where: { reportId },
      include: { dailyGoal: true },
    });

    let reportData: any = {};
    try {
      reportData = JSON.parse(dispute.goalScore.report.reportJson);
    } catch {}

    const prevGoalsById = new Map<string, any>(
      Array.isArray(reportData.goals) ? reportData.goals.map((g: any) => [g.goal_id, g]) : []
    );

    const weeklyGoals = dispute.goalScore.report.week.goals;
    let weightedScoreSum = 0;
    let totalWeight = 0;
    const updatedRollups: any[] = [];

    for (const wg of weeklyGoals) {
      const linkedDailyScores = allScoresForReport.filter((s) => s.dailyGoal.weeklyGoalId === wg.id);

      let rolledScore = 0;
      let rolledStatus = "no_evidence";
      let reason = prevGoalsById.get(wg.id)?.reason || "No daily actions linked.";

      if (linkedDailyScores.length > 0) {
        const sum = linkedDailyScores.reduce((acc, s) => acc + s.score, 0);
        rolledScore = Math.min(100, Math.round(sum / linkedDailyScores.length));
        rolledStatus = statusFromScore(rolledScore, achievedThreshold, partialThreshold);
        reason = `Average of ${linkedDailyScores.length} daily score(s): ${linkedDailyScores
          .map((s) => s.reason)
          .slice(0, 2)
          .join(" | ")}`;
      }

      const weight = wg.weight || 1;
      weightedScoreSum += weight * rolledScore;
      totalWeight += weight;

      updatedRollups.push({
        goal_id: wg.id,
        title: wg.title,
        score: rolledScore,
        status: rolledStatus,
        reason,
        weight,
        category: wg.category,
      });
    }

    const recalculatedPercent =
      totalWeight > 0 ? Math.round((weightedScoreSum / totalWeight) * 10) / 10 : 0;

    const steps = updatedRollups.map((r) => ({
      goalId: r.goal_id,
      title: r.title,
      weight: r.weight,
      score: r.score,
      product: r.weight * r.score,
    }));

    reportData.overall_percent = recalculatedPercent;
    reportData.breakdown = {
      hasPlan: weeklyGoals.length > 0,
      formula:
        totalWeight > 0
          ? `(${steps.map((s) => `${s.weight} × ${s.score}`).join(" + ")}) ÷ ${totalWeight} = ${recalculatedPercent}%`
          : "No goals with weight to calculate",
      totalWeight,
      weightedScoreSum,
      calculatedPercent: recalculatedPercent,
      steps,
    };
    reportData.goals = updatedRollups;

    await db.weeklyReport.update({
      where: { id: reportId },
      data: {
        overallPercent: recalculatedPercent,
        reportJson: JSON.stringify(reportData),
      },
    });

    const updatedDispute = await db.dispute.update({
      where: { id: disputeId },
      data: {
        status: "resolved",
        overrideScore: newScore,
        resolvedBy: user.name,
        resolvedAt: new Date(),
        adminNotes:
          adminNotes?.trim() ||
          `Score updated to ${newScore}%. Weekly score recalculated to ${recalculatedPercent}%.`,
      },
    });

    await notifyUserWithSync({
      userId: dispute.userId,
      title: "Score Dispute Resolved",
      type: "dispute_resolved",
      content: `Your score dispute was resolved! Score updated to ${newScore}%. Weekly total recalculated to ${recalculatedPercent}%.`,
      link: `/app/reports?weekId=${weekId}`,
      event: "dispute_resolved",
    });

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "override_disputed_score",
        entity: "dispute",
        entityId: disputeId,
        metaJson: JSON.stringify({
          originalScore: dispute.goalScore.score,
          newScore,
          recalculatedPercent,
        }),
      },
    });

    res.json({
      success: true,
      message: `Dispute resolved. Score updated to ${newScore}%, weekly total recalculated to ${recalculatedPercent}%.`,
      dispute: updatedDispute,
      recalculatedPercent,
    });
  } catch (error: any) {
    console.error("Dispute resolution error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/reports
router.get("/reports", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const statusFilter = req.query.status as string | undefined;
    const q = ((req.query.q as string) || "").trim().toLowerCase();

    const where: any = {};
    if (statusFilter && ["done", "failed", "pending"].includes(statusFilter)) {
      where.status = statusFilter;
    }

    const scopedIds = await getScopedStudentIds(user);
    if (scopedIds !== null) {
      where.userId = { in: scopedIds };
    }

    const reports = await db.weeklyReport.findMany({
      where,
      orderBy: { generatedAt: "desc" },
      take: 100,
      include: {
        user: { select: { id: true, name: true, email: true } },
        week: { select: { id: true, weekStart: true, weekEnd: true, status: true } },
      },
    });

    const filtered = q
      ? reports.filter(
          (r) =>
            r.user?.name.toLowerCase().includes(q) ||
            r.user?.email.toLowerCase().includes(q) ||
            r.week?.weekStart.includes(q)
        )
      : reports;

    res.json({ reports: filtered });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/reports
router.post("/reports", requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const job = req.body?.job || "weekly_analysis";
    const results = await runScheduledJob(job, user.id);
    res.json({ success: true, results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/reports/:id/rerun
router.post("/reports/:id/rerun", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const reportId = String(req.params.id);
    const existingReport = await db.weeklyReport.findUnique({ where: { id: reportId } });

    if (!existingReport) {
      res.status(404).json({ error: "Report not found" });
      return;
    }

    const scopedIds = await getScopedStudentIds(user);
    if (scopedIds !== null && !scopedIds.includes(existingReport.userId)) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const { report } = await runWeeklyAnalysisForWeek({
      weekId: existingReport.weekId,
      actorId: user.id,
      existingReportId: reportId,
      isRerun: true,
    });

    res.json({
      success: true,
      message: `Analysis rerun successfully. Recalculated score: ${report.overallPercent}%`,
      report,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/settings
router.get("/settings", requireAdmin, async (_req: Request, res: Response) => {
  try {
    let settings = await db.systemSetting.findFirst();
    if (!settings) {
      settings = await db.systemSetting.create({
        data: {
          minWeeklyGoals: 3,
          maxWeeklyGoals: 10,
          lockTime: "Monday 23:59",
          dailyGoalReminderTime: "10:00",
          reminderTime: "21:30",
          scoreThresholdAchieved: 80,
          scoreThresholdPartial: 40,
          promptVersion: "v1.2",
          aiProvider: "auto",
          leaderboardEnabled: true,
          zapierEnabled: false,
        },
      });
    }
    const { zapierWebhookSecret, ...safeSettings } = settings;
    res.json({
      settings: {
        ...safeSettings,
        zapierWebhookSecret: "",
        hasZapierSecret: Boolean(
          zapierWebhookSecret?.trim() || process.env.ZAPIER_WEBHOOK_SECRET?.trim()
        ),
        envZapierConfigured: Boolean(process.env.ZAPIER_WEBHOOK_URL?.trim()),
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/settings
router.post("/settings", requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const {
      minWeeklyGoals,
      maxWeeklyGoals,
      lockTime,
      dailyGoalReminderTime,
      reminderTime,
      scoreThresholdAchieved,
      scoreThresholdPartial,
      promptVersion,
      aiProvider,
      leaderboardEnabled,
      zapierEnabled,
      zapierWebhookUrl,
      zapierWebhookSecret,
      clearZapierSecret,
    } = req.body;

    const cleanWebhookUrl = typeof zapierWebhookUrl === "string" ? zapierWebhookUrl.trim() : undefined;
    if (cleanWebhookUrl && !isValidWebhookUrl(cleanWebhookUrl)) {
      res.status(400).json({ error: "Zapier Webhook URL must be a valid http:// or https:// URL." });
      return;
    }

    const existingSettings = await db.systemSetting.findFirst();
    const nextSecret = clearZapierSecret
      ? null
      : typeof zapierWebhookSecret === "string" && zapierWebhookSecret.trim()
        ? zapierWebhookSecret.trim()
        : existingSettings?.zapierWebhookSecret ?? null;

    const payload = {
      minWeeklyGoals: Number(minWeeklyGoals) || 3,
      maxWeeklyGoals: Number(maxWeeklyGoals) || 10,
      lockTime: lockTime || "Monday 23:59",
      dailyGoalReminderTime: dailyGoalReminderTime || "10:00",
      reminderTime: reminderTime || "21:30",
      scoreThresholdAchieved: Number(scoreThresholdAchieved) || 80,
      scoreThresholdPartial: Number(scoreThresholdPartial) || 40,
      promptVersion: promptVersion || "v1.2",
      aiProvider: aiProvider || "auto",
      leaderboardEnabled: leaderboardEnabled !== undefined ? Boolean(leaderboardEnabled) : true,
      zapierEnabled:
        zapierEnabled !== undefined
          ? Boolean(zapierEnabled)
          : existingSettings?.zapierEnabled ?? false,
      zapierWebhookUrl:
        cleanWebhookUrl !== undefined
          ? cleanWebhookUrl || null
          : existingSettings?.zapierWebhookUrl ?? null,
      zapierWebhookSecret: nextSecret,
    };

    const updated = existingSettings
      ? await db.systemSetting.update({ where: { id: existingSettings.id }, data: payload })
      : await db.systemSetting.create({ data: payload });

    const { zapierWebhookSecret: savedSecret, ...safeUpdated } = updated;

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "update_system_settings",
        entity: "system_settings",
        entityId: updated.id,
        metaJson: JSON.stringify(safeUpdated),
      },
    });

    res.json({
      settings: {
        ...safeUpdated,
        zapierWebhookSecret: "",
        hasZapierSecret: Boolean(
          savedSecret?.trim() || process.env.ZAPIER_WEBHOOK_SECRET?.trim()
        ),
        envZapierConfigured: Boolean(process.env.ZAPIER_WEBHOOK_URL?.trim()),
      },
      message: "Settings saved successfully",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/zapier/test
router.post("/zapier/test", requireAdmin, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const currentConfig = await getZapierConfig();
    const webhookUrl = (
      typeof req.body?.zapierWebhookUrl === "string" && req.body.zapierWebhookUrl.trim()
        ? req.body.zapierWebhookUrl.trim()
        : currentConfig.webhookUrl
    ).trim();

    if (!isValidWebhookUrl(webhookUrl)) {
      res.status(400).json({
        error: "Enter a valid Zapier Catch Hook URL (e.g. https://hooks.zapier.com/hooks/catch/...) before testing.",
      });
      return;
    }

    const webhookSecret =
      typeof req.body?.zapierWebhookSecret === "string" && req.body.zapierWebhookSecret.trim()
        ? req.body.zapierWebhookSecret.trim()
        : currentConfig.webhookSecret;

    const result = await sendZapierWebhookEvent(
      {
        event: "zapier_test",
        timestamp: new Date().toISOString(),
        recipientName: user.name,
        studentName: user.name,
        recipientEmail: user.email,
        recipientRole: "admin",
        school: "SOP",
        discordUserId: user.discordUserId || "123456789012345678",
        discordUsername: user.discordUsername || "sample_student",
        discordMention: formatDiscordMention({
          name: user.name,
          discordUserId: user.discordUserId || "123456789012345678",
          discordUsername: user.discordUsername || "sample_student",
        }),
        title: "Daily Reflection Reminder",
        subject: "ReflectAI Reminder: Submit Your Daily Reflection",
        pendingTask: "Log Today's Daily Goals & Evening Reflection",
        dueDate: `${getTodayString("Asia/Kolkata")} at 20:00 IST`,
        message: "Sample reminder payload from ReflectAI. Please log today's goals and evening reflection before 8:00 PM IST.",
        actionUrl: `${resolveFrontendUrl(req)}/app/today`,
        date: getTodayString("Asia/Kolkata"),
        weekStart: getWeekBoundaries(undefined, "Asia/Kolkata").weekStart,
        meta: {
          minWeeklyGoals: 3,
          reminderTime: "20:00",
          triggeredBy: user.email,
        },
      },
      {
        enabled: true,
        webhookUrl,
        webhookSecret,
      }
    );

    if (!result.ok) {
      res.status(502).json({
        error: result.error || "Failed to reach Zapier webhook URL",
      });
      return;
    }

    res.json({
      success: true,
      message: `Test reminder event delivered to Zapier (HTTP ${result.status || 200}). Check your Zapier "Test trigger" tab!`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Zapier test failed" });
  }
});

// GET /api/admin/users
router.get("/users", requireAdmin, async (_req: Request, res: Response) => {
  try {
    const users = await db.user.findMany({
      include: {
        batch: { select: { id: true, name: true, school: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const mentors = users.filter((u) => u.role === "mentor" && u.isActive);
    const mentorNameMap = new Map(mentors.map((m) => [m.id, m.name]));

    res.json({
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        batchName: u.batch?.name || "Unassigned",
        batchId: u.batchId,
        selectedSchool: u.selectedSchool || null,
        allowedSchools: Array.isArray(u.allowedSchools) ? u.allowedSchools : [],
        requestedSchool: u.requestedSchool || null,
        requestedRole: u.requestedRole || null,
        mentorId: u.mentorId,
        mentorName: u.mentorId ? mentorNameMap.get(u.mentorId) || "Assigned" : null,
        isActive: u.isActive,
        timezone: u.timezone,
        createdAt: u.createdAt,
      })),
      mentors: mentors.map((m) => ({ id: m.id, name: m.name, email: m.email })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/users
router.post("/users", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { name, email, password, role, batchId, mentorId, school, allowedSchools } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ error: "Name, email, and password are required" });
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await db.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      res.status(409).json({ error: "User already exists with this email" });
      return;
    }

    const userRole = role || "student";
    const isSchoolScopedRole = userRole === "student" || userRole === "mentor";
    const hasExplicitAllowedArray = Array.isArray(allowedSchools);
    const parsedAllowed = normalizeSchoolList(allowedSchools);
    const chosenSchool =
      normalizeSchool(school) || (parsedAllowed.length > 0 ? parsedAllowed[0] : null);
    const finalAllowed = isSchoolScopedRole
      ? hasExplicitAllowedArray
        ? parsedAllowed
        : chosenSchool
        ? [chosenSchool]
        : userRole === "student"
        ? ["SOP"]
        : []
      : [];
    const effectiveSelectedSchool =
      userRole === "student"
        ? chosenSchool || "SOP"
        : userRole === "mentor"
        ? finalAllowed[0] || null
        : null;

    let assignedBatchId = userRole === "student" ? batchId || null : null;
    if (!assignedBatchId && userRole === "student" && effectiveSelectedSchool) {
      const batches = await db.batch.findMany({ orderBy: [{ levelOrder: "asc" }, { startDate: "asc" }] });
      const matched = batches.find((b) => inferBatchSchool(b) === effectiveSelectedSchool) || batches[0];
      if (matched) assignedBatchId = matched.id;
    }

    const passwordHash = await hashPassword(password);
    const newUser = await db.user.create({
      data: {
        name: String(name).trim(),
        email: cleanEmail,
        passwordHash,
        role: userRole,
        batchId: assignedBatchId,
        selectedSchool: effectiveSelectedSchool,
        allowedSchools: finalAllowed,
        mentorId: userRole === "student" ? mentorId || null : null,
        timezone: "Asia/Kolkata",
      },
    });

    if (assignedBatchId && userRole === "student") {
      await db.courseEnrollment.create({
        data: { userId: newUser.id, batchId: assignedBatchId, status: "active" },
      });
    }

    res.json({
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        selectedSchool: newUser.selectedSchool,
        allowedSchools: newUser.allowedSchools,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/admin/users
router.patch("/users", requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      userId,
      isActive,
      newPassword,
      role,
      batchId,
      mentorId,
      allowedSchools,
      selectedSchool,
      requestedRole,
      requestedSchool,
    } = req.body;

    if (!userId) {
      res.status(400).json({ error: "userId is required" });
      return;
    }

    const existingUser = await db.user.findUnique({
      where: { id: userId },
      include: { batch: true },
    });
    if (!existingUser) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const data: any = {};
    if (isActive !== undefined) data.isActive = Boolean(isActive);
    if (role) data.role = role;
    if (requestedRole === null) data.requestedRole = null;
    if (requestedSchool === null) data.requestedSchool = null;
    if (batchId !== undefined) data.batchId = batchId || null;
    if (mentorId !== undefined) data.mentorId = mentorId || null;
    if (newPassword && String(newPassword).trim().length >= 6) {
      data.passwordHash = await hashPassword(String(newPassword).trim());
    }

    if (Array.isArray(allowedSchools)) {
      const nextAllowed = normalizeSchoolList(allowedSchools);
      data.allowedSchools = nextAllowed;

      if (nextAllowed.length > 0) {
        const explicitSel = normalizeSchool(selectedSchool);
        const currentSel = normalizeSchool(existingUser.selectedSchool);
        const nextSchool =
          explicitSel && nextAllowed.includes(explicitSel)
            ? explicitSel
            : currentSel && nextAllowed.includes(currentSel)
            ? currentSel
            : nextAllowed[0];

        data.selectedSchool = nextSchool;
        if (
          existingUser.requestedSchool &&
          nextAllowed.includes(normalizeSchool(existingUser.requestedSchool)!)
        ) {
          data.requestedSchool = null;
        } else if (!existingUser.requestedSchool || nextAllowed.includes(nextSchool)) {
          data.requestedSchool = null;
        }

        const effectiveRole = role || existingUser.role;
        if (effectiveRole === "mentor") {
          data.requestedRole = null;
        }
        if (effectiveRole === "student") {
          const currentBatchSchool = existingUser.batch
            ? inferBatchSchool(existingUser.batch)
            : null;
          if (batchId === undefined && currentBatchSchool !== nextSchool) {
            const allBatches = await db.batch.findMany({
              orderBy: [{ levelOrder: "asc" }, { startDate: "asc" }],
            });
            const matchingBatch = allBatches.find((b) => inferBatchSchool(b) === nextSchool);
            if (matchingBatch) {
              data.batchId = matchingBatch.id;
              await db.courseEnrollment.upsert({
                where: { userId_batchId: { userId, batchId: matchingBatch.id } },
                update: {},
                create: { userId, batchId: matchingBatch.id, status: "active" },
              });
            }
          }
        }

        const labels = nextAllowed.map((c) => `${c} (${SCHOOL_META[c].name})`).join(", ");
        const wasPendingMentor =
          existingUser.requestedRole === "mentor" && effectiveRole === "mentor";
        await notifyUserWithSync({
          userId,
          title: wasPendingMentor
            ? "Mentor Access Approved!"
            : effectiveRole === "mentor"
            ? "Mentor School Access Updated"
            : "School Access Updated by Admin",
          type: "info",
          content: wasPendingMentor
            ? `Admin approved your Mentor access for ${labels}! You now have full Mentor Console access for your approved school.`
            : effectiveRole === "mentor"
            ? `Admin granted you Mentor access for school(s): ${labels}. You will now see cohorts and students from these schools.`
            : `Admin assigned your school access to: ${labels}.`,
          link: effectiveRole === "mentor" ? "/admin" : "/app",
          event: "access_update",
        });
      } else {
        data.selectedSchool = null;
        data.requestedSchool = null;
      }
    } else if (selectedSchool !== undefined) {
      const nextSel = normalizeSchool(selectedSchool);
      if (nextSel) data.selectedSchool = nextSel;
    }

    const updated = await db.user.update({
      where: { id: userId },
      data,
    });

    if (Array.isArray(allowedSchools)) {
      resetComplianceCheckThrottle();
    }

    res.json({
      success: true,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        batchId: updated.batchId,
        selectedSchool: updated.selectedSchool,
        allowedSchools: updated.allowedSchools,
        requestedSchool: updated.requestedSchool,
        requestedRole: updated.requestedRole,
        mentorId: updated.mentorId,
        isActive: updated.isActive,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/export
router.get("/export", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const allStudents = await db.user.findMany({
      where: { role: "student" },
      include: {
        batch: true,
        weeklyReports: {
          orderBy: { generatedAt: "desc" },
          take: 1,
        },
        dailyGoals: {
          include: { reflection: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const students =
      user.role === "mentor"
        ? allStudents.filter((s) => canStaffAccessStudent(user, s))
        : allStudents;

    const headers = [
      "Student ID",
      "Name",
      "Email",
      "Batch",
      "Latest Weekly %",
      "Total Daily Goals",
      "Reflections Logged",
      "Status",
      "Created At",
    ];

    const rows = students.map((s) => {
      const latestReport = s.weeklyReports[0];
      const percent = latestReport ? latestReport.overallPercent : "N/A";
      const totalDaily = s.dailyGoals.length;
      const reflected = s.dailyGoals.filter((d) => d.reflection !== null).length;

      return [
        `"${s.id}"`,
        `"${s.name.replace(/"/g, '""')}"`,
        `"${s.email}"`,
        `"${(s.batch?.name || "Unassigned").replace(/"/g, '""')}"`,
        `"${percent}"`,
        `"${totalDaily}"`,
        `"${reflected}"`,
        `"${s.isActive ? "Active" : "Inactive"}"`,
        `"${s.createdAt.toISOString()}"`,
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="student_cohort_export_${new Date().toISOString().substring(0, 10)}.csv"`
    );
    res.send(csvContent);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
