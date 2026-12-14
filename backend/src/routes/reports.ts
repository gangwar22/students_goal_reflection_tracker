import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { getTodayString } from "../lib/date-utils";
import { generateMonthlyReportForUser, runWeeklyAnalysisForWeek } from "../lib/analysis-service";
import { canStaffAccessStudent } from "../lib/schools";

const router = Router();
router.use(requireAuth);

async function verifyMentorStudentAccess(
  user: NonNullable<Express.Request["user"]>,
  targetUserId: string
): Promise<boolean> {
  if (user.role !== "mentor") return true;
  const student = await db.user.findUnique({
    where: { id: targetUserId },
    select: {
      selectedSchool: true,
      allowedSchools: true,
      batch: { select: { school: true, name: true, track: true } },
    },
  });
  if (!student) return false;
  return canStaffAccessStudent(user, student);
}

// GET /api/reports/monthly
router.get("/monthly", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const studentId = req.query.studentId as string | undefined;
    const targetUserId =
      (user.role === "admin" || user.role === "mentor") && studentId ? studentId : user.id;

    if (user.role === "mentor" && !(await verifyMentorStudentAccess(user, targetUserId))) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    let month = req.query.month as string | undefined;
    if (!month) {
      month = getTodayString(user.timezone).substring(0, 7);
    }

    const data = await generateMonthlyReportForUser(targetUserId, month);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/reports/monthly
router.post("/monthly", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const studentId = req.query.studentId as string | undefined;
    const targetUserId =
      (user.role === "admin" || user.role === "mentor") && studentId ? studentId : user.id;

    if (user.role === "mentor" && !(await verifyMentorStudentAccess(user, targetUserId))) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    let month = req.body?.month || (req.query.month as string | undefined);
    if (!month) {
      month = getTodayString(user.timezone).substring(0, 7);
    }

    const data = await generateMonthlyReportForUser(targetUserId, month);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/reports/weekly/:weekId
router.get("/weekly/:weekId", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const weekId = String(req.params.weekId);

    const week = await db.week.findUnique({
      where: { id: weekId },
      include: { goals: true },
    });

    if (!week) {
      res.status(404).json({ error: "Week not found" });
      return;
    }

    if (week.userId !== user.id && user.role !== "admin" && user.role !== "mentor") {
      res.status(403).json({ error: "Forbidden: Access denied" });
      return;
    }

    if (user.role === "mentor" && !(await verifyMentorStudentAccess(user, week.userId))) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const report = await db.weeklyReport.findFirst({
      where: { weekId },
      orderBy: { generatedAt: "desc" },
      include: {
        goalScores: {
          include: {
            dailyGoal: true,
            disputes: true,
          },
        },
      },
    });

    if (!report) {
      res.json({ report: null, message: "No report generated yet for this week." });
      return;
    }

    let parsedData = null;
    try {
      parsedData = JSON.parse(report.reportJson);
    } catch {
      parsedData = null;
    }

    res.json({
      report: {
        ...report,
        parsedData,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/reports/weekly/:weekId/analyse
router.post("/weekly/:weekId/analyse", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const weekId = String(req.params.weekId);

    const week = await db.week.findUnique({
      where: { id: weekId },
      select: { id: true, userId: true },
    });

    if (!week) {
      res.status(404).json({ error: "Week not found" });
      return;
    }

    if (week.userId !== user.id && user.role !== "admin" && user.role !== "mentor") {
      res.status(403).json({ error: "Forbidden: Cannot analyze another student's week" });
      return;
    }

    if (user.role === "mentor" && !(await verifyMentorStudentAccess(user, week.userId))) {
      res.status(403).json({ error: "Forbidden: You do not have school access for this student." });
      return;
    }

    const { report, reportJson } = await runWeeklyAnalysisForWeek({
      weekId,
      actorId: user.id,
    });

    res.json({
      success: true,
      report,
      data: reportJson,
    });
  } catch (error: any) {
    console.error("Weekly analysis error:", error);
    res.status(500).json({ error: error.message || "Failed to analyze week" });
  }
});

// POST /api/reports/weekly/:weekId/feedback
router.post("/weekly/:weekId/feedback", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { rating } = req.body;
    if (rating !== "fair" && rating !== "unfair") {
      res.status(400).json({ error: "Rating must be 'fair' or 'unfair'" });
      return;
    }

    const report = await db.weeklyReport.findFirst({
      where: { weekId: String(req.params.weekId), userId: user.id },
      orderBy: { generatedAt: "desc" },
    });

    if (!report) {
      res.status(404).json({ error: "Weekly report not found" });
      return;
    }

    const updated = await db.weeklyReport.update({
      where: { id: report.id },
      data: { fairnessRating: rating },
    });

    res.json({
      success: true,
      fairnessRating: updated.fairnessRating,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
