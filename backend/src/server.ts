import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import db from "./lib/db";

import authRoutes from "./routes/auth";
import weeksRoutes from "./routes/weeks";
import weeklyGoalsRoutes from "./routes/weeklyGoals";
import dailyGoalsRoutes from "./routes/dailyGoals";
import reportsRoutes from "./routes/reports";
import goalScoresRoutes from "./routes/goalScores";
import learningsRoutes from "./routes/learnings";
import leaderboardRoutes from "./routes/leaderboard";
import notificationsRoutes from "./routes/notifications";
import mentorRoutes from "./routes/mentor";
import cronRoutes from "./routes/cron";
import adminRoutes from "./routes/admin";
import coursesRoutes from "./routes/courses";
import monthlyGoalsRoutes from "./routes/monthlyGoals";
import { startNotificationScheduler } from "./lib/notifications";

const app = express();
const PORT = Number(process.env.PORT || 5000);
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.FRONTEND_URL?.trim()) {
  throw new Error("FRONTEND_URL must be configured in production.");
}
if (isProduction && !process.env.DATABASE_URL?.trim()) {
  throw new Error("DATABASE_URL must be configured in production.");
}

// Required when deployed behind Render / Railway / Nginx reverse proxies for HTTPS & cookies
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

const authRateWindowMs = 10 * 60 * 1000;
const authRateMax = 60;
const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

function authRateLimiter(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = authRateBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    authRateBuckets.set(ip, { count: 1, resetAt: now + authRateWindowMs });
    next();
    return;
  }
  if (entry.count >= authRateMax) {
    res.status(429).json({ error: "Too many requests. Please wait a few minutes and try again." });
    return;
  }
  entry.count += 1;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of authRateBuckets.entries()) {
    if (entry.resetAt <= now) authRateBuckets.delete(ip);
  }
}, 5 * 60 * 1000).unref();

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function parseOriginEntries(raw: string | undefined): string[] {
  return (raw || "")
    .split(",")
    .map(normalizeOrigin)
    .filter((origin) => Boolean(origin) && origin !== "*");
}

function matchesOriginPattern(origin: string, pattern: string): boolean {
  if (origin === pattern) return true;
  if (!pattern.includes("*")) return false;
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+");
  return new RegExp(`^${escaped}$`).test(origin);
}

const allowedOrigins = Array.from(
  new Set([
    ...parseOriginEntries(process.env.FRONTEND_URL),
    ...parseOriginEntries(process.env.CORS_ORIGINS),
    ...(isProduction ? [] : ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]),
  ])
);

const allowLocalhostCors = !isProduction || process.env.ALLOW_LOCALHOST_CORS !== "false";

function isOriginAllowed(origin: string): boolean {
  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.some((pattern) => matchesOriginPattern(normalized, pattern))) {
    return true;
  }
  if (
    allowLocalhostCors &&
    (/^https?:\/\/localhost(:\d+)?$/.test(normalized) ||
      /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(normalized))
  ) {
    return true;
  }
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      console.warn(`[cors] Blocked origin: ${origin}. Add it to FRONTEND_URL or CORS_ORIGINS.`);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/health", async (_req: Request, res: Response) => {
  try {
    await db.$runCommandRaw({ ping: 1 });
    res.json({
      ok: true,
      service: "reflectai-backend",
      database: "mongodb-prisma-connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      ok: false,
      service: "reflectai-backend",
      database: "disconnected",
      error: err?.message || "MongoDB ping failed",
    });
  }
});

app.get("/", (_req: Request, res: Response) => {
  res.json({
    name: "ReflectAI Backend API (Express + Prisma + MongoDB)",
    status: "running",
    health: "/health",
  });
});

// API Routes
app.use("/api/auth/login", authRateLimiter);
app.use("/api/auth/register", authRateLimiter);
app.use("/api/auth/forgot", authRateLimiter);
app.use("/api/auth/reset", authRateLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/weeks", weeksRoutes);
app.use("/api/weekly-goals", weeklyGoalsRoutes);
app.use("/api/daily-goals", dailyGoalsRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/goal-scores", goalScoresRoutes);
app.use("/api/learnings", learningsRoutes);
app.use("/api/leaderboard", leaderboardRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/mentor", mentorRoutes);
app.use("/api/cron", cronRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/monthly-goals", monthlyGoalsRoutes);

// 404 handler for unknown routes
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global error handler (handles JSON syntax errors and unexpected exceptions cleanly)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }
  console.error("Unhandled Express error:", err);
  res.status(err?.status || 500).json({ error: err?.message || "Internal server error" });
});

const server = app.listen(PORT, "0.0.0.0", async () => {
  console.log(`ReflectAI Backend API (Express) listening on http://localhost:${PORT}`);
  if (process.env.NODE_ENV === "production" && !process.env.FRONTEND_URL) {
    console.warn("[config] FRONTEND_URL is not set; OAuth redirects and email links will fall back to localhost.");
  }
  try {
    await db.$connect();
    await db.$runCommandRaw({ ping: 1 });
    console.log("MongoDB Atlas connected via Prisma.");
    startNotificationScheduler();
  } catch (err: any) {
    console.error("MongoDB connection error on startup:", err?.message || err);
    if (isProduction) {
      server.close(() => process.exit(1));
    }
  }
});

async function shutdown() {
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
