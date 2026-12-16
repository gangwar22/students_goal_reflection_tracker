import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth, requireStaff } from "../lib/auth";
import { notifyUserWithSync, notifyUsersWithSync } from "../lib/notifications";
import { canStaffAccessStudent, normalizeSchool, SCHOOL_META } from "../lib/schools";

const router = Router();

// GET /api/mentor/comments
router.get("/comments", requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const studentIdParam = req.query.studentId as string | undefined;
    const weekIdParam = req.query.weekId as string | undefined;

    const targetStudentId =
      user.role === "admin" || user.role === "mentor" ? studentIdParam || user.id : user.id;

    if (user.role === "mentor" && studentIdParam) {
      const targetStudent = await db.user.findUnique({
        where: { id: targetStudentId },
        select: {
          selectedSchool: true,
          allowedSchools: true,
          batch: { select: { school: true, name: true, track: true } },
        },
      });
      if (!targetStudent || !canStaffAccessStudent(user, targetStudent)) {
        res.status(403).json({
          error: "Forbidden: You do not have Admin school access for this student.",
        });
        return;
      }
    }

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

    await notifyUserWithSync({
      userId: studentId,
      title: `New Feedback from ${user.name}`,
      type: "info",
      content: String(content).trim().slice(0, 140),
      link: weekId ? `/app/reports?weekId=${weekId}` : "/app",
      event: "mentor_comment",
    });

    res.json({ comment });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/mentor/request-access — Student requests Mentor role + school access (SOP, SOF, SOB) from Admin
router.post("/request-access", requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (user.role === "admin") {
      res.status(400).json({ error: "Admins already have full access." });
      return;
    }

    const targetSchool =
      normalizeSchool(req.body?.school) || normalizeSchool(user.selectedSchool);
    if (!targetSchool) {
      res.status(400).json({ error: "Please select SOP, SOF, or SOB." });
      return;
    }

    await db.user.update({
      where: { id: user.id },
      data: {
        requestedRole: "mentor",
        requestedSchool: targetSchool,
      },
    });

    const admins = await db.user.findMany({
      where: { role: "admin", isActive: true },
      select: { id: true },
    });

    if (admins.length > 0) {
      await notifyUsersWithSync({
        userIds: admins.map((a) => a.id),
        title: `Mentor Access Request: ${targetSchool}`,
        type: "info",
        content: `${user.name} (${user.email}) logged in as a student and requested Mentor access for ${targetSchool} (${SCHOOL_META[targetSchool].name}).`,
        link: "/admin/users",
        event: "access_update",
        school: targetSchool,
      });
    }

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "student_request_mentor_access",
        entity: "user",
        entityId: user.id,
        metaJson: JSON.stringify({ requestedRole: "mentor", requestedSchool: targetSchool }),
      },
    });

    res.json({
      success: true,
      requestedRole: "mentor",
      requestedSchool: targetSchool,
      message: `Mentor access request for ${targetSchool} (${SCHOOL_META[targetSchool].name}) sent to Admin. You will get Mentor access once Admin approves.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/mentor/request-school — Mentor requests Admin access to SOP, SOF, or SOB
router.post("/request-school", requireStaff, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (user.role !== "mentor") {
      res.status(400).json({ error: "Only mentors need to request school access." });
      return;
    }

    const targetSchool = normalizeSchool(req.body?.school);
    if (!targetSchool) {
      res.status(400).json({ error: "Please select SOP, SOF, or SOB." });
      return;
    }

    await db.user.update({
      where: { id: user.id },
      data: { requestedSchool: targetSchool },
    });

    const admins = await db.user.findMany({
      where: { role: "admin", isActive: true },
      select: { id: true },
    });

    if (admins.length > 0) {
      await notifyUsersWithSync({
        userIds: admins.map((a) => a.id),
        title: `Mentor School Access Request: ${targetSchool}`,
        type: "info",
        content: `${user.name} (${user.email}) requested Mentor access to ${targetSchool} (${SCHOOL_META[targetSchool].name}).`,
        link: "/admin/users",
        event: "access_update",
        school: targetSchool,
      });
    }

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "mentor_request_school_access",
        entity: "user",
        entityId: user.id,
        metaJson: JSON.stringify({ requestedSchool: targetSchool }),
      },
    });

    res.json({
      success: true,
      requestedSchool: targetSchool,
      message: `Access request for ${targetSchool} (${SCHOOL_META[targetSchool].name}) sent to Admin.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
