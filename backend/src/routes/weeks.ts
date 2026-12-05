import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import {
  addDays,
  calculateReflectionStreak,
  getTodayString,
  getWeekBoundaries,
} from "../lib/date-utils";

const router = Router();
router.use(requireAuth);

// GET /api/weeks
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const tz = user.timezone || "Asia/Kolkata";

    const weeks = await db.week.findMany({
      where: { userId: user.id },
      orderBy: { weekStart: "desc" },
      include: {
        goals: {
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            title: true,
            category: true,
            weight: true,
          },
        },
        reports: {
          orderBy: { generatedAt: "desc" },
          take: 1,
          select: {
            id: true,
            overallPercent: true,
            status: true,
            generatedAt: true,
            fairnessRating: true,
            reportJson: true,
          },
        },
      },
    });

    const todayStr = getTodayString(tz);
    const start45 = addDays(todayStr, -45);
    const recentDailies = await db.dailyGoal.findMany({
      where: {
        userId: user.id,
        goalDate: { gte: start45 },
      },
      include: {
        reflection: { select: { id: true } },
      },
      orderBy: { goalDate: "desc" },
    });

    const streakDays = calculateReflectionStreak(recentDailies, tz);

    const dayStatsMap = new Map<string, { total: number; reflected: number }>();
    for (const d of recentDailies) {
      const entry = dayStatsMap.get(d.goalDate) || { total: 0, reflected: 0 };
      entry.total += 1;
      if (d.reflection) entry.reflected += 1;
      dayStatsMap.set(d.goalDate, entry);
    }

    const consistencyCalendar: {
      date: string;
      totalGoals: number;
      reflectedCount: number;
      status: "reflected" | "partial" | "missed" | "none";
    }[] = [];

    for (let i = 27; i >= 0; i--) {
      const dStr = addDays(todayStr, -i);
      const st = dayStatsMap.get(dStr);
      let status: "reflected" | "partial" | "missed" | "none" = "none";
      if (st && st.total > 0) {
        if (st.reflected === st.total) status = "reflected";
        else if (st.reflected > 0) status = "partial";
        else status = "missed";
      }
      consistencyCalendar.push({
        date: dStr,
        totalGoals: st?.total || 0,
        reflectedCount: st?.reflected || 0,
        status,
      });
    }

    const mentorComments = await db.mentorComment.findMany({
      where: { studentId: user.id },
      orderBy: { createdAt: "desc" },
      take: 15,
    });

    res.json({
      weeks: weeks.map((w) => ({
        id: w.id,
        weekStart: w.weekStart,
        weekEnd: w.weekEnd,
        status: w.status,
        goalCount: w.goals.length,
        goals: w.goals,
        latestReport: w.reports[0]
          ? {
              id: w.reports[0].id,
              overallPercent: w.reports[0].overallPercent,
              status: w.reports[0].status,
              generatedAt: w.reports[0].generatedAt,
              fairnessRating: w.reports[0].fairnessRating,
              parsedData: (() => {
                try {
                  return JSON.parse(w.reports[0].reportJson);
                } catch {
                  return null;
                }
              })(),
            }
          : null,
      })),
      streakDays,
      consistencyCalendar,
      mentorComments,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/weeks/current
router.get("/current", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const settings = await db.systemSetting.findFirst();
    const lockTime = settings?.lockTime || "Monday 23:59";
    const dateParam = (req.query.date as string) || undefined;

    const { weekStart, weekEnd, isLocked, hoursUntilLock } = getWeekBoundaries(
      dateParam,
      user.timezone || "Asia/Kolkata",
      lockTime
    );

    let week = await db.week.findUnique({
      where: {
        userId_weekStart: {
          userId: user.id,
          weekStart,
        },
      },
      include: {
        goals: {
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          include: {
            dailyGoals: {
              include: {
                reflection: true,
              },
            },
          },
        },
        reports: {
          orderBy: { generatedAt: "desc" },
          take: 1,
        },
      },
    });

    if (!week) {
      week = await db.week.create({
        data: {
          userId: user.id,
          weekStart,
          weekEnd,
          status: isLocked ? "locked" : "open",
        },
        include: {
          goals: {
            include: {
              dailyGoals: {
                include: {
                  reflection: true,
                },
              },
            },
          },
          reports: true,
        },
      });
    }

    res.json({
      week,
      isLocked,
      hoursUntilLock,
      lockTime,
      limits: {
        min: settings?.minWeeklyGoals || 3,
        max: settings?.maxWeeklyGoals || 10,
      },
    });
  } catch (error: any) {
    console.error("Error in GET /api/weeks/current:", error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
