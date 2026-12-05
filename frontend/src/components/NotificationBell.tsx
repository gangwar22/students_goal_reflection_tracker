import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  AlertTriangle,
  AlertCircle,
  Clock,
  Sparkles,
  ExternalLink,
  Check,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface NotificationItem {
  id: string;
  title?: string | null;
  content: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  sentAt: string;
}

interface NotificationBellProps {
  isDarkSidebar?: boolean;
  align?: "left" | "right";
}

export default function NotificationBell({
  isDarkSidebar = false,
  align = "right",
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await apiFetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 45000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkAsRead = async (id?: string) => {
    try {
      if (id) {
        await apiFetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } else {
        await apiFetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markAllRead: true }),
        });
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch {}
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => {
          setOpen(!open);
          if (!open) fetchNotifications();
        }}
        className={`relative p-2 rounded-xl transition ${
          isDarkSidebar
            ? "text-slate-300 hover:text-white hover:bg-slate-800"
            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
        }`}
        title="Notifications & Reminders"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white font-bold text-[10px] flex items-center justify-center rounded-full animate-pulse shadow-sm">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`fixed left-3 right-3 top-[4.25rem] sm:left-auto sm:right-4 sm:w-96 md:absolute md:top-full md:mt-2 md:w-96 ${
            align === "left"
              ? "md:left-0 md:right-auto"
              : "md:left-auto md:right-0"
          } max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden text-slate-800 duration-100`}
        >
          <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center space-x-2 min-w-0">
              <span className="font-bold text-sm text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-700 shrink-0">
                  {unreadCount} unread
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                onClick={() => handleMarkAsRead()}
                className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center shrink-0"
              >
                <Check className="w-3.5 h-3.5 mr-1" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[min(24rem,calc(100vh-10rem))] overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p>No notifications or reminders yet.</p>
              </div>
            ) : (
              notifications.map((item) => {
                const isAlert = item.type === "alert";
                const isWarning = item.type === "warning";
                const isReminder = item.type === "reminder";

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 transition text-left space-y-1.5 ${
                      !item.isRead ? "bg-blue-50/40" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center space-x-1.5">
                        {isAlert ? (
                          <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 border border-rose-200">
                            <AlertCircle className="w-3 h-3 mr-1" />
                            Missed Goals
                          </span>
                        ) : isWarning ? (
                          <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3 mr-1" />
                            Inactivity Alert
                          </span>
                        ) : isReminder ? (
                          <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 border border-blue-200">
                            <Clock className="w-3 h-3 mr-1" />
                            Reminder
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 border border-purple-200">
                            <Sparkles className="w-3 h-3 mr-1" />
                            Update
                          </span>
                        )}
                        {!item.isRead && <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>}
                      </div>

                      <span className="text-[10px] text-slate-400">
                        {new Date(item.sentAt).toLocaleDateString([], { month: "short", day: "numeric" })}
                      </span>
                    </div>

                    {item.title && (
                      <h4 className="text-xs font-bold text-slate-900 leading-tight break-words">{item.title}</h4>
                    )}

                    <p className="text-xs text-slate-600 leading-relaxed break-words">{item.content}</p>

                    <div className="flex items-center justify-between pt-1">
                      {item.link ? (
                        <Link
                          to={item.link}
                          onClick={() => {
                            handleMarkAsRead(item.id);
                            setOpen(false);
                          }}
                          className="inline-flex items-center text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                        >
                          View Details
                          <ExternalLink className="w-3 h-3 ml-1" />
                        </Link>
                      ) : (
                        <span></span>
                      )}

                      {!item.isRead && (
                        <button
                          onClick={() => handleMarkAsRead(item.id)}
                          className="text-[10px] text-slate-400 hover:text-slate-600"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
