import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { getTodayString } from "../lib/date-utils";
import { getStaffAllowedSchools, inferStudentSchool, normalizeSchool, normalizeSchoolList } from "../lib/schools";

const router = Router();
router.use(requireAuth);

function canManageSobMonthlyGoals(user: NonNullable<Express.Request["user"]>): boolean {
  if (user.role === "admin") return true;
  if (user.role === "mentor") {
    const allowed = normalizeSchoolList(user.allowedSchools);
    return allowed.includes("SOB");
  }
  return false;
}

// GET /api/monthly-goals
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const monthParam = req.query.month as string | undefined;
    const targetMonth =
      monthParam === "all" ? null : monthParam || getTodayString(user.timezone).substring(0, 7);

    const where: any = {};
    if (targetMonth) where.month = targetMonth;

    if (user.role === "admin") {
      const schoolParam = normalizeSchool(req.query.school as string | undefined);
      if (schoolParam) where.school = schoolParam;
    } else if (user.role === "mentor") {
      const mentorSchools = getStaffAllowedSchools(user) || [];
      if (mentorSchools.length === 0) {
        res.json({ monthlyGoals: [], canManage: false });
        return;
      }
      where.school = { in: mentorSchools };
    } else {
      // Student sees monthly goals for their approved school(s) / active school
      const allowed = normalizeSchoolList(user.allowedSchools);
      const active = normalizeSchool(user.selectedSchool) || inferStudentSchool({
        selectedSchool: user.selectedSchool,
        allowedSchools: user.allowedSchools,
        batch: user.batchName ? { name: user.batchName, school: user.batchSchool } : null,
      });

      if (!active || !allowed.includes(active)) {
        res.json({ monthlyGoals: [], canManage: false });
        return;
      }
      where.school = active;
    }

    const monthlyGoals = await db.schoolMonthlyGoal.findMany({
      where,
      orderBy: [{ month: "desc" }, { createdAt: "desc" }],
    });

    res.json({
      monthlyGoals,
      canManage: canManageSobMonthlyGoals(user),
      month: targetMonth || "all",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/monthly-goals — Only SOB Mentor (with SOB access) or Admin can add SOB monthly goals
router.post("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (!canManageSobMonthlyGoals(user)) {
      res.status(403).json({
        error: "Forbidden: Only Mentors with SOB access or Admins can add SOB Monthly Goals.",
      });
      return;
    }

    const { title, description, month, category, priority, school } = req.body;
    if (!title || String(title).trim().length < 3) {
      res.status(400).json({ error: "Monthly goal title must be at least 3 characters." });
      return;
    }

    const targetSchool = user.role === "admin" ? normalizeSchool(school) || "SOB" : "SOB";
    const targetMonth =
      typeof month === "string" && /^\d{4}-\d{2}$/.test(month.trim())
        ? month.trim()
        : getTodayString(user.timezone).substring(0, 7);

    const created = await db.schoolMonthlyGoal.create({
      data: {
        school: targetSchool,
        month: targetMonth,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        category: category ? String(category).trim() : "Career",
        priority: ["Normal", "High", "Critical"].includes(priority) ? priority : "High",
        createdById: user.id,
        createdBy: user.name,
        creatorRole: user.role,
      },
    });

    // Notify all students in that school so everyone sees it immediately
    const allStudents = await db.user.findMany({
      where: { role: "student", isActive: true },
      include: { batch: { select: { name: true, school: true, track: true } } },
    });

    const targetStudents = allStudents.filter((s) => {
      const allowed = normalizeSchoolList(s.allowedSchools);
      return (
        allowed.includes(targetSchool) ||
        normalizeSchool(s.selectedSchool) === targetSchool ||
        inferStudentSchool(s) === targetSchool
      );
    });

    if (targetStudents.length > 0) {
      await db.notification.createMany({
        data: targetStudents.map((s) => ({
          userId: s.id,
          title: `New ${targetSchool} Monthly Goal (${targetMonth})`,
          type: "info",
          content: `${user.name} added a monthly goal for ${targetSchool}: "${created.title}"`,
          link: "/app/monthly",
          channel: "in-app",
          isRead: false,
        })),
      });
    }

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "create_school_monthly_goal",
        entity: "school_monthly_goal",
        entityId: created.id,
        metaJson: JSON.stringify({ school: targetSchool, month: targetMonth, title: created.title }),
      },
    });

    res.json({ monthlyGoal: created, notifiedStudents: targetStudents.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/monthly-goals/:id
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (!canManageSobMonthlyGoals(user)) {
      res.status(403).json({
        error: "Forbidden: Only Mentors with SOB access or Admins can delete SOB Monthly Goals.",
      });
      return;
    }

    const id = String(req.params.id);
    const existing = await db.schoolMonthlyGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Monthly goal not found" });
      return;
    }

    if (user.role === "mentor" && existing.school !== "SOB") {
      res.status(403).json({ error: "Forbidden: Mentors can only delete SOB monthly goals." });
      return;
    }

    await db.schoolMonthlyGoal.delete({ where: { id } });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
