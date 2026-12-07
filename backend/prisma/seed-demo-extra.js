const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const { PrismaClient } = require("../node_modules/@reflectai/prisma");
const bcrypt = require("bcryptjs");

if (process.env.NODE_ENV === "production") {
  throw new Error("The demo seed is disabled in production.");
}

const prisma = new PrismaClient();

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getCurrentWeekDates() {
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m, d] = todayStr.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  const idx = utcDay === 0 ? 7 : utcDay; // Mon=1 .. Sun=7
  const weekStart = addDays(todayStr, -(idx - 1));
  const weekEnd = addDays(todayStr, 7 - idx);
  return { todayStr, weekStart, weekEnd };
}

async function ensureUser({ name, email, passwordHash, role, batchId, mentorId }) {
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role,
        batchId: batchId || null,
        mentorId: mentorId || null,
        timezone: "Asia/Kolkata",
        remindersEnabled: true,
        isActive: true,
      },
    });
  } else {
    const updateData = {};
    if (batchId && !user.batchId) updateData.batchId = batchId;
    if (mentorId && !user.mentorId) updateData.mentorId = mentorId;
    if (Object.keys(updateData).length > 0) {
      user = await prisma.user.update({ where: { id: user.id }, data: updateData });
    }
  }
  return user;
}

async function ensureEnrollment(userId, batchId, status = "active") {
  const existing = await prisma.courseEnrollment.findUnique({
    where: { userId_batchId: { userId, batchId } },
  });
  if (!existing) {
    return prisma.courseEnrollment.create({
      data: {
        userId,
        batchId,
        status,
        completedAt: status === "completed" ? new Date(Date.now() - 5 * 86400000) : null,
      },
    });
  }
  return existing;
}

async function ensureWeekWithData(user, weekStart, weekEnd, config) {
  let week = await prisma.week.findUnique({
    where: { userId_weekStart: { userId: user.id, weekStart } },
    include: { goals: true, reports: true },
  });

  if (!week) {
    week = await prisma.week.create({
      data: {
        userId: user.id,
        weekStart,
        weekEnd,
        status: config.status || "analysed",
        lockedAt: config.locked ? new Date(`${weekStart}T18:29:59Z`) : null,
      },
      include: { goals: true, reports: true },
    });
  }

  // Only populate goals/daily tasks if this week currently has 0 weekly goals
  if (week.goals.length === 0 && config.goals && config.goals.length > 0) {
    const createdGoals = [];
    for (let i = 0; i < config.goals.length; i++) {
      const g = config.goals[i];
      const created = await prisma.weeklyGoal.create({
        data: {
          weekId: week.id,
          userId: user.id,
          title: g.title,
          description: g.description || null,
          category: g.category || "Technical",
          weight: g.weight || 2,
          order: i,
          isCarriedForward: Boolean(g.isCarriedForward),
          editedAfterLock: Boolean(g.editedAfterLock),
          editReason: g.editReason || null,
        },
      });
      createdGoals.push({ meta: g, record: created });
    }

    const dailyGoalRecords = [];
    for (const d of config.dailyTasks || []) {
      const linkedGoal =
        typeof d.goalIndex === "number" && createdGoals[d.goalIndex]
          ? createdGoals[d.goalIndex].record
          : null;

      const dg = await prisma.dailyGoal.create({
        data: {
          userId: user.id,
          weeklyGoalId: d.isExtra ? null : linkedGoal?.id || null,
          goalDate: d.goalDate,
          title: d.title,
          isExtra: Boolean(d.isExtra),
        },
      });

      if (d.reflection) {
        await prisma.reflection.create({
          data: {
            dailyGoalId: dg.id,
            didText: d.reflection.didText,
            blockedText: d.reflection.blockedText || "No major blockers.",
            learnedText: d.reflection.learnedText || "Practiced consistently.",
            selfRating: d.reflection.selfRating ?? 4,
            aiScore: d.reflection.aiScore ?? 85,
            aiFeedback:
              d.reflection.aiFeedback ||
              "Clear execution evidence with measurable progress and concrete learning notes.",
            aiStrengths:
              d.reflection.aiStrengths ||
              "Specific outcomes documented with clear takeaway points.",
            aiImprovements:
              d.reflection.aiImprovements ||
              "Include test metrics or repository PR links for even stronger verification.",
            aiNextStep:
              d.reflection.aiNextStep ||
              "Review edge cases tomorrow and build a small repeatable check.",
          },
        });
      }

      dailyGoalRecords.push({ meta: d, record: dg });
    }

    if (config.report) {
      const steps = createdGoals.map((cg) => ({
        goalId: cg.record.id,
        title: cg.record.title,
        weight: cg.record.weight,
        score: cg.meta.score ?? 80,
        product: cg.record.weight * (cg.meta.score ?? 80),
      }));
      const totalWeight = steps.reduce((acc, s) => acc + s.weight, 0) || 1;
      const weightedScoreSum = steps.reduce((acc, s) => acc + s.product, 0);
      const calculatedPercent = Math.round(weightedScoreSum / totalWeight);

      const reportPayload = {
        week_start: weekStart,
        has_plan: true,
        overall_percent: calculatedPercent,
        breakdown: {
          hasPlan: true,
          formula: `(${steps.map((s) => `${s.weight} × ${s.score}`).join(" + ")}) ÷ ${totalWeight} = ${calculatedPercent}%`,
          totalWeight,
          weightedScoreSum,
          calculatedPercent,
          steps,
        },
        goals: createdGoals.map((cg) => ({
          goal_id: cg.record.id,
          title: cg.record.title,
          score: cg.meta.score ?? 80,
          status:
            (cg.meta.score ?? 80) >= 80
              ? "achieved"
              : (cg.meta.score ?? 80) >= 40
              ? "partial"
              : "missed",
          reason: cg.meta.reason || "Consistent daily progress logged.",
          weight: cg.record.weight,
          category: cg.record.category,
        })),
        achieved: config.report.achieved || [],
        missed: config.report.missed || [],
        patterns: config.report.patterns || ["Consistent daily check-ins maintained."],
        learnings: config.report.learnings || [],
        next_week_suggestions: config.report.next_week_suggestions || [
          "Continue linking every daily task to a weekly goal.",
        ],
        summary: config.report.summary,
      };

      const rep = await prisma.weeklyReport.create({
        data: {
          userId: user.id,
          weekId: week.id,
          overallPercent: calculatedPercent,
          reportJson: JSON.stringify(reportPayload),
          model: "gemini-3-flash-preview",
          promptVersion: "v1.2",
          inputHash: `seed_${user.id}_${weekStart}`,
          status: "done",
          fairnessRating: config.report.fairnessRating || null,
          generatedAt: config.report.generatedAt || new Date(),
        },
      });

      for (const dItem of dailyGoalRecords) {
        if (!dItem.meta.reflection) continue;
        const score = dItem.meta.reflection.aiScore ?? 82;
        const gs = await prisma.goalScore.create({
          data: {
            dailyGoalId: dItem.record.id,
            reportId: rep.id,
            score,
            status: score >= 80 ? "achieved" : score >= 40 ? "partial" : "missed",
            reason: dItem.meta.reflection.aiFeedback || "Evidence verified.",
            confidence: score >= 60 ? "high" : "low",
          },
        });

        if (dItem.meta.dispute) {
          await prisma.dispute.create({
            data: {
              goalScoreId: gs.id,
              userId: user.id,
              comment: dItem.meta.dispute.comment,
              status: dItem.meta.dispute.status,
              adminNotes: dItem.meta.dispute.adminNotes || null,
              overrideScore: dItem.meta.dispute.overrideScore ?? null,
              resolvedBy: dItem.meta.dispute.resolvedBy || null,
              resolvedAt: dItem.meta.dispute.status !== "pending" ? new Date() : null,
            },
          });
        }
      }
    }
  }

  return week;
}

