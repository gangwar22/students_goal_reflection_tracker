import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { canStaffAccessStudent } from "../lib/schools";

const router = Router();
router.use(requireAuth);

// GET /api/leaderboard
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const settings = await db.systemSetting.findFirst();

    if (settings && !settings.leaderboardEnabled && user.role !== "admin" && user.role !== "mentor") {
      res.json({
        enabled: false,
        message: "Cohort leaderboard is currently hidden by administration.",
        leaderboard: [],
      });
      return;
    }

    const allStudents = await db.user.findMany({
      where: { role: "student", isActive: true },
      include: {
        batch: true,
        weeklyReports: {
          orderBy: { generatedAt: "desc" },
          take: 4,
        },
        dailyGoals: {
          orderBy: { goalDate: "desc" },
          take: 14,
          include: { reflection: true },
        },
      },
    });

    const students =
      user.role === "mentor"
        ? allStudents.filter((s) => canStaffAccessStudent(user, s))
        : allStudents;

    const leaderboard = students.map((s) => {
      const totalDaily = s.dailyGoals.length;
      const reflectedCount = s.dailyGoals.filter((d) => d.reflection !== null).length;
      const consistencyScore = totalDaily > 0 ? Math.round((reflectedCount / totalDaily) * 100) : 0;

      let avgScore = 0;
      if (s.weeklyReports.length > 0) {
        const sum = s.weeklyReports.reduce((acc, r) => acc + r.overallPercent, 0);
        avgScore = Math.round(sum / s.weeklyReports.length);
      }

      let streak = 0;
      for (const dg of s.dailyGoals) {
        if (dg.reflection) streak++;
        else break;
      }

      const rankScore = Math.round(consistencyScore * 0.5 + avgScore * 0.5);

      return {
        id: s.id,
        name: s.name,
        batchName: s.batch?.name || "General",
        consistencyScore,
        avgScore,
        streak,
        rankScore,
      };
    });

    leaderboard.sort((a, b) => b.rankScore - a.rankScore);

    res.json({
      enabled: settings?.leaderboardEnabled ?? true,
      leaderboard,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
