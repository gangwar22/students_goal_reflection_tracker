import type { Request } from "express";

export const DEFAULT_PROD_FRONTEND_URL =
  "https://studentsgoalreflectiontracker-5k9v-eight.vercel.app";

const DEFAULT_PROJECT_ORIGINS = [
  DEFAULT_PROD_FRONTEND_URL,
  "https://studentsgoalreflectiontracker-*.vercel.app",
  "https://students-goal-reflection-tracker*.vercel.app",
];

const LOCAL_DEV_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:3000",
];

/** Normalizes an origin string by trimming whitespace and trailing slashes. */
export function normalizeOrigin(origin: string): string {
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

function isLocalhostOrigin(origin: string): boolean {
  return (
    /^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin)
  );
}

/**
 * Checks whether an HTTP origin is permitted by configured FRONTEND_URL / CORS_ORIGINS,
 * this app's known production Vercel origins, or localhost dev origins.
 */
export function isOriginAllowed(origin: string): boolean {
  const isProduction = process.env.NODE_ENV === "production";
  const allowLocalhostCors = !isProduction || process.env.ALLOW_LOCALHOST_CORS !== "false";

  const allowedOrigins = Array.from(
    new Set([
      ...parseOriginEntries(process.env.FRONTEND_URL),
      ...parseOriginEntries(process.env.CORS_ORIGINS),
      ...DEFAULT_PROJECT_ORIGINS,
      ...(isProduction ? [] : LOCAL_DEV_ORIGINS),
    ])
  );

  const normalized = normalizeOrigin(origin);
  if (allowedOrigins.some((pattern) => matchesOriginPattern(normalized, pattern))) {
    return true;
  }
  return allowLocalhostCors && isLocalhostOrigin(normalized);
}

/**
 * Resolves the safe frontend base URL for OAuth redirects and password-reset emails,
 * preferring the caller's validated origin before falling back to environment/default URLs.
 */
export function resolveFrontendUrl(req?: Request, stateFrontendUrl?: string): string {
  const configuredList = parseOriginEntries(process.env.FRONTEND_URL).filter(
    (entry) => !entry.includes("*")
  );
  const isHostedRuntime =
    process.env.NODE_ENV === "production" || process.env.RENDER === "true";

  const source = stateFrontendUrl || req?.get("origin") || req?.get("referer");
  if (source) {
    try {
      const origin = normalizeOrigin(new URL(source).origin);
      if (isOriginAllowed(origin)) {
        return origin;
      }
    } catch {
      // Ignore malformed request metadata
    }
  }

  const nonLocalConfigured = configuredList.find((url) => !isLocalhostOrigin(url));
  if (nonLocalConfigured) return nonLocalConfigured;

  if (!isHostedRuntime && configuredList[0]) {
    return configuredList[0];
  }

  return isHostedRuntime ? DEFAULT_PROD_FRONTEND_URL : "http://localhost:5173";
}
