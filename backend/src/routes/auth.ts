import crypto from "crypto";
import { Router, Request, Response } from "express";
import db from "../lib/db";
import {
  comparePassword,
  getAuthUser,
  getCookieOptions,
  hashPassword,
  signToken,
} from "../lib/auth";
import { sendEmailNotification } from "../lib/notifications";
import {
  inferBatchSchool,
  normalizeSchool,
  normalizeSchoolList,
  SCHOOL_META,
  SchoolCode,
} from "../lib/schools";

const router = Router();

async function findDefaultBatchForSchool(school: SchoolCode) {
  const batches = await db.batch.findMany({
    orderBy: [{ levelOrder: "asc" }, { startDate: "asc" }],
  });
  return (
    batches.find((b) => inferBatchSchool(b) === school) ||
    batches[0] ||
    null
  );
}

async function syncStudentSchoolSelection(
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    batchId: string | null;
    batch: { id: string; name: string; school?: string | null } | null;
    selectedSchool: string | null;
    allowedSchools: string[];
    requestedSchool: string | null;
  },
  inputSchool: SchoolCode | null
) {
  if (user.role !== "student") {
    return {
      selectedSchool: user.selectedSchool || null,
      allowedSchools:
        user.role === "admin" ? ["SOP", "SOF", "SOB"] : normalizeSchoolList(user.allowedSchools),
      requestedSchool: user.requestedSchool || null,
      batchId: user.batchId,
      batchName: user.batch?.name || null,
    };
  }

  const allowed = normalizeSchoolList(user.allowedSchools);
  const chosen = inputSchool || normalizeSchool(user.selectedSchool);

  if (!chosen) {
    return {
      selectedSchool: null,
      allowedSchools: allowed,
      requestedSchool: user.requestedSchool,
      batchId: user.batchId,
      batchName: user.batch?.name || null,
    };
  }

  const hasAccess = allowed.includes(chosen);
  let nextBatchId = user.batchId;
  let nextBatchName = user.batch?.name || null;
  const updateData: any = { selectedSchool: chosen };

  if (hasAccess) {
    updateData.requestedSchool = null;
    const currentBatchMatches =
      user.batch && inferBatchSchool({ ...user.batch, track: null }) === chosen;
    if (!currentBatchMatches) {
      const targetBatch = await findDefaultBatchForSchool(chosen);
      if (targetBatch && inferBatchSchool(targetBatch) === chosen) {
        nextBatchId = targetBatch.id;
        nextBatchName = targetBatch.name;
        updateData.batchId = targetBatch.id;
        await db.courseEnrollment.upsert({
          where: { userId_batchId: { userId: user.id, batchId: targetBatch.id } },
          update: {},
          create: { userId: user.id, batchId: targetBatch.id, status: "active" },
        });
      }
    }
  } else {
    updateData.requestedSchool = chosen;
    if (user.requestedSchool !== chosen) {
      const admins = await db.user.findMany({
        where: { role: "admin", isActive: true },
        select: { id: true },
      });
      if (admins.length > 0) {
        await db.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            title: `School Access Request: ${chosen}`,
            type: "info",
            content: `${user.name} (${user.email}) selected ${chosen} (${SCHOOL_META[chosen].name}) and requested class access.`,
            link: "/admin/users",
            isRead: false,
          })),
        });
      }
    }
  }

  await db.user.update({ where: { id: user.id }, data: updateData });

  return {
    selectedSchool: chosen,
    allowedSchools: allowed,
    requestedSchool: hasAccess ? null : chosen,
    batchId: nextBatchId,
    batchName: nextBatchName,
  };
}

function getFrontendUrl(req?: Request, stateFrontendUrl?: string) {
  const configured = process.env.FRONTEND_URL?.replace(/\/$/, "");
  const isConfiguredLocal =
    configured && /^http:\/\/(?:localhost|127\.0\.0\.1)(?=:\d+|\/|$)/i.test(configured);
  const source = stateFrontendUrl || req?.get("origin") || req?.get("referer");
  if (source && (!configured || isConfiguredLocal)) {
    try {
      const url = new URL(source);
      if (
        url.protocol === "http:" &&
        (url.hostname === "localhost" || url.hostname === "127.0.0.1")
      ) {
        return url.origin;
      }
    } catch {
      // Ignore malformed request metadata and use the local development fallback.
    }
  }

  if (configured) return configured;
  return "http://localhost:5173";
}

