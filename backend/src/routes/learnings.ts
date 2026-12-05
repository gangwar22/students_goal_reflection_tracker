import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";

const router = Router();
router.use(requireAuth);

// GET /api/learnings
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const level = req.query.level as string | undefined;
    const search = req.query.search as string | undefined;
    const studentId = req.query.studentId as string | undefined;

    const targetUserId =
      (user.role === "admin" || user.role === "mentor") && studentId ? studentId : user.id;

    const where: any = { userId: targetUserId };
    if (level && ["daily", "weekly", "monthly"].includes(level)) {
      where.source = level;
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { text: { contains: q, mode: "insensitive" } },
        { theme: { contains: q, mode: "insensitive" } },
        { tags: { contains: q, mode: "insensitive" } },
      ];
    }

    const learnings = await db.learning.findMany({
      where,
      orderBy: { date: "desc" },
    });

    res.json({ learnings });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/learnings
router.post("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { text, theme, tags, date, source } = req.body;

    if (!text || !String(text).trim()) {
      res.status(400).json({ error: "Learning text is required" });
      return;
    }

    const learning = await db.learning.create({
      data: {
        userId: user.id,
        source: source || "daily",
        theme: theme || "General Insight",
        text: String(text).trim(),
        tags: tags || "self-learning",
        date: date || new Date().toISOString().substring(0, 10),
      },
    });

    res.json({ learning });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