async function main() {
  console.log("Adding rich non-destructive test data across all sections...");

  const { todayStr, weekStart, weekEnd } = getCurrentWeekDates();
  const prev1Start = addDays(weekStart, -7);
  const prev1End = addDays(weekStart, -1);
  const prev2Start = addDays(weekStart, -14);
  const prev2End = addDays(weekStart, -8);
  const prev3Start = addDays(weekStart, -21);
  const prev3End = addDays(weekStart, -15);

  const yesterdayStr = addDays(todayStr, -1);
  const twoDaysAgoStr = addDays(todayStr, -2);
  const activeDay = todayStr >= weekStart && todayStr <= weekEnd ? todayStr : addDays(weekStart, 1);

  // 1. Consolidate batches cleanly in JS (handles legacy MongoDB docs without stored `track`)
  const allBatches = await prisma.batch.findMany({ orderBy: { createdAt: "asc" } });

  let fsBatch = allBatches.find((b) => b.name.includes("Full Stack"));
  if (!fsBatch) {
    fsBatch = await prisma.batch.create({
      data: {
        name: "Full Stack Web Cohort 2026-A",
        track: "Full Stack",
        description:
          "Core Full Stack Web Development: React, TypeScript, Node.js, Express, MongoDB & System Design.",
        levelOrder: 1,
        prerequisiteTrack: null,
        startDate: new Date("2026-10-01"),
        endDate: new Date("2026-12-31"),
      },
    });
  } else {
    fsBatch = await prisma.batch.update({
      where: { id: fsBatch.id },
      data: {
        school: "SOP",
        track: "Full Stack",
        levelOrder: 1,
        prerequisiteTrack: null,
        description:
          fsBatch.description ||
          "Core Full Stack Web Development: React, TypeScript, Node.js, Express, MongoDB & System Design.",
      },
    });
  }

  let aiBatch =
    allBatches.find((b) => b.name.includes("AI & ML") && b.track === "AI & ML") ||
    allBatches.find((b) => b.name.includes("AI & ML"));
  if (!aiBatch) {
    aiBatch = await prisma.batch.create({
      data: {
        name: "AI & ML Cohort 2026-B",
        school: "SOP",
        track: "AI & ML",
        description:
          "Applied AI & Machine Learning Specialization: Python, LLMs, RAG Pipelines, Vector DBs & Model Deployment.",
        levelOrder: 2,
        prerequisiteTrack: "Full Stack",
        startDate: new Date("2026-11-01"),
        endDate: new Date("2027-01-31"),
      },
    });
  } else {
    aiBatch = await prisma.batch.update({
      where: { id: aiBatch.id },
      data: {
        school: "SOP",
        track: "AI & ML",
        levelOrder: 2,
        prerequisiteTrack: "Full Stack",
        description:
          aiBatch.description ||
          "Applied AI & Machine Learning Specialization: Python, LLMs, RAG Pipelines, Vector DBs & Model Deployment.",
      },
    });
  }

  // Ensure SOF & SOB batches exist cleanly
  const schoolCourseDefs = [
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

  const createdSchoolBatches = {};
  for (const def of schoolCourseDefs) {
    let found = allBatches.find((b) => b.name === def.name);
    if (!found) {
      found = await prisma.batch.create({
        data: {
          ...def,
          startDate: new Date("2026-10-01"),
          endDate: new Date("2027-02-28"),
        },
      });
    } else {
      found = await prisma.batch.update({
        where: { id: found.id },
        data: {
          school: def.school,
          track: def.track,
          levelOrder: def.levelOrder,
          prerequisiteTrack: def.prerequisiteTrack,
          description: def.description,
        },
      });
    }
    createdSchoolBatches[def.track] = found;
  }

  const sofBatch1 = createdSchoolBatches["Financial Accounting"];
  const sobBatch1 = createdSchoolBatches["Business Management"];

  // Merge any duplicate SOP batches onto canonical fsBatch / aiBatch cleanly
  for (const extra of allBatches) {
    const isKeep =
      extra.id === fsBatch.id ||
      extra.id === aiBatch.id ||
      extra.school === "SOF" ||
      extra.school === "SOB" ||
      schoolCourseDefs.some((d) => d.name === extra.name);
    if (isKeep) continue;
    const target = extra.name.includes("AI & ML") ? aiBatch : fsBatch;
    await prisma.user.updateMany({
      where: { batchId: extra.id },
      data: { batchId: target.id },
    });
    const extraEnrollments = await prisma.courseEnrollment.findMany({ where: { batchId: extra.id } });
    for (const enr of extraEnrollments) {
      await ensureEnrollment(enr.userId, target.id, enr.status);
    }
    await prisma.courseEnrollment.deleteMany({ where: { batchId: extra.id } });
    await prisma.batch.delete({ where: { id: extra.id } });
    console.log(`Merged duplicate batch ${extra.id} (${extra.name}) -> ${target.id}`);
  }

  const hashedAdmin = await bcrypt.hash("admin123", 10);
  const hashedMentor = await bcrypt.hash("mentor123", 10);
  const hashedStudent = await bcrypt.hash("student123", 10);

  const admin = await ensureUser({
    name: "Program Director Admin",
    email: "admin@tracker.com",
    passwordHash: hashedAdmin,
    role: "admin",
  });
  const mentor = await ensureUser({
    name: "Sarah Jenkins (Academic Mentor)",
    email: "mentor@tracker.com",
    passwordHash: hashedMentor,
    role: "mentor",
  });

  const alex = await ensureUser({
    name: "Alex Chen",
    email: "alex@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: fsBatch.id,
    mentorId: mentor.id,
  });
  const maya = await ensureUser({
    name: "Maya Patel",
    email: "maya@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: fsBatch.id,
    mentorId: mentor.id,
  });
  const rohit = await ensureUser({
    name: "Rohit Sharma",
    email: "rohit@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: fsBatch.id,
    mentorId: mentor.id,
  });
  const sam = await ensureUser({
    name: "Samantha Reed",
    email: "sam@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: aiBatch.id,
    mentorId: mentor.id,
  });
  const priya = await ensureUser({
    name: "Priya Nair",
    email: "priya@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: aiBatch.id,
    mentorId: mentor.id,
  });

  // Enrollments across tracks
  await ensureEnrollment(alex.id, fsBatch.id, "active");
  await ensureEnrollment(maya.id, fsBatch.id, "active");
  await ensureEnrollment(rohit.id, fsBatch.id, "active");
  await ensureEnrollment(sam.id, fsBatch.id, "completed");
  await ensureEnrollment(sam.id, aiBatch.id, "active");
  await ensureEnrollment(priya.id, fsBatch.id, "completed");
  await ensureEnrollment(priya.id, aiBatch.id, "active");

  // Add 1 SOF student & 1 SOB student so all 3 schools are ready for testing
  const neha = await ensureUser({
    name: "Neha Verma",
    email: "neha@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: sofBatch1.id,
    mentorId: mentor.id,
  });
  await prisma.user.update({
    where: { id: neha.id },
    data: { selectedSchool: "SOF", allowedSchools: ["SOF"], batchId: sofBatch1.id },
  });
  await ensureEnrollment(neha.id, sofBatch1.id, "active");

  const kabir = await ensureUser({
    name: "Kabir Mehta",
    email: "kabir@student.com",
    passwordHash: hashedStudent,
    role: "student",
    batchId: sobBatch1.id,
    mentorId: mentor.id,
  });
  await prisma.user.update({
    where: { id: kabir.id },
    data: { selectedSchool: "SOB", allowedSchools: ["SOB"], batchId: sobBatch1.id },
  });
  await ensureEnrollment(kabir.id, sobBatch1.id, "active");

  // Ensure all existing SOP students have selectedSchool & allowedSchools initialized
  const allStudents = await prisma.user.findMany({ where: { role: "student" } });
  for (const st of allStudents) {
    if (!st.allowedSchools || st.allowedSchools.length === 0) {
      const defSchool = st.email === "neha@student.com" ? "SOF" : st.email === "kabir@student.com" ? "SOB" : "SOP";
      await prisma.user.update({
        where: { id: st.id },
        data: {
          selectedSchool: st.selectedSchool || defSchool,
          allowedSchools: [defSchool],
        },
      });
    }
  }

  // Ensure default SOP mentor + dedicated SOF and SOB mentors exist with school access
  if (!mentor.allowedSchools || mentor.allowedSchools.length === 0) {
    await prisma.user.update({
      where: { id: mentor.id },
      data: { selectedSchool: "SOP", allowedSchools: ["SOP"] },
    });
  }

  const sofMentor = await ensureUser({
    name: "Ananya Rao (SOF Mentor)",
    email: "sofmentor@tracker.com",
    passwordHash: hashedMentor,
    role: "mentor",
  });
  if (!sofMentor.allowedSchools || sofMentor.allowedSchools.length === 0) {
    await prisma.user.update({
      where: { id: sofMentor.id },
      data: { selectedSchool: "SOF", allowedSchools: ["SOF"] },
    });
  }

  const sobMentor = await ensureUser({
    name: "Vikram Desai (SOB Mentor)",
    email: "sobmentor@tracker.com",
    passwordHash: hashedMentor,
    role: "mentor",
  });
  if (!sobMentor.allowedSchools || sobMentor.allowedSchools.length === 0) {
    await prisma.user.update({
      where: { id: sobMentor.id },
      data: { selectedSchool: "SOB", allowedSchools: ["SOB"] },
    });
  }

  // ------------------------------------------------------------------
  // Populate Priya Nair (AI & ML Track Student — full multi-week portfolio)
  // ------------------------------------------------------------------
  await ensureWeekWithData(priya, prev2Start, prev2End, {
    status: "analysed",
    locked: true,
    goals: [
      { title: "Build Python Async FastAPI Inference Service", category: "Technical", weight: 3, score: 92 },
      { title: "Benchmark Embedding Models for Semantic Search", category: "Academic", weight: 2, score: 88 },
      { title: "Publish Technical Notes on Vector Indexing", category: "Career", weight: 1, score: 80 },
    ],
    dailyTasks: [
      {
        goalIndex: 0,
        goalDate: prev2Start,
        title: "Create streaming SSE endpoint in FastAPI",
        reflection: {
          didText: "Built async FastAPI SSE endpoint serving token streams under 45ms TTFT with structured validation.",
          blockedText: "Pydantic v2 async generator serialization took 20 mins to debug.",
          learnedText: "StreamingResponse pairs cleanly with async generators when yielding SSE JSON lines.",
          selfRating: 5,
          aiScore: 92,
        },
      },
      {
        goalIndex: 1,
        goalDate: addDays(prev2Start, 2),
        title: "Compare cosine similarity recall across 500 docs",
        reflection: {
          didText: "Ran evaluation harness over 500 Q&A pairs and improved top-5 recall from 74% to 89% using chunk overlap.",
          blockedText: "Rate limits slowed batch embedding run until I cached hashes.",
          learnedText: "20% chunk overlap significantly reduces boundary context loss in technical docs.",
          selfRating: 5,
          aiScore: 88,
        },
      },
    ],
    report: {
      summary: "Strong 89% execution in AI & ML foundation tasks with clear benchmark metrics.",
      fairnessRating: "fair",
      generatedAt: new Date(Date.now() - 15 * 86400000),
    },
  });

  await ensureWeekWithData(priya, prev1Start, prev1End, {
    status: "analysed",
    locked: true,
    goals: [
      { title: "Implement Hybrid Search (BM25 + Dense Vectors)", category: "Technical", weight: 3, score: 94 },
      { title: "Add Automated RAG Evaluation Pipeline", category: "Academic", weight: 2, score: 90 },
      { title: "Prepare Mock System Design Interview", category: "Career", weight: 2, score: 85 },
    ],
    dailyTasks: [
      {
        goalIndex: 0,
        goalDate: prev1Start,
        title: "Implement Reciprocal Rank Fusion (RRF) scorer",
        reflection: {
          didText: "Implemented RRF merging BM25 and dense vector rankings; latency stayed under 80ms p95.",
          blockedText: "Tuning k=60 constant required A/B evaluation against exact SKU queries.",
          learnedText: "Hybrid RRF shines when users search exact error codes alongside natural language questions.",
          selfRating: 5,
          aiScore: 94,
        },
      },
      {
        goalIndex: 2,
        goalDate: addDays(prev1Start, 3),
        title: "Complete 45-min mock interview with peer feedback",
        reflection: {
          didText: "Walked through distributed rate-limiter and vector cache architecture end-to-end.",
          blockedText: "Time management on capacity estimation took 8 extra minutes.",
          learnedText: "Start capacity math with QPS & payload size before diving into DB sharding.",
          selfRating: 4,
          aiScore: 85,
        },
      },
    ],
    report: {
      summary: "Consistent 90% weekly score demonstrating deep applied AI & ML engineering habits.",
      fairnessRating: "fair",
      generatedAt: new Date(Date.now() - 7 * 86400000),
    },
  });

  const priyaCurrWeek = await ensureWeekWithData(priya, weekStart, weekEnd, {
    status: "analysed",
    locked: true,
    goals: [
      { title: "Deploy Fine-Tuned Reranker Microservice", category: "Technical", weight: 3, score: 91 },
      { title: "Optimize Prompt Caching & Token Cost by 35%", category: "Academic", weight: 2, score: 88 },
      { title: "Daily 30-Min Reading on LLM Evaluation Papers", category: "Personal", weight: 1, score: 90 },
    ],
    dailyTasks: [
      {
        goalIndex: 0,
        goalDate: weekStart,
        title: "Containerize cross-encoder reranker with health checks",
        reflection: {
          didText: "Built slim container image (420MB), added warmup probe and verified batch inference speed at 18ms/query.",
          blockedText: "Initial ONNX runtime thread count saturated CPU until pinned to 2 workers.",
          learnedText: "Setting OMP_NUM_THREADS prevents thread thrashing inside containerized ML workers.",
          selfRating: 5,
          aiScore: 91,
        },
      },
      {
        goalIndex: 1,
        goalDate: activeDay,
        title: "Audit token usage & enable prefix caching",
        reflection: {
          didText: "Moved static system instructions to top of prompt payload and measured 38% input token cost savings.",
          blockedText: "Dynamic timestamp in prefix initially busted cache hits.",
          learnedText: "Always place dynamic user variables at the tail of prompt messages for cache reuse.",
          selfRating: 5,
          aiScore: 90,
        },
      },
    ],
    report: {
      summary: "90% completion! Top-tier AI & ML execution with reproducible benchmarks.",
      fairnessRating: "fair",
    },
  });

  // ------------------------------------------------------------------
  // Populate Samantha Reed (Completed Full Stack + Active AI & ML)
  // ------------------------------------------------------------------
  await ensureWeekWithData(sam, prev1Start, prev1End, {
    status: "analysed",
    locked: true,
    goals: [
      { title: "Finish Full Stack Capstone Deployment & Docs", category: "Technical", weight: 3, score: 86 },
      { title: "Transition Study Plan to AI & ML Basics", category: "Academic", weight: 2, score: 78 },
      { title: "Update GitHub READMEs with Live Demo Previews", category: "Career", weight: 1, score: 82 },
    ],
    dailyTasks: [
      {
        goalIndex: 0,
        goalDate: prev1Start,
        title: "Verify production CORS, env vars, and health check",
        reflection: {
          didText: "Tested end-to-end login, reflection submission, and export CSV in production build with zero console errors.",
          blockedText: "Express trust proxy header needed enabling behind reverse proxy.",
          learnedText: "Setting app.set('trust proxy', 1) ensures secure cookies and OAuth callbacks detect HTTPS properly.",
          selfRating: 4,
          aiScore: 86,
        },
      },
    ],
    report: {
      summary: "83% completion — smoothly graduated from Full Stack into AI & ML track!",
      generatedAt: new Date(Date.now() - 6 * 86400000),
    },
  });

  await ensureWeekWithData(sam, weekStart, weekEnd, {
    status: "analysed",
    locked: true,
    goals: [
      { title: "Complete NumPy & Pandas Vectorization Drills", category: "Technical", weight: 3, score: 79 },
      { title: "Build First Linear Regression & Train/Val Split Lab", category: "Academic", weight: 2, score: 76 },
      { title: "Morning 20-Min Flashcard Revision", category: "Health", weight: 1, score: 85 },
    ],
    dailyTasks: [
      {
        goalIndex: 0,
        goalDate: activeDay,
        title: "Solve 15 Pandas groupby & window function problems",
        reflection: {
          didText: "Completed 13 of 15 Pandas exercises replacing Python loops with vectorized rolling aggregations.",
          blockedText: "MultiIndex unstack behavior needed extra reading.",
          learnedText: "Vectorized pandas operations ran 40x faster than iterrows on 100k dataset rows.",
          selfRating: 4,
          aiScore: 82,
        },
      },
    ],
    report: {
      summary: "Solid 79% start in AI & ML Week 1. Keep logging daily coding drills!",
    },
  });

  // ------------------------------------------------------------------
  // Top up Alex Chen (Add 1 pending task for TODAY + AI coaching fields + resolved/rejected disputes)
  // ------------------------------------------------------------------
  const alexHasPendingToday = await prisma.dailyGoal.findFirst({
    where: { userId: alex.id, goalDate: activeDay, reflection: null },
  });
  const alexCurrGoal = await prisma.weeklyGoal.findFirst({
    where: { userId: alex.id },
    orderBy: { createdAt: "desc" },
  });
  if (!alexHasPendingToday && alexCurrGoal) {
    await prisma.dailyGoal.create({
      data: {
        userId: alex.id,
        weeklyGoalId: alexCurrGoal.id,
        goalDate: activeDay,
        title: "Complete 45-min evening strength workout & mobility stretch",
        isExtra: false,
      },
    });
  }

  // Enrich Alex's reflections lacking AI coaching feedback
  const alexUnscoredReflections = await prisma.reflection.findMany({
    where: {
      dailyGoal: { userId: alex.id },
      aiScore: null,
    },
  });
  for (const r of alexUnscoredReflections) {
    await prisma.reflection.update({
      where: { id: r.id },
      data: {
        aiScore: 88,
        aiFeedback:
          "Strong evidence with concrete metrics and clear technical takeaways.",
        aiStrengths:
          "Included before/after performance measurements and root-cause blockers.",
        aiImprovements:
          "Note one follow-up test case you will automate tomorrow to prevent regressions.",
        aiNextStep:
          "Document this benchmark snippet into your weekly Learning Log for revision.",
      },
    });
  }

  // Add a past resolved dispute + rejected dispute on Alex/Maya for testing Admin Dispute filter tabs
  const existingDisputesCount = await prisma.dispute.count();
  if (existingDisputesCount < 3) {
    const sampleGoalScore = await prisma.goalScore.findFirst({
      where: { dailyGoal: { userId: alex.id } },
    });
    if (sampleGoalScore) {
      await prisma.dispute.create({
        data: {
          goalScoreId: sampleGoalScore.id,
          userId: alex.id,
          comment: "Benchmark screenshots were attached to my PR description; requesting review for full 100% credit.",
          status: "resolved",
          resolvedBy: mentor.id,
          resolvedAt: new Date(Date.now() - 2 * 86400000),
          adminNotes: "Verified PR link and query plan metrics. Score updated to 98%.",
          overrideScore: 98,
        },
      });
    }
    const mayaFirstScore = await prisma.goalScore.findFirst({
      where: { dailyGoal: { userId: maya.id } },
    });
    if (mayaFirstScore) {
      await prisma.dispute.create({
        data: {
          goalScoreId: mayaFirstScore.id,
          userId: maya.id,
          comment: "Requesting score bump from 70% to 90% even though HttpOnly cookie tests were incomplete.",
          status: "rejected",
          resolvedBy: admin.id,
          resolvedAt: new Date(Date.now() - 86400000),
          adminNotes: "Security verification checks were deferred to next week; original 70% partial score stands.",
        },
      });
    }
  }

  // ------------------------------------------------------------------
  // Top up Maya's AI coaching fields too
  // ------------------------------------------------------------------
  const mayaUnscoredReflections = await prisma.reflection.findMany({
    where: {
      dailyGoal: { userId: maya.id },
      aiScore: null,
    },
  });
  for (const r of mayaUnscoredReflections) {
    await prisma.reflection.update({
      where: { id: r.id },
      data: {
        aiScore: 72,
        aiFeedback: "Good debugging persistence, though 2 final verification checks remain.",
        aiStrengths: "Clearly identified root cause behind cookie/timer edge cases.",
        aiImprovements: "Finish remaining failing assertions before closing the task.",
        aiNextStep: "Pair with a mentor for 15 mins on Jest fake timers tomorrow morning.",
      },
    });
  }

  // ------------------------------------------------------------------
  // Also populate rich test data for ANY real Google user (e.g. Rahul Gangwar)
  // whose current/past weeks are still empty so they can test every page immediately!
  // ------------------------------------------------------------------
  const customStudents = await prisma.user.findMany({
    where: {
      role: "student",
      email: {
        notIn: [
          "alex@student.com",
          "maya@student.com",
          "rohit@student.com",
          "sam@student.com",
          "priya@student.com",
        ],
      },
    },
  });

  for (const student of customStudents) {
    const existingDailyCount = await prisma.dailyGoal.count({ where: { userId: student.id } });
    if (existingDailyCount > 0) {
      console.log(`Skipping ${student.email} (already has ${existingDailyCount} daily tasks).`);
      continue;
    }

    console.log(`Populating rich sample data for ${student.email} so every tab works right away...`);

    if (!student.mentorId) {
      await prisma.user.update({ where: { id: student.id }, data: { mentorId: mentor.id } });
    }
    await ensureEnrollment(student.id, fsBatch.id, "active");

    // 2 weeks ago
    await ensureWeekWithData(student, prev2Start, prev2End, {
      status: "analysed",
      locked: true,
      goals: [
        { title: "Master TypeScript Generics & Type Narrowing", category: "Technical", weight: 3, score: 82 },
        { title: "Build Clean REST API Validation Layer", category: "Academic", weight: 2, score: 78 },
        { title: "Solve 5 DSA Array & HashMap Problems", category: "Career", weight: 2, score: 74 },
      ],
      dailyTasks: [
        {
          goalIndex: 0,
          goalDate: prev2Start,
          title: "Refactor API response wrappers using discriminated unions",
          reflection: {
            didText: "Updated auth and course helpers to return strict discriminated unions, eliminating runtime type errors.",
            blockedText: "Narrowing nested union errors took 25 mins to structure cleanly.",
            learnedText: "Boolean tag properties like ok: true | false narrow reliably in strict TypeScript.",
            selfRating: 4,
            aiScore: 84,
          },
        },
        {
          goalIndex: 1,
          goalDate: addDays(prev2Start, 2),
          title: "Add input sanitization & error status handling",
          reflection: {
            didText: "Validated request payloads and standardized 400/403 JSON responses across auth endpoints.",
            blockedText: "Edge case with trimmed whitespace emails.",
            learnedText: "Normalize emails with trim().toLowerCase() at route entry.",
            selfRating: 4,
            aiScore: 78,
          },
        },
      ],
      report: {
        summary: "Great 79% foundation week! Consistent coding practice with clean TypeScript fundamentals.",
        fairnessRating: "fair",
        generatedAt: new Date(Date.now() - 14 * 86400000),
      },
    });

    // Last week
    await ensureWeekWithData(student, prev1Start, prev1End, {
      status: "analysed",
      locked: true,
      goals: [
        { title: "Design & Optimize MongoDB Schemas with Prisma", category: "Technical", weight: 3, score: 88 },
        { title: "Implement Google OAuth + JWT Session Security", category: "Academic", weight: 2, score: 85 },
        { title: "Maintain 5-Day Study Reflection Streak", category: "Personal", weight: 1, score: 90 },
      ],
      dailyTasks: [
        {
          goalIndex: 0,
          goalDate: prev1Start,
          title: "Add compound indexes & unique enrollment constraints",
          reflection: {
            didText: "Added @@unique([userId, batchId]) on CourseEnrollment and pushed schema cleanly to Atlas.",
            blockedText: "Windows file lock on Prisma query engine resolved via custom client output path.",
            learnedText: "Unique composite indexes prevent duplicate enrollments right at the database level.",
            selfRating: 5,
            aiScore: 90,
          },
        },
        {
          goalIndex: 1,
          goalDate: addDays(prev1Start, 2),
          title: "Verify Google OAuth callback redirect & auto-signup",
          reflection: {
            didText: "Tested end-to-end Google login for both existing users and brand-new accounts cleanly.",
            blockedText: "Redirect URI mismatch debugged by verifying exact /api/auth/google/callback URL.",
            learnedText: "Authorized redirect URIs in Google Cloud Console must match backend callback character-for-character.",
            selfRating: 5,
            aiScore: 86,
          },
        },
      ],
      report: {
        summary: "Strong jump to 87% achievement! Database modeling and OAuth security executed cleanly.",
        fairnessRating: "fair",
        generatedAt: new Date(Date.now() - 7 * 86400000),
      },
    });

    // Current week (includes completed reflections with AI coaching + 1 PENDING task for today!)
    const studentCurrWeek = await ensureWeekWithData(student, weekStart, weekEnd, {
      status: "analysed",
      locked: false,
      goals: [
        {
          title: "Polish React Frontend UX & Responsive Navigation",
          description: "Simplify dashboard flow, fix dropdown overflow, and test mobile responsiveness.",
          category: "Technical",
          weight: 3,
          score: 88,
        },
        {
          title: "Build Automated Email & Reminder Scheduler",
          description: "Test daily evening reflection alerts and weekly Monday planning reminders.",
          category: "Academic",
          weight: 2,
          score: 82,
        },
        {
          title: "Prepare Project Demo Walkthrough & Portfolio Notes",
          description: "Document architecture decisions and prepare for AI & ML track transition.",
          category: "Career",
          weight: 2,
          score: 76,
          isCarriedForward: true,
        },
        {
          title: "Daily 30-Min Evening Walk / Stretch",
          category: "Health",
          weight: 1,
          score: 85,
        },
      ],
      dailyTasks: [
        {
          goalIndex: 0,
          goalDate: weekStart === activeDay ? addDays(activeDay, -1) : weekStart,
          title: "Fix NotificationBell dropdown overflow across mobile & desktop",
          reflection: {
            didText: "Updated NotificationBell with responsive left/right alignment and viewport width clamps; verified Vite production build passes with 0 errors.",
            blockedText: "Left sidebar width caused right-aligned popups to clip off the left screen edge.",
            learnedText: "Sidebar popovers should open rightward (md:left-0) on desktop while using fixed horizontal margins on mobile.",
            selfRating: 5,
            aiScore: 91,
            aiFeedback: "Excellent UX problem-solving with verified production build check.",
            aiStrengths: "Targeted both desktop sidebar clipping and narrow mobile viewports systematically.",
            aiImprovements: "Test across 375px mobile and 1280px desktop breakpoints in browser dev tools.",
            aiNextStep: "Audit remaining modals and cards on smaller tablet screens.",
          },
        },
        {
          goalIndex: 1,
          goalDate: yesterdayStr >= weekStart ? yesterdayStr : activeDay,
          title: "Verify daily reminder cron & unread notification sync",
          reflection: {
            didText: "Tested reminder dispatch endpoint and verified unread badges increment and mark-as-read updates state cleanly.",
            blockedText: "Initial test needed non-blocking interval check.",
            learnedText: "Keeping email and in-app notification logs in sync gives students reliable visibility.",
            selfRating: 4,
            aiScore: 84,
            aiFeedback: "Solid end-to-end verification of the notification loop.",
            aiStrengths: "Checked both backend dispatch and frontend read-state updates.",
            aiImprovements: "Add explicit SMTP environment testing note in deployment checklist.",
            aiNextStep: "Test missed-reflection alert flow on an inactive test user.",
          },
        },
        // Pending task for TODAY so user can click "Reflect" immediately!
        {
          goalIndex: 2,
          goalDate: activeDay,
          title: "Complete final production QA checklist & prepare for AI & ML track",
        },
        // Extra task for variety
        {
          goalIndex: 0,
          goalDate: twoDaysAgoStr >= weekStart ? twoDaysAgoStr : activeDay,
          title: "Clean up user-facing copy to remove technical jargon",
          isExtra: true,
          reflection: {
            didText: "Simplified dashboard labels, grouped sidebar sections, and replaced internal jargon with clear student-friendly actions.",
            blockedText: "Had to check multiple pages for leftover terminology.",
            learnedText: "Grouping navigation by frequency of use dramatically reduces new-user confusion.",
            selfRating: 5,
            aiScore: 89,
          },
        },
      ],
      report: {
        summary: "84% progress so far this week! Strong UI polish and full-stack verification.",
        achieved: [
          "Polish React Frontend UX (88%) — Responsive notification popup & clean dashboard flow.",
          "Automated Reminder Scheduler (82%) — End-to-end reminder notifications verified.",
        ],
        missed: [
          { goal_id: "pending", why: "Final QA walkthrough scheduled for today." },
        ],
        learnings: [
          {
            theme: "Frontend UX",
            points: ["Sidebar popover alignment on desktop vs mobile", "Reducing cognitive load with grouped nav"],
          },
        ],
      },
    });

    // Learnings for Learning Log filters
    await prisma.learning.createMany({
      data: [
        {
          userId: student.id,
          source: "daily",
          theme: "Frontend UX",
          text: "Sidebar popovers should open rightward (left-0) on desktop and use fixed viewport padding on mobile.",
          tags: "react, tailwind, responsive, ux",
          date: activeDay,
        },
        {
          userId: student.id,
          source: "daily",
          theme: "Databases",
          text: "Composite unique indexes prevent duplicate course enrollments cleanly at the DB layer.",
          tags: "mongodb, prisma, schema",
          date: prev1Start,
        },
        {
          userId: student.id,
          source: "weekly",
          theme: "Authentication",
          text: "Google Cloud Console Authorized Redirect URIs must match the Express callback endpoint exactly.",
          tags: "oauth, google-auth, express",
          date: prev1End,
        },
      ],
    });

    // Mentor Comment
    await prisma.mentorComment.create({
      data: {
        studentId: student.id,
        authorId: mentor.id,
        authorName: mentor.name,
        authorRole: "mentor",
        weekId: studentCurrWeek.id,
        content: "Really solid progress this week! Your UI cleanup made the workflow much clearer. Finish today's QA checklist and check out the AI & ML track when ready.",
      },
    });

    // Clean Notifications
    await prisma.notification.createMany({
      data: [
        {
          userId: student.id,
          title: "Daily Reflection Reminder",
          type: "reminder",
          content: "You have 1 pending task for today. Take 2 minutes to write your evening reflection!",
          link: "/app/today",
          isRead: false,
        },
        {
          userId: student.id,
          title: "Weekly AI Feedback Ready",
          type: "report_ready",
          content: `Your weekly progress summary (${weekStart} – ${weekEnd}) is ready to review.`,
          link: `/app/reports?weekId=${studentCurrWeek.id}`,
          isRead: false,
        },
      ],
    });
  }

  // Ensure Mentor Comments exist for Alex & Priya if missing
  const mentorCommentCount = await prisma.mentorComment.count();
  if (mentorCommentCount < 2) {
    const alexWeek = await prisma.week.findFirst({ where: { userId: alex.id }, orderBy: { weekStart: "desc" } });
    if (alexWeek) {
      await prisma.mentorComment.create({
        data: {
          studentId: alex.id,
          authorId: mentor.id,
          authorName: mentor.name,
          authorRole: "mentor",
          weekId: alexWeek.id,
          content: "Awesome PostgreSQL indexing benchmarks! Consider sharing those numbers in your portfolio.",
        },
      });
    }
    await prisma.mentorComment.create({
      data: {
        studentId: priya.id,
        authorId: mentor.id,
        authorName: mentor.name,
        authorRole: "mentor",
        weekId: priyaCurrWeek.id,
        content: "38% prompt cost reduction is impressive — great transition from Full Stack into AI & ML!",
      },
    });
  }

  // Add Mentor/Admin notifications if none exist
  const adminNotifCount = await prisma.notification.count({ where: { userId: admin.id } });
  if (adminNotifCount === 0) {
    await prisma.notification.create({
      data: {
        userId: admin.id,
        title: "Pending Score Dispute",
        type: "alert",
        content: "Maya Patel submitted a score review request waiting in Disputes Queue.",
        link: "/admin/disputes",
        isRead: false,
      },
    });
  }
  const mentorNotifCount = await prisma.notification.count({ where: { userId: mentor.id } });
  if (mentorNotifCount === 0) {
    await prisma.notification.create({
      data: {
        userId: mentor.id,
        title: "At-Risk Student Alert",
        type: "warning",
        content: "Rohit Sharma has 0 reflections logged this week and needs a quick check-in.",
        link: "/admin/at-risk",
        isRead: false,
      },
    });
  }

  // Ensure sample SOB Monthly Goals exist for current month
  const currentMonth = todayStr.substring(0, 7);
  const existingSobMonthly = await prisma.schoolMonthlyGoal.count({
    where: { school: "SOB", month: currentMonth },
  });
  if (existingSobMonthly === 0) {
    await prisma.schoolMonthlyGoal.createMany({
      data: [
        {
          school: "SOB",
          month: currentMonth,
          title: "Complete B2B Customer Discovery & 10 Pitch Interviews",
          description:
            "Conduct 10 real stakeholder interviews, document pain points, and present findings in Friday business review.",
          category: "Career",
          priority: "Critical",
          createdById: sobMentor.id,
          createdBy: sobMentor.name,
          creatorRole: "mentor",
        },
        {
          school: "SOB",
          month: currentMonth,
          title: "Build Monthly Growth Funnel & Unit Economics Sheet",
          description:
            "Model CAC, LTV, and weekly conversion targets for your cohort venture case study.",
          category: "Academic",
          priority: "High",
          createdById: sobMentor.id,
          createdBy: sobMentor.name,
          creatorRole: "mentor",
        },
      ],
    });
  }

  const summary = {
    batches: await prisma.batch.count(),
    users: await prisma.user.count(),
    enrollments: await prisma.courseEnrollment.count(),
    weeks: await prisma.week.count(),
    weeklyGoals: await prisma.weeklyGoal.count(),
    dailyGoals: await prisma.dailyGoal.count(),
    reflections: await prisma.reflection.count(),
    weeklyReports: await prisma.weeklyReport.count(),
    disputes: await prisma.dispute.count(),
    learnings: await prisma.learning.count(),
    mentorComments: await prisma.mentorComment.count(),
    schoolMonthlyGoals: await prisma.schoolMonthlyGoal.count(),
    notifications: await prisma.notification.count(),
  };

  console.log("Rich test data ready! Current DB totals:", summary);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