function getBackendUrl(req: Request) {
  const host = req.get("host") || `localhost:${process.env.PORT || 5000}`;
  const proto = (req.headers["x-forwarded-proto"] as string)?.split(",")[0]?.trim() || req.protocol || "http";
  const configured = process.env.BACKEND_URL?.replace(/\/$/, "");

  if (configured) {
    const isConfiguredLocal = configured.includes("localhost") || configured.includes("127.0.0.1");
    const isRequestLocal = host.includes("localhost") || host.includes("127.0.0.1");
    if (!isConfiguredLocal || isRequestLocal) {
      return configured;
    }
  }
  return `${proto}://${host}`;
}

function getGoogleRedirectUri(req: Request) {
  const configured = process.env.GOOGLE_REDIRECT_URI?.trim();
  const redirectUri = configured || `${getBackendUrl(req)}/api/auth/google/callback`;
  return redirectUri.replace(
    /^http:\/\/localhost(?=:\d+(?:[/?#]|$)|[/?#]|$)/i,
    "http://127.0.0.1"
  );
}

// POST /api/auth/login
router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password, school } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await db.user.findUnique({
      where: { email: cleanEmail },
      include: { batch: true },
    });

    if (!user) {
      res.status(404).json({
        error: `No account exists with email "${cleanEmail}". Please register first.`,
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: "Your account is deactivated. Please contact program administration.",
      });
      return;
    }

    if (!user.passwordHash) {
      res.status(400).json({
        error: "This account was registered using Google. Please click 'Continue with Google' to sign in.",
      });
      return;
    }

    const isValid = await comparePassword(password, user.passwordHash);
    if (!isValid) {
      res.status(401).json({ error: "Incorrect password. Please verify and try again." });
      return;
    }

    const inputSchool = normalizeSchool(school);
    if (user.role === "student" && !inputSchool && !user.selectedSchool) {
      res.status(400).json({ error: "Please select your school (SOP, SOF, or SOB) before signing in." });
      return;
    }

    const schoolState = await syncStudentSchoolSelection(user, inputSchool);

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role as "student" | "admin" | "mentor",
      name: user.name,
    });

    res.cookie("token", token, getCookieOptions());
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        batchId: schoolState.batchId,
        batchName: schoolState.batchName,
        selectedSchool: schoolState.selectedSchool,
        allowedSchools: schoolState.allowedSchools,
        requestedSchool: schoolState.requestedSchool,
        timezone: user.timezone,
      },
      token,
    });
  } catch (error: any) {
    console.error("Login error:", error);
    res.status(500).json({ error: error.message || "Login failed" });
  }
});

// POST /api/auth/register
router.post("/register", async (req: Request, res: Response) => {
  try {
    const { name, email, password, batchId, school } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ error: "Name, email, and password are required" });
      return;
    }

    const selectedSchool = normalizeSchool(school) || "SOP";

    const cleanEmail = String(email).toLowerCase().trim();
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail)) {
      res.status(400).json({ error: "Please provide a valid, real email address." });
      return;
    }

    if (String(password).length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" });
      return;
    }

    const existing = await db.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      res.status(409).json({
        error: `An account with email "${cleanEmail}" already exists. Please sign in instead.`,
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    let assignedBatchId = batchId || null;
    if (!assignedBatchId) {
      const defaultBatch = await findDefaultBatchForSchool(selectedSchool);
      if (defaultBatch) assignedBatchId = defaultBatch.id;
    }

    const user = await db.user.create({
      data: {
        name: String(name).trim(),
        email: cleanEmail,
        passwordHash,
        role: "student",
        batchId: assignedBatchId,
        selectedSchool,
        allowedSchools: [selectedSchool],
        timezone: "Asia/Kolkata",
      },
    });

    if (assignedBatchId) {
      await db.courseEnrollment.create({
        data: {
          userId: user.id,
          batchId: assignedBatchId,
          status: "active",
        },
      });
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      role: "student",
      name: user.name,
    });

    res.cookie("token", token, getCookieOptions());
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        batchId: user.batchId,
        selectedSchool: user.selectedSchool,
        allowedSchools: user.allowedSchools,
        timezone: user.timezone,
      },
      token,
    });
  } catch (error: any) {
    console.error("Register error:", error);
    res.status(500).json({ error: error.message || "Registration failed" });
  }
});

