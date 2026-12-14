import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import db from "./db";

const configuredJwtSecret = process.env.JWT_SECRET?.trim();
if (process.env.NODE_ENV === "production" && !configuredJwtSecret) {
  throw new Error("JWT_SECRET must be configured in production.");
}
if (
  process.env.NODE_ENV === "production" &&
  configuredJwtSecret &&
  configuredJwtSecret.length < 32
) {
  throw new Error("JWT_SECRET must be at least 32 characters in production.");
}

const JWT_SECRET =
  configuredJwtSecret || "ai-weekly-goal-tracker-secret-key-super-secure-2026";

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
  console.warn(
    "[security] JWT_SECRET is not set in production; using default fallback secret. Set JWT_SECRET in your environment."
  );
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: "student" | "admin" | "mentor";
  name: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  batchId: string | null;
  batchName: string | null;
  batchSchool: string | null;
  selectedSchool: string | null;
  allowedSchools: string[];
  requestedSchool: string | null;
  requestedRole: string | null;
  timezone: string;
  remindersEnabled: boolean;
  mentorId: string | null;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function getCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "none" : "lax") as "none" | "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7 * 1000, // 7 days in ms
  };
}

/**
 * Extracts and verifies the authenticated user from Express Request (Authorization Bearer header or cookie)
 */
export async function getAuthUser(req: Request): Promise<AuthUser | null> {
  let token: string | undefined;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) return null;

  const payload = verifyToken(token);
  if (!payload) return null;

  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      batchId: true,
      batch: { select: { id: true, name: true, school: true } },
      selectedSchool: true,
      allowedSchools: true,
      requestedSchool: true,
      requestedRole: true,
      timezone: true,
      remindersEnabled: true,
      mentorId: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    batchId: user.batchId,
    batchName: user.batch?.name || null,
    batchSchool: user.batch?.school || null,
    selectedSchool: user.selectedSchool || null,
    allowedSchools: Array.isArray(user.allowedSchools) ? user.allowedSchools : [],
    requestedSchool: user.requestedSchool || null,
    requestedRole: user.requestedRole || null,
    timezone: user.timezone,
    remindersEnabled: user.remindersEnabled,
    mentorId: user.mentorId,
    isActive: user.isActive,
  };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    req.user = user;
    next();
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Authentication check failed" });
  }
}

export async function requireStaff(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await getAuthUser(req);
    if (!user || (user.role !== "admin" && user.role !== "mentor")) {
      res.status(403).json({ error: "Forbidden: Admin or Mentor access required" });
      return;
    }
    req.user = user;
    next();
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Authorization check failed" });
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await getAuthUser(req);
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Forbidden: Admin access required" });
      return;
    }
    req.user = user;
    next();
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Authorization check failed" });
  }
}
