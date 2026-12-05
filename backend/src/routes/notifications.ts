import { Router, Request, Response } from "express";
import db from "../lib/db";
import { requireAuth, requireStaff } from "../lib/auth";
import { checkAndDispatchComplianceNotifications } from "../lib/notifications";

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