// GET /api/auth/me
router.get("/me", async (req: Request, res: Response) => {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      res.status(401).json({ user: null });
      return;
    }
    res.json({ user });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/auth/me
router.patch("/me", async (req: Request, res: Response) => {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { name, timezone, remindersEnabled, currentPassword, newPassword } = req.body;
    const updateData: any = {};

    if (typeof name === "string" && name.trim().length >= 2) {
      updateData.name = name.trim();
    }
    if (typeof timezone === "string" && timezone.trim()) {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: timezone.trim() });
        updateData.timezone = timezone.trim();
      } catch {
        res.status(400).json({ error: "Invalid timezone identifier" });
        return;
      }
    }
    if (typeof remindersEnabled === "boolean") {
      updateData.remindersEnabled = remindersEnabled;
    }

    if (newPassword) {
      if (String(newPassword).length < 6) {
        res.status(400).json({ error: "New password must be at least 6 characters" });
        return;
      }
      const dbUser = await db.user.findUnique({ where: { id: user.id } });
      if (dbUser?.passwordHash) {
        if (!currentPassword) {
          res.status(400).json({ error: "Current password is required to set a new password" });
          return;
        }
        const ok = await comparePassword(currentPassword, dbUser.passwordHash);
        if (!ok) {
          res.status(401).json({ error: "Current password is incorrect" });
          return;
        }
      }
      updateData.passwordHash = await hashPassword(newPassword);
    }

    const updated = await db.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        batchId: true,
        batch: { select: { name: true } },
        selectedSchool: true,
        allowedSchools: true,
        requestedSchool: true,
        requestedRole: true,
        timezone: true,
        remindersEnabled: true,
        isActive: true,
      },
    });

    res.json({
      success: true,
      message: "Profile updated successfully",
      user: {
        ...updated,
        batchName: updated.batch?.name || null,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Update failed" });
  }
});

// POST /api/auth/me (Logout) & POST /api/auth/logout
router.post("/me", (_req: Request, res: Response) => {
  const { maxAge: _maxAge, ...clearOpts } = getCookieOptions();
  res.clearCookie("token", clearOpts);
  res.json({ success: true, message: "Logged out" });
});

router.post("/logout", (_req: Request, res: Response) => {
  const { maxAge: _maxAge, ...clearOpts } = getCookieOptions();
  res.clearCookie("token", clearOpts);
  res.json({ success: true, message: "Logged out" });
});

