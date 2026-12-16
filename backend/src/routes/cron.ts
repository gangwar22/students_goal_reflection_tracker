import { Router, Request, Response } from "express";
import { getAuthUser } from "../lib/auth";
import { runScheduledJob } from "../lib/cron-jobs";

const router = Router();

// POST /api/cron/run
router.post("/run", async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const headerSecret = req.headers["x-cron-secret"];
    const cronSecret = process.env.CRON_SECRET?.trim();

    let actorId = "system-cron";
    const hasValidCronSecret = Boolean(
      cronSecret &&
        (authHeader === `Bearer ${cronSecret}` || headerSecret === cronSecret)
    );

    if (!hasValidCronSecret) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") {
        res.status(401).json({ error: "Unauthorized: Admin or valid CRON_SECRET required" });
        return;
      }
      actorId = user.id;
    }

    const job = req.body?.job || "all";
    const validJobs = [
      "daily_reminders",
      "weekly_analysis",
      "monthly_reports",
      "retry_failed",
      "all",
    ];
    if (!validJobs.includes(job)) {
      res.status(400).json({ error: "Invalid job name" });
      return;
    }

    const results = await runScheduledJob(job, actorId);
    res.json({ success: true, job, results });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
