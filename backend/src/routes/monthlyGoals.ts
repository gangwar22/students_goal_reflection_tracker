import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { getTodayString } from "../lib/date-utils";
import { notifyUsersWithSync } from "../lib/notifications";
import { getStaffAllowedSchools, inferStudentSchool, normalizeSchool, normalizeSchoolList } from "../lib/schools";

const router = Router();
router.use(requireAuth);

function canManageSobMonthlyGoals(user: NonNullable<Express.Request["user"]>): boolean {
  if (user.role === "mentor") {
    const allowed = normalizeSchoolList(user.allowedSchools);
    return allowed.includes("SOB");
  }
  return false;
}

async function getSobStudents() {
  const allStudents = await db.user.findMany({
    where: { role: "student", isActive: true },
    include: { batch: { select: { name: true, school: true, track: true } } },
    orderBy: { name: "asc" },
  });

  return allStudents
    .filter(
      (s) =>
        inferStudentSchool(s) === "SOB" || normalizeSchoolList(s.allowedSchools).includes("SOB")
    )
    .map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
    }));
}

async function attachAssignedStudents<T extends { assignedStudentIds?: string[] }>(goals: T[]) {
  const idSet = new Set<string>();
  for (const g of goals) {
    for (const id of g.assignedStudentIds || []) {
      idSet.add(id);
    }
  }

  if (idSet.size === 0) {
    return goals.map((g) => ({ ...g, assignedStudents: [] as { id: string; name: string; email: string }[] }));
  }

  const users = await db.user.findMany({
    where: { id: { in: Array.from(idSet) } },
    select: { id: true, name: true, email: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  return goals.map((g) => ({
    ...g,
    assignedStudents: (g.assignedStudentIds || [])
      .map((id) => userMap.get(id))
      .filter((u): u is { id: string; name: string; email: string } => Boolean(u)),
  }));
}

// GET /api/monthly-goals/students — Lists active SOB students so SOB Mentor can assign names
router.get("/students", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (!canManageSobMonthlyGoals(user)) {
      res.status(403).json({
        error: "Forbidden: Only Mentors with SOB access can list SOB students for monthly goals.",
      });
      return;
    }

    const students = await getSobStudents();
    res.json({ students });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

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
      // Student sees ONLY monthly goals for their school where their ID is explicitly assigned
      const allowed = normalizeSchoolList(user.allowedSchools);
      const active =
        normalizeSchool(user.selectedSchool) ||
        inferStudentSchool({
          selectedSchool: user.selectedSchool,
          allowedSchools: user.allowedSchools,
          batch: user.batchName ? { name: user.batchName, school: user.batchSchool } : null,
        });

      if (!active || (allowed.length > 0 && !allowed.includes(active))) {
        res.json({ monthlyGoals: [], canManage: false });
        return;
      }
      where.school = active;
      where.assignedStudentIds = { has: user.id };
    }

    const rawGoals = await db.schoolMonthlyGoal.findMany({
      where,
      orderBy: [{ month: "desc" }, { createdAt: "desc" }],
    });

    const monthlyGoals =
      user.role === "mentor" || user.role === "admin"
        ? await attachAssignedStudents(rawGoals)
        : rawGoals;

    res.json({
      monthlyGoals,
      canManage: canManageSobMonthlyGoals(user),
      month: targetMonth || "all",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/monthly-goals — Only Mentors with SOB access can add SOB monthly goals
router.post("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (!canManageSobMonthlyGoals(user)) {
      res.status(403).json({
        error: "Forbidden: Only Mentors with SOB access can add SOB Monthly Goals.",
      });
      return;
    }

    const { title, description, month, category, priority, assignedStudentIds } = req.body;
    if (!title || String(title).trim().length < 3) {
      res.status(400).json({ error: "Monthly goal title must be at least 3 characters." });
      return;
    }

    const targetSchool = "SOB";
    const targetMonth =
      typeof month === "string" && /^\d{4}-\d{2}$/.test(month.trim())
        ? month.trim()
        : getTodayString(user.timezone).substring(0, 7);

    const sobStudents = await getSobStudents();
    const validSobIds = new Set(sobStudents.map((s) => s.id));
    const filteredIds = Array.isArray(assignedStudentIds)
      ? Array.from(new Set(assignedStudentIds.map(String).filter((id) => validSobIds.has(id))))
      : [];

    const created = await db.schoolMonthlyGoal.create({
      data: {
        school: targetSchool,
        month: targetMonth,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        category: category ? String(category).trim() : "Career",
        priority: ["Normal", "High", "Critical"].includes(priority) ? priority : "High",
        assignedStudentIds: filteredIds,
        createdById: user.id,
        createdBy: user.name,
        creatorRole: user.role,
      },
    });

    if (filteredIds.length > 0) {
      await notifyUsersWithSync({
        userIds: filteredIds,
        title: `New ${targetSchool} Monthly Goal (${targetMonth})`,
        type: "info",
        content: `${user.name} assigned a monthly goal to you: "${created.title}"`,
        link: "/app/monthly",
        event: "monthly_goal_assigned",
        school: targetSchool,
        pendingTask: `Complete Monthly Goal: ${created.title}`,
        dueDate: `Month ${targetMonth}`,
      });
    }

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "create_school_monthly_goal",
        entity: "school_monthly_goal",
        entityId: created.id,
        metaJson: JSON.stringify({
          school: targetSchool,
          month: targetMonth,
          title: created.title,
          assignedCount: filteredIds.length,
        }),
      },
    });

    const [enriched] = await attachAssignedStudents([created]);
    res.json({ monthlyGoal: enriched, notifiedStudents: filteredIds.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/monthly-goals/:id/students — Add/update students assigned to an SOB monthly goal
router.patch("/:id/students", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    if (!canManageSobMonthlyGoals(user)) {
      res.status(403).json({
        error: "Forbidden: Only Mentors with SOB access can assign students to SOB Monthly Goals.",
      });
      return;
    }

    const id = String(req.params.id);
    const existing = await db.schoolMonthlyGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Monthly goal not found" });
      return;
    }
    if (existing.school !== "SOB") {
      res.status(403).json({ error: "Forbidden: Mentors can only manage SOB monthly goals." });
      return;
    }

    const rawIds: unknown[] = Array.isArray(req.body?.studentIds) ? req.body.studentIds : [];
    const sobStudents = await getSobStudents();
    const validSobIds = new Set(sobStudents.map((s) => s.id));
    const nextIds: string[] = Array.from(
      new Set<string>(rawIds.map(String).filter((sid) => validSobIds.has(sid)))
    );

    const prevSet = new Set(existing.assignedStudentIds || []);
    const newlyAddedIds = nextIds.filter((sid) => !prevSet.has(sid));

    const updated = await db.schoolMonthlyGoal.update({
      where: { id },
      data: { assignedStudentIds: nextIds },
    });

    if (newlyAddedIds.length > 0) {
      await notifyUsersWithSync({
        userIds: newlyAddedIds,
        title: `New SOB Monthly Goal (${existing.month})`,
        type: "info",
        content: `${user.name} assigned you the monthly goal: "${existing.title}"`,
        link: "/app/monthly",
        event: "monthly_goal_assigned",
        school: "SOB",
        pendingTask: `Complete Monthly Goal: ${existing.title}`,
        dueDate: `Month ${existing.month}`,
      });
    }

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "assign_sob_monthly_goal_students",
        entity: "school_monthly_goal",
        entityId: id,
        metaJson: JSON.stringify({
          totalAssigned: nextIds.length,
          newlyAdded: newlyAddedIds.length,
        }),
      },
    });

    const [enriched] = await attachAssignedStudents([updated]);
    res.json({
      monthlyGoal: enriched,
      notifiedStudents: newlyAddedIds.length,
      message: `Updated assigned students (${nextIds.length} student${nextIds.length === 1 ? "" : "s"}).`,
    });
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
        error: "Forbidden: Only Mentors with SOB access can delete SOB Monthly Goals.",
      });
      return;
    }

    const id = String(req.params.id);
    const existing = await db.schoolMonthlyGoal.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Monthly goal not found" });
      return;
    }

    if (existing.school !== "SOB") {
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