// POST /api/auth/forgot
router.post("/forgot", async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: "Email is required" });
      return;
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const user = await db.user.findUnique({ where: { email: cleanEmail } });

    let resetToken: string | undefined;

    if (user && user.isActive) {
      resetToken = crypto.randomBytes(20).toString("hex");
      const expires = new Date(Date.now() + 60 * 60 * 1000);

      await db.user.update({
        where: { id: user.id },
        data: {
          resetToken,
          resetTokenExpires: expires,
        },
      });

      const frontendUrl = getFrontendUrl();
      const resetLink = `${frontendUrl}/forgot-password?token=${resetToken}&email=${encodeURIComponent(cleanEmail)}`;

      await sendEmailNotification(
        cleanEmail,
        "ReflectAI: Password Reset Request",
        `<p>Hi ${user.name},</p><p>Click to reset your password: <a href="${resetLink}">${resetLink}</a> (expires in 1 hour).</p>`
      );
    }

    res.json({
      success: true,
      message: "If an account exists with this email, password reset instructions have been generated.",
      demoToken:
        process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY && resetToken
          ? resetToken
          : undefined,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/reset
router.post("/reset", async (req: Request, res: Response) => {
  try {
    const { email, token, newPassword } = req.body;

    if (!email || !token || !newPassword) {
      res.status(400).json({ error: "Email, reset token, and new password are required" });
      return;
    }

    if (String(newPassword).length < 6) {
      res.status(400).json({ error: "New password must be at least 6 characters" });
      return;
    }

    const user = await db.user.findUnique({
      where: { email: String(email).toLowerCase().trim() },
    });

    if (
      !user ||
      !user.resetToken ||
      user.resetToken !== String(token).trim() ||
      !user.resetTokenExpires ||
      user.resetTokenExpires.getTime() < Date.now()
    ) {
      res.status(400).json({ error: "Invalid or expired password reset token" });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    await db.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpires: null,
      },
    });

    res.json({
      success: true,
      message: "Password reset successfully. You can now sign in with your new password.",
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Reset failed" });
  }
});

// GET /api/auth/google/status
router.get("/google/status", (req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  res.json({
    configured: Boolean(clientId && clientSecret),
    redirectUri: getGoogleRedirectUri(req),
  });
});

// GET /api/auth/google
router.get("/google", (req: Request, res: Response) => {
  const mode = (req.query.mode as string) || "login";
  const school = normalizeSchool(req.query.school as string | undefined);
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = getGoogleRedirectUri(req);

  if (!clientId || !clientSecret) {
    res.status(400).json({
      configured: false,
      message:
        "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured in .env to enable Google OAuth consent screen.",
    });
    return;
  }

  const statePayload = JSON.stringify({
    mode,
    school: school || "SOP",
    frontendUrl: getFrontendUrl(req),
  });

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("prompt", "select_account");
  googleAuthUrl.searchParams.set("state", statePayload);

  if (req.query.format === "json") {
    res.json({ configured: true, url: googleAuthUrl.toString() });
    return;
  }

  res.redirect(googleAuthUrl.toString());
});

// Shared helper: logs in existing Google user or auto-creates a new Student in MongoDB
async function findOrCreateGoogleUser(params: {
  email: string;
  name: string;
  googleId?: string;
  avatar?: string;
  school?: SchoolCode | null;
}) {
  const { email, name, googleId, avatar, school } = params;
  const existingUser = await db.user.findUnique({
    where: { email },
    include: { batch: true },
  });

  if (existingUser) {
    if (!existingUser.isActive) {
      return { ok: false as const, error: "Your account is deactivated. Please contact program administration.", status: 403 };
    }
    if (googleId || avatar) {
      await db.user.update({
        where: { id: existingUser.id },
        data: {
          googleId: googleId || existingUser.googleId,
          avatar: avatar || existingUser.avatar,
        },
      });
    }
    const schoolState = await syncStudentSchoolSelection(existingUser, school || null);
    return { ok: true as const, user: existingUser, schoolState, isNew: false };
  }

  const chosenSchool: SchoolCode = school || "SOP";
  const defaultBatch = await findDefaultBatchForSchool(chosenSchool);

  const newUser = await db.user.create({
    data: {
      name: name || email.split("@")[0],
      email,
      googleId,
      avatar,
      role: "student",
      batchId: defaultBatch?.id || null,
      selectedSchool: chosenSchool,
      allowedSchools: [chosenSchool],
      timezone: "Asia/Kolkata",
    },
    include: { batch: true },
  });

  if (defaultBatch) {
    await db.courseEnrollment.create({
      data: {
        userId: newUser.id,
        batchId: defaultBatch.id,
        status: "active",
      },
    });
  }

  return {
    ok: true as const,
    user: newUser,
    schoolState: {
      selectedSchool: chosenSchool,
      allowedSchools: [chosenSchool],
      requestedSchool: null,
      batchId: newUser.batchId,
      batchName: newUser.batch?.name || null,
    },
    isNew: true,
  };
}

// POST /api/auth/google
router.post("/google", async (req: Request, res: Response) => {
  try {
    const { credential, school } = req.body;
    const requestedSchool = normalizeSchool(school);

    let email = "";
    let name = "";
    let googleId: string | undefined;
    let avatar: string | undefined;

<<<<<<< HEAD
    if (!credential) {
      res.status(400).json({ error: "A verified Google credential is required." });
=======
    if (credential) {
      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`);
      if (!verifyRes.ok) {
        res.status(401).json({ error: "Google verification failed. Invalid Google ID token." });
        return;
      }
      const googleData: any = await verifyRes.json();
      if (googleData.email_verified === false || googleData.email_verified === "false") {
        res.status(401).json({ error: "Google email is not verified." });
        return;
      }
      const expectedClientId = process.env.GOOGLE_CLIENT_ID?.trim();
      if (expectedClientId && googleData.aud && googleData.aud !== expectedClientId) {
        res.status(401).json({ error: "Google token audience mismatch." });
        return;
      }
      email = (googleData.email || "").toLowerCase().trim();
      name = googleData.name || googleData.given_name || email.split("@")[0];
      googleId = googleData.sub;
      avatar = googleData.picture;
    } else if (directEmail) {
      const oauthConfigured = Boolean(
        process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
      );
      const allowDemoBypass =
        process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_GOOGLE_BYPASS === "true";
      if (oauthConfigured || !allowDemoBypass) {
        res.status(403).json({
          error: "Direct email sign-in is disabled. Please sign in with email/password or Google OAuth.",
        });
        return;
      }
      email = String(directEmail).toLowerCase().trim();
      name = directName?.trim() || email.split("@")[0];
      const existing = await db.user.findUnique({ where: { email }, select: { role: true } });
      if (existing && existing.role !== "student") {
        res.status(403).json({
          error: "Staff accounts must sign in with password or configured Google OAuth.",
        });
        return;
      }
    } else {
      res.status(400).json({ error: "Google credentials or email are required." });
>>>>>>> 5a6d525 (Add the changes in admin dashbaord mentor dashboard)
      return;
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential))}`
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: "Google verification failed. Invalid Google ID token." });
      return;
    }
    const googleData: any = await verifyRes.json();
    if (googleData.email_verified === false || googleData.email_verified === "false") {
      res.status(401).json({ error: "Google email is not verified." });
      return;
    }
    const expectedClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!expectedClientId || googleData.aud !== expectedClientId) {
      res.status(401).json({ error: "Google token audience mismatch." });
      return;
    }
    email = (googleData.email || "").toLowerCase().trim();
    name = googleData.name || googleData.given_name || email.split("@")[0];
    googleId = googleData.sub;
    avatar = googleData.picture;

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!email || !emailRegex.test(email)) {
      res.status(400).json({ error: "A valid email address is required." });
      return;
    }

    const outcome = await findOrCreateGoogleUser({
      email,
      name,
      googleId,
      avatar,
      school: requestedSchool,
    });
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const { user, schoolState, isNew } = outcome;
    const token = signToken({
      userId: user.id,
      email: user.email,
      role: user.role as "student" | "admin" | "mentor",
      name: user.name,
    });

    const destination = user.role === "admin" || user.role === "mentor" ? "/admin" : "/app";

    res.cookie("token", token, getCookieOptions());
    res.json({
      success: true,
      newUser: isNew,
      token,
      message: isNew
        ? "Student account created and signed in with Google."
        : "Signed in with Google successfully.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        batchId: schoolState.batchId,
        batchName: schoolState.batchName,
        selectedSchool: schoolState.selectedSchool,
        allowedSchools: schoolState.allowedSchools,
        requestedSchool: schoolState.requestedSchool,
      },
      redirect: destination,
    });
  } catch (error: any) {
    console.error("Google auth error:", error);
    res.status(500).json({ error: error.message || "Authentication failed." });
  }
});

