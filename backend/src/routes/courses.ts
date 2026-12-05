import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth } from "../lib/auth";
import { sendEmailNotification } from "../lib/notifications";
import {
  inferBatchSchool,
  normalizeSchool,
  normalizeSchoolList,
  SCHOOL_META,
  SchoolCode,
  VALID_SCHOOLS,
} from "../lib/schools";

const router = Router();
router.use(requireAuth);

const DEFAULT_SCHOOL_COURSES: {
  school: SchoolCode;
  name: string;
  track: string;
  levelOrder: number;
  prerequisiteTrack: string | null;
  description: string;
}[] = [
  {
    school: "SOP",
    name: "Full Stack Web Cohort 2026-A",
    track: "Full Stack",
    levelOrder: 1,
    prerequisiteTrack: null,
    description: "Core Full Stack Engineering: React, TypeScript, Node.js, Express, MongoDB & System Design.",
  },
  {
    school: "SOP",
    name: "AI & ML Cohort 2026-B",
    track: "AI & ML",
    levelOrder: 2,
    prerequisiteTrack: "Full Stack",
    description: "Applied AI & Machine Learning: Python, LLMs, RAG Pipelines, Vector DBs & Production AI.",
  },
  {
    school: "SOF",
    name: "Financial Accounting & Taxation 2026",
    track: "Financial Accounting",
    levelOrder: 1,
    prerequisiteTrack: null,
    description: "Practical Accounting, Tally, GST Compliance, Balance Sheets & Tax Fundamentals.",
  },
  {
    school: "SOF",
    name: "Corporate Finance & Modeling 2026",
    track: "Corporate Finance",
    levelOrder: 2,
    prerequisiteTrack: "Financial Accounting",
    description: "Financial Statement Modeling, DCF Valuation, Excel Automation & Budgeting.",
  },
  {
    school: "SOB",
    name: "Business Management & Strategy 2026",
    track: "Business Management",
    levelOrder: 1,
    prerequisiteTrack: null,
    description: "Operations, Product Thinking, Communication, Agile Execution & Team Leadership.",
  },
  {
    school: "SOB",
    name: "Digital Marketing & Entrepreneurship 2026",
    track: "Digital Growth",
    levelOrder: 2,
    prerequisiteTrack: "Business Management",
    description: "Growth Analytics, Performance Marketing, Sales Funnels & Venture Building.",
  },
];

async function ensureAllSchoolBatches() {
  let batches = await db.batch.findMany({
    orderBy: [{ levelOrder: "asc" }, { startDate: "asc" }],
  });

  let createdAny = false;
  for (const def of DEFAULT_SCHOOL_COURSES) {
    const exists = batches.some(
      (b) => inferBatchSchool(b) === def.school && (b.track === def.track || b.name === def.name)
    );
    if (!exists) {
      await db.batch.create({
        data: {
          name: def.name,
          school: def.school,
          track: def.track,
          description: def.description,
          levelOrder: def.levelOrder,
          prerequisiteTrack: def.prerequisiteTrack,
          startDate: new Date("2026-10-01"),
          endDate: new Date("2027-02-28"),
        },
      });
      createdAny = true;
    }
  }

  if (createdAny) {
    batches = await db.batch.findMany({
      orderBy: [{ levelOrder: "asc" }, { startDate: "asc" }],
    });
  }
  return batches;
}

function inferTrackMeta(batch: {
  name: string;
  school?: string | null;
  track?: string | null;
  description?: string | null;
  levelOrder?: number | null;
  prerequisiteTrack?: string | null;
}) {
  const school = inferBatchSchool(batch);
  const matched = DEFAULT_SCHOOL_COURSES.find(
    (d) => d.school === school && (d.track === batch.track || d.name === batch.name)
  );
  const track = batch.track || matched?.track || "Core Track";
  const levelOrder = batch.levelOrder ?? matched?.levelOrder ?? 1;
  const prerequisiteTrack =
    batch.prerequisiteTrack !== undefined
      ? batch.prerequisiteTrack
      : matched?.prerequisiteTrack ?? null;
  const description = batch.description || matched?.description || "";

  return { school, track, levelOrder, prerequisiteTrack, description };
}

