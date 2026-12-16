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
  discordUserId: string | null;
  discordUsername: string | null;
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
      discordUserId: true,
      discordUsername: true,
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
    discordUserId: user.discordUserId || null,
    discordUsername: user.discordUsername || null,
    mentorId: user.mentorId,
    isActive: user.isActive,
  };
}

export const PERMANENT_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || "admin@tracker.com"
)
  .toLowerCase()
  .trim();

export const PERMANENT_ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || "Gangwarji@123";

/**
 * Ensures the permanent administrator account exists, is active with admin role,
 * and always has its password synced to PERMANENT_ADMIN_PASSWORD.
 */
export async function ensurePermanentAdmin(): Promise<void> {
  const existing = await db.user.findUnique({
    where: { email: PERMANENT_ADMIN_EMAIL },
  });

  if (!existing) {
    const passwordHash = await hashPassword(PERMANENT_ADMIN_PASSWORD);
    await db.user.create({
      data: {
        name: "Program Director Admin",
        email: PERMANENT_ADMIN_EMAIL,
        passwordHash,
        role: "admin",
        isActive: true,
        timezone: "Asia/Kolkata",
      },
    });
    return;
  }

  const passwordMatches = existing.passwordHash
    ? await comparePassword(PERMANENT_ADMIN_PASSWORD, existing.passwordHash)
    : false;

  if (!passwordMatches || existing.role !== "admin" || !existing.isActive) {
    const passwordHash =
      passwordMatches && existing.passwordHash
        ? existing.passwordHash
        : await hashPassword(PERMANENT_ADMIN_PASSWORD);
    await db.user.update({
      where: { id: existing.id },
      data: {
        passwordHash,
        role: "admin",
        isActive: true,
      },
    });
  }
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
