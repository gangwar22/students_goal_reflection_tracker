import db from "./db";

export type ZapierReminderEvent =
  | "daily_reminder"
  | "weekly_reminder"
  | "staff_missing_summary"
  | "manual_nudge"
  | "website_notification"
  | "report_ready"
  | "monthly_goal_assigned"
  | "dispute_resolved"
  | "mentor_comment"
  | "access_update"
  | "course_update"
  | "zapier_test";

export interface ZapierWebhookPayload {
  event: ZapierReminderEvent;
  timestamp: string;
  recipientName: string;
  studentName?: string;
  recipientEmail: string;
  recipientRole: "student" | "mentor" | "admin";
  school?: string;
  discordUserId?: string | null;
  discordUsername?: string | null;
  discordMention?: string;
  discordMentions?: string[];
  title: string;
  subject: string;
  pendingTask?: string;
  dueDate?: string;
  message: string;
  discordMessage?: string;
  actionUrl: string;
  date?: string;
  weekStart?: string;
  meta?: Record<string, unknown>;
}

/** Builds a Discord mention tag (<@userId>) when numeric ID exists, falling back to @username or name. */
export function formatDiscordMention(user: {
  name?: string | null;
  discordUserId?: string | null;
  discordUsername?: string | null;
}): string {
  const cleanId = (user.discordUserId || "")
    .trim()
    .replace(/^<@!?/, "")
    .replace(/>$/, "");
  if (/^\d{17,20}$/.test(cleanId)) {
    return `<@${cleanId}>`;
  }
  const cleanUsername = (user.discordUsername || "").trim().replace(/^@+/, "");
  if (cleanUsername) {
    return `@${cleanUsername}`;
  }
  return user.name?.trim() || "Student";
}

function formatDiscordReminderMessage(payload: ZapierWebhookPayload): string {
  const schoolBadge = payload.school ? ` [${payload.school}]` : "";
  const dateLine = payload.date ? `\n**Date:** ${payload.date} (IST)` : "";

  if (payload.discordMentions && payload.discordMentions.length > 0) {
    const taggedList = payload.discordMentions
      .slice(0, 20)
      .map((entry) => `• ${entry}`)
      .join("\n");
    const extraCount =
      payload.discordMentions.length > 20
        ? `\n...and ${payload.discordMentions.length - 20} more student(s)`
        : "";
    return [
      `📢 **${payload.title}**${schoolBadge}${dateLine}`,
      payload.message,
      taggedList + extraCount,
      `👉 **Open:** ${payload.actionUrl}`,
    ].join("\n");
  }

  const mention =
    payload.discordMention ||
    formatDiscordMention({
      name: payload.studentName || payload.recipientName,
      discordUserId: payload.discordUserId,
      discordUsername: payload.discordUsername,
    });
  const handleNote = payload.discordUsername ? ` (@${payload.discordUsername.replace(/^@+/, "")})` : "";
  const taskLine = payload.pendingTask ? `\n**Task:** ${payload.pendingTask}` : "";
  const dueLine = payload.dueDate ? `\n**Due:** ${payload.dueDate}` : "";

  return [
    `🔔 **${payload.title}** — ${mention}`,
    `**User:** ${payload.studentName || payload.recipientName}${handleNote} (${payload.recipientEmail})${schoolBadge}${taskLine}${dueLine}`,
    payload.message,
    `👉 **Open:** ${payload.actionUrl}${dateLine}`,
  ].join("\n");
}

export interface ZapierConfig {
  enabled: boolean;
  webhookUrl: string;
  webhookSecret: string;
  source: "database" | "env" | "none";
}

/** Validates that a webhook URL is a proper HTTP or HTTPS endpoint. */
export function isValidWebhookUrl(rawUrl: string | null | undefined): boolean {
  const value = (rawUrl || "").trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Resolves effective Zapier configuration from SystemSetting with env fallback. */
export async function getZapierConfig(): Promise<ZapierConfig> {
  const envUrl = process.env.ZAPIER_WEBHOOK_URL?.trim() || "";
  const envSecret = process.env.ZAPIER_WEBHOOK_SECRET?.trim() || "";

  try {
    const settings = await db.systemSetting.findFirst({
      select: {
        zapierEnabled: true,
        zapierWebhookUrl: true,
        zapierWebhookSecret: true,
      },
    });

    const dbUrl = settings?.zapierWebhookUrl?.trim() || "";
    const dbSecret = settings?.zapierWebhookSecret?.trim() || "";

    if (dbUrl) {
      return {
        enabled: Boolean(settings?.zapierEnabled),
        webhookUrl: dbUrl,
        webhookSecret: dbSecret || envSecret,
        source: "database",
      };
    }

    if (envUrl) {
      return {
        enabled: settings?.zapierEnabled === false ? false : true,
        webhookUrl: envUrl,
        webhookSecret: envSecret,
        source: "env",
      };
    }
  } catch {
    if (envUrl) {
      return {
        enabled: true,
        webhookUrl: envUrl,
        webhookSecret: envSecret,
        source: "env",
      };
    }
  }

  return {
    enabled: false,
    webhookUrl: "",
    webhookSecret: "",
    source: "none",
  };
}

/**
 * Dispatches a structured JSON reminder event to a Zapier Catch Hook.
 * Never throws so reminder DB/email delivery continues smoothly if Zapier is unreachable.
 */
export async function sendZapierWebhookEvent(
  payload: ZapierWebhookPayload,
  overrideConfig?: Partial<ZapierConfig>
): Promise<{ ok: boolean; status?: number; skipped?: boolean; error?: string }> {
  const needsDbLookup =
    overrideConfig?.enabled === undefined ||
    overrideConfig?.webhookUrl === undefined ||
    overrideConfig?.webhookSecret === undefined;
  const baseConfig = needsDbLookup ? await getZapierConfig() : null;
  const enabled = overrideConfig?.enabled ?? baseConfig?.enabled ?? false;
  const webhookUrl = (overrideConfig?.webhookUrl ?? baseConfig?.webhookUrl ?? "").trim();
  const webhookSecret = (overrideConfig?.webhookSecret ?? baseConfig?.webhookSecret ?? "").trim();

  if (!enabled || !isValidWebhookUrl(webhookUrl)) {
    return { ok: false, skipped: true, error: "Zapier webhook is disabled or not configured." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "X-ReflectAI-Event": payload.event,
    };
    if (webhookSecret) {
      headers["X-ReflectAI-Webhook-Secret"] = webhookSecret;
    }

    const enrichedPayload: ZapierWebhookPayload = {
      ...payload,
      studentName: payload.studentName || payload.recipientName,
      discordMessage: payload.discordMessage || formatDiscordReminderMessage(payload),
    };

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(enrichedPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `Zapier returned HTTP ${response.status}`,
      };
    }
    return { ok: true, status: response.status };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.name === "AbortError" ? "Zapier webhook timed out after 8s" : err?.message || "Webhook request failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}