// GET /api/auth/google/callback
router.get("/google/callback", async (req: Request, res: Response) => {
  const code = req.query.code as string | undefined;
  const oauthError = req.query.error as string | undefined;
  const rawState = (req.query.state as string) || "";
  const redirectUri = getGoogleRedirectUri(req);
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  let stateSchool: SchoolCode | null = null;
  let stateFrontendUrl: string | undefined;
  try {
    if (rawState.startsWith("{")) {
      const parsed = JSON.parse(rawState);
      stateSchool = normalizeSchool(parsed.school);
      stateFrontendUrl = parsed.frontendUrl;
    }
  } catch {}
  const frontendUrl = getFrontendUrl(undefined, stateFrontendUrl);

  if (oauthError) {
    console.error("Google OAuth callback returned error:", oauthError);
    res.redirect(`${frontendUrl}/login?error=google_code_missing`);
    return;
  }

  if (!code) {
    res.redirect(`${frontendUrl}/login?error=google_code_missing`);
    return;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId || "",
        client_secret: clientSecret || "",
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text().catch(() => "");
      console.error("Google token exchange failed:", tokenRes.status, errBody, "redirectUri=", redirectUri);
      res.redirect(`${frontendUrl}/login?error=google_token_failed`);
      return;
    }

    const tokenData: any = await tokenRes.json();
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      res.redirect(`${frontendUrl}/login?error=google_profile_failed`);
      return;
    }

    const googleUser: any = await userRes.json();
    const email = (googleUser.email || "").toLowerCase().trim();
    const name = googleUser.name || googleUser.given_name || email.split("@")[0];
    const googleId = googleUser.sub;
    const avatar = googleUser.picture;

    if (!email) {
      res.redirect(`${frontendUrl}/login?error=google_profile_failed`);
      return;
    }

    const outcome = await findOrCreateGoogleUser({
      email,
      name,
      googleId,
      avatar,
      school: stateSchool,
    });
    if (!outcome.ok) {
      res.redirect(`${frontendUrl}/login?error=account_deactivated`);
      return;
    }

    const { user: targetUser } = outcome;

    const token = signToken({
      userId: targetUser.id,
      email: targetUser.email,
      role: targetUser.role as "student" | "admin" | "mentor",
      name: targetUser.name,
    });

    const destination =
      targetUser.role === "admin" || targetUser.role === "mentor" ? "/admin" : "/app";

    res.cookie("token", token, getCookieOptions());
    res.redirect(
      `${frontendUrl}/auth/callback?token=${encodeURIComponent(token)}&redirect=${encodeURIComponent(destination)}`
    );
  } catch (err) {
    console.error("Google callback error:", err);
    res.redirect(`${frontendUrl}/login?error=auth_internal`);
  }
});

export default router;
