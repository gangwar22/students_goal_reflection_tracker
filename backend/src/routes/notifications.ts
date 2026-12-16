import { Router, Request, Response } from "express";
import db from "../lib/db";
import { getAuthUser, requireAuth, requireStaff } from "../lib/auth";
import {
  checkAndDispatchComplianceNotifications,
  getPendingComplianceSummary,
} from "../lib/notifications";

const router = Router();

// GET /api/notifications
router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user!;

    try {
      await checkAndDispatchComplianceNotifications();
    } catch (e) {
      console.error("Auto compliance check error:", e);
    }

    const notifications = await db.notification.findMany({
      where: { userId: user.id },
      orderBy: { sentAt: "desc" },
      take: 25,
    });

    const unreadCount = await db.notification.count({
      where: { userId: user.id, isRead: false },
    });

    res.json({
      notifications,
      unreadCount,
    });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

// PATCH /api/notifications
router.patch("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { id, markAllRead } = req.body;

    if (markAllRead) {
      await db.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
      res.json({ success: true, message: "All notifications marked as read." });
      return;
    }

    if (id) {
      await db.notification.updateMany({
        where: { id, userId: user.id },
        data: { isRead: true },
      });
      res.json({ success: true, message: "Notification marked as read." });
      return;
    }

    res.status(400).json({ error: "Missing id or markAllRead" });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to update notification" });
  }
});

// GET /api/notifications/zapier/pending
router.get("/zapier/pending", async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const headerSecret = req.headers["x-cron-secret"];
    const cronSecret = process.env.CRON_SECRET?.trim();
    const hasValidCronSecret = Boolean(
      cronSecret &&
        (authHeader === `Bearer ${cronSecret}` || headerSecret === cronSecret)
    );

    if (!hasValidCronSecret) {
      const user = await getAuthUser(req);
      if (!user || (user.role !== "admin" && user.role !== "mentor")) {
        res.status(401).json({ error: "Unauthorized: Staff login or valid CRON_SECRET required" });
        return;
      }
    }

    const summary = await getPendingComplianceSummary();
    res.json({ success: true, ...summary });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to fetch pending reminder summary" });
  }
});

// POST /api/notifications/dispatch
router.post("/dispatch", requireStaff, async (_req: Request, res: Response) => {
  try {
    const result = await checkAndDispatchComplianceNotifications({ force: true });
    res.json({
      message: "Compliance check executed and notifications dispatched successfully.",
      ...result,
    });
  } catch (error: any) {
    console.error("Dispatch notifications error:", error);
    res.status(500).json({ error: error.message || "Failed to dispatch notifications" });
  }
});

export default router;
