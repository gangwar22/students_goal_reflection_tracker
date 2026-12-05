import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { getTodayString, isWithinBackfillWindow } from "../lib/date-utils";
import { extractTagsFromLearning, generateDeepDailyFeedback } from "../lib/ai-engine";

const router = Router();
router.use(requireAuth);

// GET /api/daily-goals
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const date = (req.query.date as string) || getTodayString(user.timezone);

    const dailyGoals = await db.dailyGoal.findMany({
      where: {
        userId: user.id,
        goalDate: date,
      },
      include: {
        weeklyGoal: {
          select: {
            id: true,
            title: true,
            category: true,
            weight: true,
          },
        },
        reflection: true,
        goalScores: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { createdAt: "asc" },
    });

    res.json({ date, dailyGoals });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/daily-goals
router.post("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { title, weeklyGoalId, isExtra, goalDate } = req.body;

    if (!title || !String(title).trim()) {
      res.status(400).json({ error: "Title is required" });
      return;
    }

    const isExplicitExtra = Boolean(isExtra);

    if (!isExplicitExtra && !weeklyGoalId) {
      res.status(400).json({
        error: "A daily goal cannot be saved without a linked weekly goal or an explicit 'extra' flag.",
      });
      return;
    }

    if (weeklyGoalId) {
      const weeklyGoal = await db.weeklyGoal.findUnique({ where: { id: weeklyGoalId } });
      if (!weeklyGoal || weeklyGoal.userId !== user.id) {
        res.status(400).json({
          error: "Linked weekly goal does not exist or does not belong to you.",
        });
        return;
      }
    }

    const targetDate = goalDate || getTodayString(user.timezone);

    const newDailyGoal = await db.dailyGoal.create({
      data: {
        userId: user.id,
        weeklyGoalId: isExplicitExtra ? null : weeklyGoalId,
        isExtra: isExplicitExtra,
        title: String(title).trim(),
        goalDate: targetDate,
      },
      include: {
        weeklyGoal: true,
        reflection: true,
        goalScores: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    res.json({ dailyGoal: newDailyGoal });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/daily-goals/:id
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const id = String(req.params.id);
    const goal = await db.dailyGoal.findUnique({ where: { id } });

    if (!goal || goal.userId !== user.id) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }

    await db.dailyGoal.delete({ where: { id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/daily-goals/:id/reflection
router.put("/:id/reflection", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const dailyGoalId = String(req.params.id);
    const dailyGoal = await db.dailyGoal.findUnique({
      where: { id: dailyGoalId },
      include: { reflection: true, weeklyGoal: true },
    });

    if (!dailyGoal || dailyGoal.userId !== user.id) {
      res.status(404).json({ error: "Daily goal not found" });
      return;
    }

    const backfillCheck = isWithinBackfillWindow(dailyGoal.goalDate, user.timezone);
    if (!backfillCheck.allowed) {
      res.status(400).json({
        error: `Backfill window expired. Reflections can only be logged for today or within the past 48 hours (this goal is from ${dailyGoal.goalDate}, ${backfillCheck.hoursAgo} hours ago).`,
      });
      return;
    }

    const { didText, blockedText, learnedText, selfRating } = req.body;

    const cleanDid = (didText || "").trim().slice(0, 2000);
    const cleanBlocked = (blockedText || "").trim().slice(0, 2000);
    const cleanLearned = (learnedText || "").trim().slice(0, 2000);
    const rating = selfRating ? Math.max(1, Math.min(5, Number(selfRating))) : null;

    const totalLength = cleanDid.length + cleanBlocked.length + cleanLearned.length;
    let warning: string | null = null;

    if (totalLength < 20) {
      warning =
        "Warning: Reflection is shorter than 20 characters. The AI may flag this as low confidence or insufficient evidence.";
    }

    const settings = await db.systemSetting.findFirst();
    const deepFeedback = await generateDeepDailyFeedback({
      dailyTitle: dailyGoal.title,
      weeklyGoalTitle: dailyGoal.weeklyGoal?.title,
      category: dailyGoal.weeklyGoal?.category,
      didText: cleanDid,
      blockedText: cleanBlocked,
      learnedText: cleanLearned,
      selfRating: rating,
      aiProvider: settings?.aiProvider || "auto",
    });

    const reflection = await db.reflection.upsert({
      where: { dailyGoalId },
      update: {
        didText: cleanDid,
        blockedText: cleanBlocked,
        learnedText: cleanLearned,
        selfRating: rating,
        aiScore: deepFeedback.score,
        aiFeedback: deepFeedback.feedback,
        aiStrengths: deepFeedback.strengths,
        aiImprovements: deepFeedback.improvements,
        aiNextStep: deepFeedback.nextStep,
        submittedAt: new Date(),
      },
      create: {
        dailyGoalId,
        didText: cleanDid,
        blockedText: cleanBlocked,
        learnedText: cleanLearned,
        selfRating: rating,
        aiScore: deepFeedback.score,
        aiFeedback: deepFeedback.feedback,
        aiStrengths: deepFeedback.strengths,
        aiImprovements: deepFeedback.improvements,
        aiNextStep: deepFeedback.nextStep,
        submittedAt: new Date(),
      },
    });

    await db.learning.deleteMany({
      where: {
        userId: user.id,
        source: "daily",
        sourceId: dailyGoalId,
      },
    });

    if (cleanLearned.length >= 10) {
      await db.learning.create({
        data: {
          userId: user.id,
          source: "daily",
          sourceId: dailyGoalId,
          theme: dailyGoal.weeklyGoal?.category || "Daily Reflection",
          text: cleanLearned,
          tags: extractTagsFromLearning(cleanLearned),
          date: dailyGoal.goalDate,
        },
      });
    }

    res.json({
      reflection,
      deepFeedback,
      warning,
      message: "Reflection saved with deep AI coaching feedback!",
    });
  } catch (error: any) {
    console.error("Error saving reflection:", error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
