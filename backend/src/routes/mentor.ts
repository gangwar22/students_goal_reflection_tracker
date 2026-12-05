import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth, requireStaff } from "../lib/auth";
import { canStaffAccessStudent } from "../lib/schools";

const router = Router();

// GET /api/mentor/comments
router.get("/comments", requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const studentIdParam = req.query.studentId as string | undefined;
    const weekIdParam = req.query.weekId as string | undefined;

    const targetStudentId =
      user.role === "admin" || user.role === "mentor" ? studentIdParam || user.id : user.id;

    const where: any = { studentId: targetStudentId };
    if (weekIdParam) where.weekId = weekIdParam;

    const comments = await db.mentorComment.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    res.json({ comments });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/mentor/comments
router.post("/comments", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { studentId, weekId, content } = req.body;
    if (!studentId || !content || !String(content).trim()) {
      res.status(400).json({ error: "studentId and comment content are required" });
      return;
    }

    const student = await db.user.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        name: true,
        mentorId: true,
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
      res.status(403).json({ error: "Forbidden: You can only comment on students in your assigned school(s)." });
      return;
    }

    const comment = await db.mentorComment.create({
      data: {
        studentId,
        authorId: user.id,
        authorName: user.name,
        authorRole: user.role,
        weekId: weekId || null,
        content: String(content).trim().slice(0, 2000),
      },
    });

    await db.notification.create({
      data: {
        userId: studentId,
        title: `New Feedback from ${user.name}`,
        type: "info",
        content: String(content).trim().slice(0, 140),
        link: weekId ? `/app/reports?weekId=${weekId}` : "/app",
        channel: "in-app",
      },
    });

    res.json({ comment });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
