import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { getWeekBoundaries } from "../lib/date-utils";

const router = Router();
router.use(requireAuth);

// GET /api/weekly-goals
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const weekId = req.query.weekId as string | undefined;

    const where: any = { userId: user.id };
    if (weekId) where.weekId = weekId;

    const goals = await db.weeklyGoal.findMany({
      where,
      orderBy: { createdAt: "asc" },
      include: {
        dailyGoals: {
          include: {
            reflection: true,
          },
        },
      },
    });

    res.json({ goals });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/weekly-goals
router.post("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { title, description, category, weight, weekId, reason } = req.body;

    if (!title || !String(title).trim()) {
      res.status(400).json({ error: "Title is required" });
      return;
    }

    const settings = await db.systemSetting.findFirst();
    const lockTime = settings?.lockTime || "Monday 23:59";
    const maxGoals = settings?.maxWeeklyGoals || 10;
    const { weekStart, weekEnd, isLocked } = getWeekBoundaries(undefined, user.timezone, lockTime);

    let targetWeekId = weekId;
    if (!targetWeekId) {
      let currentWeek = await db.week.findUnique({
        where: {
          userId_weekStart: {
            userId: user.id,
            weekStart,
          },
        },
      });
      if (!currentWeek) {
        currentWeek = await db.week.create({
          data: {
            userId: user.id,
            weekStart,
            weekEnd,
            status: isLocked ? "locked" : "open",
          },
        });
      }
      targetWeekId = currentWeek.id;
    }

    const currentGoalsCount = await db.weeklyGoal.count({
      where: { weekId: targetWeekId },
    });

    if (currentGoalsCount >= maxGoals) {
      res.status(400).json({ error: `Maximum of ${maxGoals} weekly goals reached for this week` });
      return;
    }

    if (isLocked && (!reason || !String(reason).trim())) {
      res.status(400).json({
        error: "The week is locked (after Monday 11:59 PM). A reason is required to add or modify goals.",
      });
      return;
    }

    const numericWeight = Math.max(1, Math.min(3, Number(weight) || 1));

    const goal = await db.weeklyGoal.create({
      data: {
        weekId: targetWeekId,
        userId: user.id,
        title: String(title).trim(),
        description: description?.trim() || null,
        category: category || "Technical",
        weight: numericWeight,
        order: currentGoalsCount,
        editedAfterLock: isLocked,
        editReason: isLocked ? String(reason).trim() : null,
      },
    });

    if (isLocked) {
      await db.auditLog.create({
        data: {
          actorId: user.id,
          action: "create_weekly_goal_after_lock",
          entity: "weekly_goal",
          entityId: goal.id,
          metaJson: JSON.stringify({ reason: String(reason).trim(), title: goal.title }),
        },
      });
    }

    res.json({ goal });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/weekly-goals/carry-forward
router.get("/carry-forward", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { weekStart } = getWeekBoundaries(undefined, user.timezone || "Asia/Kolkata");

    const currentWeek = await db.week.findUnique({
      where: { userId_weekStart: { userId: user.id, weekStart } },
      include: { goals: true },
    });
    const currentTitles = new Set((currentWeek?.goals || []).map((g) => g.title.toLowerCase().trim()));

    const pastWeeks = await db.week.findMany({
      where: {
        userId: user.id,
        weekStart: { lt: weekStart },
      },
      orderBy: { weekStart: "desc" },
      take: 8,
      include: {
        goals: true,
        reports: { orderBy: { generatedAt: "desc" }, take: 1 },
      },
    });

    const candidates: any[] = [];

    for (const pw of pastWeeks) {
      const report = pw.reports[0];
      let parsed: any = null;
      if (report?.reportJson) {
        try {
          parsed = JSON.parse(report.reportJson);
        } catch {}
      }

      for (const g of pw.goals) {
        if (currentTitles.has(g.title.toLowerCase().trim())) continue;
        const repGoal = parsed?.goals?.find((rg: any) => rg.goal_id === g.id);
        const status = repGoal?.status || "unanalysed";
        const score = typeof repGoal?.score === "number" ? repGoal.score : null;

        if (status !== "achieved") {
          candidates.push({
            goalId: g.id,
            title: g.title,
            description: g.description,
            category: g.category,
            weight: g.weight,
            weekStart: pw.weekStart,
            score,
            status,
            reason: repGoal?.reason || "Incomplete in previous week",
          });
        }
      }
    }

    res.json({ candidates });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/weekly-goals/carry-forward
router.post("/carry-forward", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { goalId, targetWeekId, reason } = req.body;
    if (!goalId) {
      res.status(400).json({ error: "goalId is required" });
      return;
    }

    const sourceGoal = await db.weeklyGoal.findUnique({ where: { id: goalId } });
    if (!sourceGoal || sourceGoal.userId !== user.id) {
      res.status(404).json({ error: "Source goal not found" });
      return;
    }

    const settings = await db.systemSetting.findFirst();
    const lockTime = settings?.lockTime || "Monday 23:59";
    const maxGoals = settings?.maxWeeklyGoals || 10;

    const { weekStart, weekEnd, isLocked } = getWeekBoundaries(
      undefined,
      user.timezone || "Asia/Kolkata",
      lockTime
    );

    let weekId = targetWeekId;
    if (!weekId) {
      const currentWeek = await db.week.upsert({
        where: {
          userId_weekStart: {
            userId: user.id,
            weekStart,
          },
        },
        update: {},
        create: {
          userId: user.id,
          weekStart,
          weekEnd,
          status: isLocked ? "locked" : "open",
        },
      });
      weekId = currentWeek.id;
    }

    const currentGoalsCount = await db.weeklyGoal.count({ where: { weekId } });
    if (currentGoalsCount >= maxGoals) {
      res.status(400).json({ error: `Maximum of ${maxGoals} weekly goals reached for this week` });
      return;
    }

    const newGoal = await db.weeklyGoal.create({
      data: {
        weekId,
        userId: user.id,
        title: sourceGoal.title,
        description: sourceGoal.description
          ? `${sourceGoal.description} (Carried forward)`
          : "Carried forward from previous week",
        category: sourceGoal.category,
        weight: sourceGoal.weight,
        order: currentGoalsCount,
        isCarriedForward: true,
        editedAfterLock: isLocked,
        editReason: isLocked
          ? reason?.trim() || "Carried forward missed goal from previous week"
          : null,
      },
    });

    if (isLocked) {
      await db.auditLog.create({
        data: {
          actorId: user.id,
          action: "carry_forward_weekly_goal_after_lock",
          entity: "weekly_goal",
          entityId: newGoal.id,
          metaJson: JSON.stringify({
            sourceGoalId: sourceGoal.id,
            title: newGoal.title,
            reason: newGoal.editReason,
          }),
        },
      });
    }

    res.json({
      success: true,
      message: "Goal carried forward successfully into current week",
      goal: newGoal,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/weekly-goals/reorder
router.patch("/reorder", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { goalIds } = req.body;
    if (!Array.isArray(goalIds) || goalIds.length === 0) {
      res.status(400).json({ error: "goalIds array is required" });
      return;
    }

    for (let i = 0; i < goalIds.length; i++) {
      await db.weeklyGoal.updateMany({
        where: { id: goalIds[i], userId: user.id },
        data: { order: i },
      });
    }

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/weekly-goals/:id
router.patch("/:id", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const goalId = String(req.params.id);
    const existing = await db.weeklyGoal.findUnique({
      where: { id: goalId },
      include: { week: true },
    });

    if (!existing || existing.userId !== user.id) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }

    const settings = await db.systemSetting.findFirst();
    const { isLocked } = getWeekBoundaries(
      existing.week.weekStart,
      user.timezone,
      settings?.lockTime || "Monday 23:59"
    );
    const { title, description, category, weight, reason } = req.body;

    if (isLocked && (!reason || !String(reason).trim())) {
      res.status(400).json({
        error: "Goal is locked. A reason is required to make edits after Monday 11:59 PM.",
      });
      return;
    }

    const updated = await db.weeklyGoal.update({
      where: { id: goalId },
      data: {
        title: title !== undefined ? String(title).trim() : existing.title,
        description: description !== undefined ? description?.trim() : existing.description,
        category: category || existing.category,
        weight: weight !== undefined ? Math.max(1, Math.min(3, Number(weight))) : existing.weight,
        editedAfterLock: isLocked ? true : existing.editedAfterLock,
        editReason: isLocked ? String(reason).trim() : existing.editReason,
      },
    });

    if (isLocked) {
      await db.auditLog.create({
        data: {
          actorId: user.id,
          action: "edit_weekly_goal_after_lock",
          entity: "weekly_goal",
          entityId: goalId,
          metaJson: JSON.stringify({
            reason: String(reason).trim(),
            previous: { title: existing.title, weight: existing.weight },
            updated: { title: updated.title, weight: updated.weight },
          }),
        },
      });
    }

    res.json({ goal: updated });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/weekly-goals/:id
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const goalId = String(req.params.id);
    const existing = await db.weeklyGoal.findUnique({
      where: { id: goalId },
      include: { week: true },
    });

    if (!existing || existing.userId !== user.id) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }

    const settings = await db.systemSetting.findFirst();
    const { isLocked } = getWeekBoundaries(
      existing.week.weekStart,
      user.timezone,
      settings?.lockTime || "Monday 23:59"
    );

    await db.weeklyGoal.delete({ where: { id: goalId } });

    if (isLocked) {
      await db.auditLog.create({
        data: {
          actorId: user.id,
          action: "delete_weekly_goal_after_lock",
          entity: "weekly_goal",
          entityId: goalId,
          metaJson: JSON.stringify({ deletedTitle: existing.title }),
        },
      });
    }

    res.json({ success: true, message: "Goal deleted" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
