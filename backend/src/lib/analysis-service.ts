import db from "./db";
import {
  AIEngineOptions,
  generateInputHash,
  generateWeeklyNarrative,
  GoalForScoring,
  rollUpWeeklyGoals,
  scoreDailyGoalsBatch,
  summarizeMonthlyLearnings,
  WeeklyGoalData,
} from "./ai-engine";
import { notifyUserWithSync, notifyUsersWithSync } from "./notifications";

export async function runWeeklyAnalysisForWeek(params: {
  weekId: string;
  actorId: string;
  existingReportId?: string;
  isRerun?: boolean;
}) {
  const { weekId, actorId, existingReportId, isRerun = false } = params;

  const week = await db.week.findUnique({
    where: { id: weekId },
    include: {
      goals: { orderBy: [{ order: "asc" }, { createdAt: "asc" }] },
      user: { select: { id: true, name: true, email: true } },
    },
  });

  if (!week) {
    throw new Error("Week not found");
  }

  const settings = await db.systemSetting.findFirst();
  const aiOpts: AIEngineOptions = {
    aiProvider: settings?.aiProvider || "auto",
    scoreThresholdAchieved: settings?.scoreThresholdAchieved ?? 80,
    scoreThresholdPartial: settings?.scoreThresholdPartial ?? 40,
    promptVersion: settings?.promptVersion || "v1.2",
  };

  const weeklyGoals: WeeklyGoalData[] = week.goals.map((g) => ({
    id: g.id,
    title: g.title,
    category: g.category,
    weight: g.weight,
  }));

  const dailyGoals = await db.dailyGoal.findMany({
    where: {
      userId: week.userId,
      goalDate: {
        gte: week.weekStart,
        lte: week.weekEnd,
      },
    },
    include: {
      reflection: true,
      weeklyGoal: true,
    },
    orderBy: { goalDate: "asc" },
  });

  const goalsForScoring: GoalForScoring[] = dailyGoals.map((d) => ({
    dailyGoalId: d.id,
    title: d.title,
    isExtra: d.isExtra,
    weeklyGoalId: d.weeklyGoalId,
    weeklyGoalTitle: d.weeklyGoal?.title,
    reflection: d.reflection
      ? {
          didText: d.reflection.didText,
          blockedText: d.reflection.blockedText,
          learnedText: d.reflection.learnedText,
          selfRating: d.reflection.selfRating,
        }
      : null,
  }));

  const inputHash = generateInputHash({
    weekStart: week.weekStart,
    goals: weeklyGoals,
    dailyGoals: goalsForScoring,
    promptVersion: aiOpts.promptVersion,
  });

  try {
    // 2. Score daily goals batch
    const { scoresMap, modelUsed: scoreModel } = await scoreDailyGoalsBatch(
      goalsForScoring,
      aiOpts
    );

    // 3 & 4. Rollup & arithmetic strictly in code
    const { rollups, breakdown, overallPercent } = rollUpWeeklyGoals(
      weeklyGoals,
      goalsForScoring,
      scoresMap,
      aiOpts
    );

    // 5. Narrative & learnings
    const { narrative, modelUsed: narrativeModel } = await generateWeeklyNarrative({
      weekStart: week.weekStart,
      overallPercent,
      hasPlan: breakdown.hasPlan,
      rollups,
      allDailyGoals: goalsForScoring,
      options: aiOpts,
    });

    const finalModel =
      narrativeModel && !narrativeModel.startsWith("deterministic")
        ? narrativeModel
        : scoreModel;

    const reportJson = {
      week_start: week.weekStart,
      has_plan: breakdown.hasPlan,
      overall_percent: overallPercent,
      breakdown,
      goals: rollups.map((r) => ({
        goal_id: r.goalId,
        title: r.title,
        score: r.rolledUpScore,
        status: r.status,
        reason: r.reason,
        weight: r.weight,
        category: r.category,
        daily_scores: r.dailyScores,
      })),
      achieved: narrative.achieved,
      missed: narrative.missed,
      patterns: narrative.patterns,
      learnings: narrative.learnings,
      next_week_suggestions: narrative.next_week_suggestions,
      deep_coaching: narrative.deep_coaching,
      summary: narrative.summary,
    };

    // Save or update WeeklyReport
    let savedReport;
    if (existingReportId) {
      savedReport = await db.weeklyReport.update({
        where: { id: existingReportId },
        data: {
          overallPercent,
          reportJson: JSON.stringify(reportJson),
          model: finalModel,
          promptVersion: aiOpts.promptVersion || "v1.2",
          inputHash,
          status: "done",
          errorMessage: null,
          generatedAt: new Date(),
        },
      });
    } else {
      // Check if an existing report for this week exists (update latest instead of leaving stale duplicates)
      const prev = await db.weeklyReport.findFirst({
        where: { weekId: week.id },
        orderBy: { generatedAt: "desc" },
      });
      if (prev) {
        savedReport = await db.weeklyReport.update({
          where: { id: prev.id },
          data: {
            overallPercent,
            reportJson: JSON.stringify(reportJson),
            model: finalModel,
            promptVersion: aiOpts.promptVersion || "v1.2",
            inputHash,
            status: "done",
            errorMessage: null,
            generatedAt: new Date(),
          },
        });
      } else {
        savedReport = await db.weeklyReport.create({
          data: {
            userId: week.userId,
            weekId: week.id,
            overallPercent,
            reportJson: JSON.stringify(reportJson),
            model: finalModel,
            promptVersion: aiOpts.promptVersion || "v1.2",
            inputHash,
            status: "done",
          },
        });
      }
    }

    await db.week.update({
      where: { id: week.id },
      data: { status: "analysed" },
    });

    // Replace GoalScores for this report cleanly (preserves nothing stale)
    await db.goalScore.deleteMany({ where: { reportId: savedReport.id } });
    for (const d of dailyGoals) {
      const scoreObj = scoresMap.get(d.id);
      if (scoreObj) {
        await db.goalScore.create({
          data: {
            dailyGoalId: d.id,
            reportId: savedReport.id,
            score: scoreObj.score,
            status: scoreObj.status,
            reason: scoreObj.reason,
            confidence: scoreObj.confidence,
          },
        });
      }
    }

    // Replace weekly learnings for this report
    await db.learning.deleteMany({
      where: {
        userId: week.userId,
        source: "weekly",
        sourceId: savedReport.id,
      },
    });
    for (const cluster of narrative.learnings) {
      for (const pt of cluster.points || []) {
        await db.learning.create({
          data: {
            userId: week.userId,
            source: "weekly",
            sourceId: savedReport.id,
            theme: cluster.theme,
            text: pt,
            tags:
              cluster.tags && cluster.tags.length > 0
                ? cluster.tags.join(", ")
                : cluster.theme.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            date: week.weekEnd,
          },
        });
      }
    }

    // Notify student that report is ready (mirrors to Discord)
    await notifyUserWithSync({
      userId: week.userId,
      title: isRerun ? "Weekly Report Re-Analysed" : "Weekly AI Report Ready",
      type: "report_ready",
      content: breakdown.hasPlan
        ? `Your weekly reflection audit for ${week.weekStart} – ${week.weekEnd} is ready! Score: ${Math.round(overallPercent)}%.`
        : `Your weekly reflection report for ${week.weekStart} – ${week.weekEnd} is ready (no weekly plan set).`,
      link: `/app/reports?weekId=${week.id}`,
      event: "report_ready",
      pendingTask: `Review Weekly AI Report (${Math.round(overallPercent)}%)`,
      dueDate: `${week.weekStart} – ${week.weekEnd}`,
    });

    await db.auditLog.create({
      data: {
        actorId,
        action: isRerun ? "rerun_weekly_analysis" : "generate_weekly_report",
        entity: "weekly_report",
        entityId: savedReport.id,
        metaJson: JSON.stringify({
          overallPercent,
          weekStart: week.weekStart,
          goalCount: weeklyGoals.length,
          model: finalModel,
        }),
      },
    });

    return { report: savedReport, reportJson };
  } catch (err: any) {
    // PRD Guardrail: mark report "failed" and alert admins
    const errMsg = err?.message || "AI analysis failed";
    let failedReport;
    if (existingReportId) {
      const curr = await db.weeklyReport.findUnique({ where: { id: existingReportId } });
      failedReport = await db.weeklyReport.update({
        where: { id: existingReportId },
        data: {
          status: "failed",
          retryCount: (curr?.retryCount || 0) + 1,
          errorMessage: errMsg.slice(0, 500),
          generatedAt: new Date(),
        },
      });
    } else {
      const prev = await db.weeklyReport.findFirst({
        where: { weekId: week.id },
        orderBy: { generatedAt: "desc" },
      });
      if (prev) {
        failedReport = await db.weeklyReport.update({
          where: { id: prev.id },
          data: {
            status: "failed",
            retryCount: (prev.retryCount || 0) + 1,
            errorMessage: errMsg.slice(0, 500),
            generatedAt: new Date(),
          },
        });
      } else {
        failedReport = await db.weeklyReport.create({
          data: {
            userId: week.userId,
            weekId: week.id,
            overallPercent: 0,
            reportJson: JSON.stringify({
              week_start: week.weekStart,
              summary: "Report generation failed and is queued for automatic retry.",
              error: errMsg,
            }),
            model: aiOpts.aiProvider || "auto",
            promptVersion: aiOpts.promptVersion || "v1.2",
            inputHash,
            status: "failed",
            retryCount: 1,
            errorMessage: errMsg.slice(0, 500),
          },
        });
      }
    }

    // Alert admins (mirrors to Discord)
    const admins = await db.user.findMany({
      where: { role: "admin", isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await notifyUsersWithSync({
        userIds: admins.map((a) => a.id),
        title: "AI Weekly Report Failed",
        type: "alert",
        content: `Weekly report generation failed for ${week.user?.name || week.userId} (Week ${week.weekStart}): ${errMsg.slice(0, 150)}`,
        link: "/admin/reports",
        event: "website_notification",
      });
    }

    throw Object.assign(new Error(errMsg), { failedReport });
  }
}

/**
 * Compute and persist MonthlyReport for a given userId and YYYY-MM month.
 */
export async function generateMonthlyReportForUser(userId: string, month: string) {
  const weeks = await db.week.findMany({
    where: {
      userId,
      weekEnd: { startsWith: month },
    },
    include: {
      goals: true,
      reports: {
        orderBy: { generatedAt: "desc" },
        take: 1,
      },
    },
    orderBy: { weekStart: "asc" },
  });

  let totalWeightedScore = 0;
  let totalGoalsCount = 0;
  const weekCards: any[] = [];
  const missesMap: Record<
    string,
    { goalId: string; count: number; title: string; category?: string; weight?: number; reasons: string[] }
  > = {};

  for (const w of weeks) {
    const report = w.reports[0];
    const goalCount = w.goals.length;
    const percent = report && report.status === "done" ? report.overallPercent : null;

    if (percent !== null && goalCount > 0) {
      totalWeightedScore += percent * goalCount;
      totalGoalsCount += goalCount;
    }

    if (report?.reportJson) {
      try {
        const parsedReport = JSON.parse(report.reportJson);
        if (Array.isArray(parsedReport.missed)) {
          for (const m of parsedReport.missed) {
            const matchedGoal = w.goals.find((g) => g.id === m.goal_id);
            const title = matchedGoal?.title || m.goal_id || "Unspecified goal";
            if (!missesMap[title]) {
              missesMap[title] = {
                goalId: matchedGoal?.id || m.goal_id || "",
                count: 0,
                title,
                category: matchedGoal?.category,
                weight: matchedGoal?.weight,
                reasons: [],
              };
            }
            missesMap[title].count += 1;
            if (m.why) missesMap[title].reasons.push(m.why);
          }
        }
      } catch {}
    }

    weekCards.push({
      weekId: w.id,
      weekStart: w.weekStart,
      weekEnd: w.weekEnd,
      status: w.status,
      goalCount,
      percent,
      reportId: report?.id || null,
      reportStatus: report?.status || null,
      goals: w.goals.map((g) => ({
        id: g.id,
        title: g.title,
        category: g.category,
        weight: g.weight,
      })),
    });
  }

  const monthlyPercent =
    totalGoalsCount > 0 ? Math.round((totalWeightedScore / totalGoalsCount) * 10) / 10 : 0;

  const monthlyLearnings = await db.learning.findMany({
    where: {
      userId,
      date: { startsWith: month },
    },
    orderBy: { date: "desc" },
    take: 50,
  });

  const { recurringSkills, monthlyThemes } = summarizeMonthlyLearnings(monthlyLearnings);
  const repeatedMisses = Object.values(missesMap).sort((a, b) => b.count - a.count);

  // Persist into MonthlyReport table
  await db.monthlyReport.upsert({
    where: {
      userId_month: { userId, month },
    },
    update: {
      overallPercent: monthlyPercent,
      weekPercentsJson: JSON.stringify(weekCards),
      learningSummaryJson: JSON.stringify({ recurringSkills, monthlyThemes }),
      missesJson: JSON.stringify(repeatedMisses),
      generatedAt: new Date(),
    },
    create: {
      userId,
      month,
      overallPercent: monthlyPercent,
      weekPercentsJson: JSON.stringify(weekCards),
      learningSummaryJson: JSON.stringify({ recurringSkills, monthlyThemes }),
      missesJson: JSON.stringify(repeatedMisses),
    },
  });

  // Also record monthly summary learning entry if recurring skills exist
  if (monthlyThemes.length > 0) {
    const monthEndDate = `${month}-28`;
    await db.learning.deleteMany({
      where: { userId, source: "monthly", sourceId: `${userId}_${month}` },
    });
    for (const mt of monthlyThemes.slice(0, 3)) {
      await db.learning.create({
        data: {
          userId,
          source: "monthly",
          sourceId: `${userId}_${month}`,
          theme: mt.theme,
          text: `${mt.theme} (${mt.count} entries): ${mt.insight}`,
          tags: recurringSkills.slice(0, 3).map((s) => s.split(" (")[0]).join(", ") || "monthly-summary",
          date: monthEndDate,
        },
      });
    }
  }

  return {
    month,
    monthlyPercent,
    totalWeeks: weeks.length,
    weeks: weekCards,
    repeatedMisses,
    learnings: monthlyLearnings,
    recurringSkills,
    monthlyThemes,
    calculationFormula:
      totalGoalsCount > 0
        ? `Sum of (Week % × Goal Count) ÷ Total Goals (${Math.round(totalWeightedScore)} ÷ ${totalGoalsCount}) = ${monthlyPercent}%`
        : "No goal evidence recorded for this month",
  };
}