// GET /api/courses — Strictly scoped to the student's selected & Admin-approved School (SOP / SOF / SOB)
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const batches = await ensureAllSchoolBatches();

    const isStaff = user.role === "admin" || user.role === "mentor";
    const allowedSchools: SchoolCode[] = isStaff
      ? [...VALID_SCHOOLS]
      : normalizeSchoolList(user.allowedSchools);

    const selectedSchool =
      normalizeSchool(user.selectedSchool) ||
      (allowedSchools.length > 0 ? allowedSchools[0] : null);

    const hasSchoolAccess = isStaff
      ? true
      : Boolean(selectedSchool && allowedSchools.includes(selectedSchool));

    const visibleBatches = hasSchoolAccess && selectedSchool
      ? isStaff
        ? batches
        : batches.filter((b) => inferBatchSchool(b) === selectedSchool)
      : [];

    // Ensure student's active cohort batch matches their approved school & has an enrollment record
    let activeBatchId = user.batchId;
    if (!isStaff && hasSchoolAccess && selectedSchool) {
      const currentBatchObj = batches.find((b) => b.id === activeBatchId);
      if (!currentBatchObj || inferBatchSchool(currentBatchObj) !== selectedSchool) {
        const firstSchoolBatch = visibleBatches[0];
        if (firstSchoolBatch) {
          activeBatchId = firstSchoolBatch.id;
          await db.user.update({
            where: { id: user.id },
            data: { batchId: firstSchoolBatch.id },
          });
        }
      }
      if (activeBatchId) {
        const existingCurrent = await db.courseEnrollment.findUnique({
          where: { userId_batchId: { userId: user.id, batchId: activeBatchId } },
        });
        if (!existingCurrent) {
          await db.courseEnrollment.create({
            data: {
              userId: user.id,
              batchId: activeBatchId,
              status: "active",
            },
          });
        }
      }
    }

    const enrollments = await db.courseEnrollment.findMany({
      where: { userId: user.id },
    });
    const enrollmentMap = new Map(enrollments.map((e) => [e.batchId, e]));

    const completedTracks = new Set<string>();
    for (const b of visibleBatches) {
      const enr = enrollmentMap.get(b.id);
      if (enr?.status === "completed") {
        completedTracks.add(inferTrackMeta(b).track.toLowerCase());
      }
    }

    const [reportsCount, doneReports, reflectionCount] = await Promise.all([
      db.weeklyReport.count({ where: { userId: user.id, status: "done" } }),
      db.weeklyReport.findMany({
        where: { userId: user.id, status: "done" },
        select: { overallPercent: true },
        take: 8,
      }),
      db.reflection.count({ where: { dailyGoal: { userId: user.id } } }),
    ]);

    const averageScore =
      doneReports.length > 0
        ? Math.round(doneReports.reduce((a, r) => a + r.overallPercent, 0) / doneReports.length)
        : 0;

    const courses = visibleBatches.map((b) => {
      const meta = inferTrackMeta(b);
      const enr = enrollmentMap.get(b.id) || null;
      const prereqMet =
        !meta.prerequisiteTrack ||
        completedTracks.has(meta.prerequisiteTrack.toLowerCase());

      return {
        id: b.id,
        name: b.name,
        school: meta.school,
        schoolName: SCHOOL_META[meta.school].name,
        track: meta.track,
        description: meta.description,
        levelOrder: meta.levelOrder,
        prerequisiteTrack: meta.prerequisiteTrack,
        startDate: b.startDate,
        endDate: b.endDate,
        isCurrentActiveCohort: activeBatchId === b.id,
        enrollmentStatus: enr ? enr.status : "not_enrolled",
        enrolledAt: enr?.enrolledAt || null,
        completedAt: enr?.completedAt || null,
        canEnroll: !enr && prereqMet,
        prerequisiteMet: prereqMet,
      };
    });

    res.json({
      courses,
      schoolAccess: {
        selectedSchool,
        allowedSchools,
        requestedSchool: user.requestedSchool,
        hasSchoolAccess,
        schoolMeta: selectedSchool ? SCHOOL_META[selectedSchool] : null,
        allSchools: VALID_SCHOOLS.map((code) => SCHOOL_META[code]),
      },
      stats: {
        reportsCount,
        averageScore,
        reflectionCount,
        activeBatchId,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/courses/switch-school — Switch between Admin-approved schools only
router.post("/switch-school", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const targetSchool = normalizeSchool(req.body?.school);
    if (!targetSchool) {
      res.status(400).json({ error: "Invalid school. Choose SOP, SOF, or SOB." });
      return;
    }

    const allowed = normalizeSchoolList(user.allowedSchools);
    if (user.role === "student" && !allowed.includes(targetSchool)) {
      res.status(403).json({
        error: `Admin has not granted you access to ${targetSchool} (${SCHOOL_META[targetSchool].name}) yet.`,
      });
      return;
    }

    const batches = await ensureAllSchoolBatches();
    const firstSchoolBatch = batches.find((b) => inferBatchSchool(b) === targetSchool);

    await db.user.update({
      where: { id: user.id },
      data: {
        selectedSchool: targetSchool,
        requestedSchool: null,
        ...(firstSchoolBatch ? { batchId: firstSchoolBatch.id } : {}),
      },
    });

    if (firstSchoolBatch) {
      await db.courseEnrollment.upsert({
        where: { userId_batchId: { userId: user.id, batchId: firstSchoolBatch.id } },
        update: {},
        create: { userId: user.id, batchId: firstSchoolBatch.id, status: "active" },
      });
    }

    res.json({
      success: true,
      selectedSchool: targetSchool,
      message: `Switched active school to ${targetSchool} (${SCHOOL_META[targetSchool].name}).`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/courses/request-school — Student requests Admin access to a school
router.post("/request-school", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const targetSchool = normalizeSchool(req.body?.school);
    if (!targetSchool) {
      res.status(400).json({ error: "Please select SOP, SOF, or SOB." });
      return;
    }

    await db.user.update({
      where: { id: user.id },
      data: { selectedSchool: targetSchool, requestedSchool: targetSchool },
    });

    const admins = await db.user.findMany({
      where: { role: "admin", isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await db.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          title: `School Access Request: ${targetSchool}`,
          type: "info",
          content: `${user.name} (${user.email}) requested access to ${targetSchool} (${SCHOOL_META[targetSchool].name}) courses.`,
          link: "/admin/users",
          isRead: false,
        })),
      });
    }

    res.json({
      success: true,
      message: `Access request for ${targetSchool} (${SCHOOL_META[targetSchool].name}) sent to Admin.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

async function assertBatchSchoolAccess(
  user: Express.Request["user"],
  batch: { id: string; name: string; school?: string | null; track?: string | null }
): Promise<string | null> {
  if (!user) return "Unauthorized";
  if (user.role === "admin" || user.role === "mentor") return null;

  const batchSchool = inferBatchSchool(batch);
  const allowed = normalizeSchoolList(user.allowedSchools);
  if (!allowed.includes(batchSchool)) {
    return `You do not have Admin access for ${batchSchool} (${SCHOOL_META[batchSchool].name}) courses.`;
  }
  const activeSchool = normalizeSchool(user.selectedSchool);
  if (activeSchool && activeSchool !== batchSchool) {
    return `Switch your active school to ${batchSchool} first to access this course.`;
  }
  return null;
}

// POST /api/courses/:batchId/complete
router.post("/:batchId/complete", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const batchId = String(req.params.batchId);

    const batch = await db.batch.findUnique({ where: { id: batchId } });
    if (!batch) {
      res.status(404).json({ error: "Course / batch not found" });
      return;
    }

    const denyReason = await assertBatchSchoolAccess(user, batch);
    if (denyReason) {
      res.status(403).json({ error: denyReason });
      return;
    }

    const meta = inferTrackMeta(batch);

    const enrollment = await db.courseEnrollment.upsert({
      where: { userId_batchId: { userId: user.id, batchId } },
      update: { status: "completed", completedAt: new Date() },
      create: { userId: user.id, batchId, status: "completed", completedAt: new Date() },
    });

    const msg = `Congratulations ${user.name}! You completed "${batch.name}". Next-level courses in ${meta.school} are now unlocked!`;

    await db.notification.create({
      data: {
        userId: user.id,
        title: `${meta.track} Completed!`,
        type: "info",
        content: msg,
        link: "/app/courses",
        channel: "in-app",
      },
    });

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "complete_course_track",
        entity: "course_enrollment",
        entityId: enrollment.id,
        metaJson: JSON.stringify({ batchId, batchName: batch.name, track: meta.track, school: meta.school }),
      },
    });

    res.json({ success: true, message: msg, enrollment });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/courses/:batchId/enroll
router.post("/:batchId/enroll", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const batchId = String(req.params.batchId);

    const batch = await db.batch.findUnique({ where: { id: batchId } });
    if (!batch) {
      res.status(404).json({ error: "Course / batch not found" });
      return;
    }

    const denyReason = await assertBatchSchoolAccess(user, batch);
    if (denyReason) {
      res.status(403).json({ error: denyReason });
      return;
    }

    const meta = inferTrackMeta(batch);

    if (meta.prerequisiteTrack) {
      const allEnrollments = await db.courseEnrollment.findMany({
        where: { userId: user.id, status: "completed" },
        include: { batch: true },
      });

      const hasPrereq = allEnrollments.some(
        (e) => inferTrackMeta(e.batch).track.toLowerCase() === meta.prerequisiteTrack!.toLowerCase()
      );

      if (!hasPrereq) {
        res.status(400).json({
          error: `Please complete "${meta.prerequisiteTrack}" first before enrolling in "${batch.name}".`,
        });
        return;
      }
    }

    const enrollment = await db.courseEnrollment.upsert({
      where: { userId_batchId: { userId: user.id, batchId } },
      update: { status: "active" },
      create: { userId: user.id, batchId, status: "active" },
    });

    await db.user.update({
      where: { id: user.id },
      data: { batchId },
    });

    const msg = `Welcome to "${batch.name}" (${meta.school} • ${meta.track})! Set your weekly goals for this track.`;

    await sendEmailNotification(
      user.email,
      `ReflectAI: Enrolled in ${batch.name}`,
      `<p>Hi ${user.name},</p><p>${msg}</p>`
    );

    await db.notification.create({
      data: {
        userId: user.id,
        title: `Enrolled in ${meta.track}`,
        type: "info",
        content: msg,
        link: "/app/weekly-goals",
        channel: "in-app",
      },
    });

    await db.auditLog.create({
      data: {
        actorId: user.id,
        action: "enroll_course_track",
        entity: "course_enrollment",
        entityId: enrollment.id,
        metaJson: JSON.stringify({ batchId, batchName: batch.name, track: meta.track, school: meta.school }),
      },
    });

    res.json({ success: true, message: msg, enrollment, activeBatchId: batchId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/courses/:batchId/switch
router.post("/:batchId/switch", async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const batchId = String(req.params.batchId);

    const enrollment = await db.courseEnrollment.findUnique({
      where: { userId_batchId: { userId: user.id, batchId } },
      include: { batch: true },
    });

    if (!enrollment) {
      res.status(400).json({ error: "You are not enrolled in this program yet." });
      return;
    }

    const denyReason = await assertBatchSchoolAccess(user, enrollment.batch);
    if (denyReason) {
      res.status(403).json({ error: denyReason });
      return;
    }

    await db.user.update({
      where: { id: user.id },
      data: { batchId },
    });

    res.json({
      success: true,
      message: `Switched active program to "${enrollment.batch.name}".`,
      activeBatchId: batchId,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
