import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { notifyUsersWithSync } from "../lib/notifications";

const router = Router();
router.use(requireAuth);

// POST /api/goal-scores/:id/dispute
router.post("/:id/dispute", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const goalScoreId = String(req.params.id);
    const { comment } = req.body;

    if (!comment || !String(comment).trim()) {
      res.status(400).json({ error: "A comment explaining your dispute is required" });
      return;
    }

    const goalScore = await db.goalScore.findUnique({
      where: { id: goalScoreId },
      include: {
        report: true,
        dailyGoal: true,
      },
    });

    if (!goalScore || goalScore.report.userId !== user.id) {
      res.status(404).json({ error: "Goal score record not found" });
      return;
    }

    const dispute = await db.dispute.create({
      data: {
        goalScoreId,
        userId: user.id,
        comment: String(comment).trim(),
        status: "pending",
      },
    });

    const staff = await db.user.findMany({
      where: {
        role: { in: ["admin", "mentor"] },
        isActive: true,
      },
      select: { id: true, role: true },
    });

    const recipients = staff.filter(
      (s) => s.role === "admin" || !user.mentorId || user.mentorId === s.id
    );

    if (recipients.length > 0) {
      await notifyUsersWithSync({
        userIds: recipients.map((s) => s.id),
        title: "New AI Score Dispute Filed",
        type: "alert",
        content: `${user.name} disputed score (${goalScore.score}%) on "${goalScore.dailyGoal?.title || "Daily Goal"}": "${String(comment).trim().slice(0, 100)}"`,
        link: "/admin/disputes",
        event: "website_notification",
      });
    }

    res.json({
      success: true,
      message: "Dispute submitted. An academic administrator will review your evidence and comment.",
      dispute,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
