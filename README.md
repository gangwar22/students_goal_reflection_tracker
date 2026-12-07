# ReflectAI - AI Weekly Goal Tracker & Reflection Platform

Cleanly separated **React (Vite + Tailwind CSS)** frontend and **Node.js (Express + Prisma + MongoDB)** backend for easy independent deployment.

---

## Project Structure

```
├── backend/          # Express + TypeScript + Prisma (MongoDB) API Server
│   ├── prisma/       # schema.prisma & seed.js
│   ├── src/
│   │   ├── lib/      # auth, db, ai-engine, analysis-service, notifications, cron
│   │   ├── routes/   # REST API endpoints (/api/auth, /api/weeks, /api/admin, etc.)
│   │   └── server.ts # Express entry point (default port 5000)
│   └── .env.example
│
├── frontend/         # Standalone React + Vite + React Router + Tailwind CSS
│   ├── public/       # _redirects (Netlify / Render SPA routing)
│   ├── vercel.json   # Vercel SPA rewrite rules
│   ├── src/
│   │   ├── lib/      # api.ts (VITE_API_URL + Bearer token client)
│   │   ├── components/
│   │   └── pages/    # Student Portal & Admin/Mentor Console
│   └── .env.example
```

---

## Local Development

### Option A: Run Both Together from Root
```bash
npm run dev
```
- **Frontend (React):** http://localhost:5173
- **Backend (Express):** http://localhost:5000

### Option B: Run Separately in Two Terminals

**Terminal 1 — Backend:**
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed   # Optional: seeds demo accounts
npm run dev
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## Deployment Guide

### 1. Create the frontend project on Vercel

Import this repository into Vercel and set:

- **Root Directory:** `frontend`
- **Framework:** Vite
- **Install Command:** `npm ci --include=dev`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

The initial Vercel build does not require the API to be live. Set `VITE_API_URL` to the Render service origin after the backend service has been created, then redeploy the frontend.

### 2. Deploy the API on Render

The root [`render.yaml`](./render.yaml) defines the backend service and `/health` check. Create a Render Blueprint from this repository and provide these values in Render's environment-variable UI:

- `DATABASE_URL` = MongoDB Atlas connection string for the production database
- `JWT_SECRET` = unique random value of at least 32 characters
- `FRONTEND_URL` = exact Vercel origin, for example `https://your-app.vercel.app`

The blueprint builds with `npm ci --include=dev && npm run build` and starts with `npm start`. Do not add a trailing slash to `FRONTEND_URL`. Add additional trusted frontend origins as a comma-separated list only when required.

Configure Atlas Network Access to allow the Render service's outbound IP addresses or private network. Do not expose the database to all IP addresses. Apply the Prisma schema to a new production database once, after checking the target:

```bash
cd backend
npm run prisma:push
```

Do not run either demo seed script against production data. The main seed resets collections and the demo seeds use public sample accounts; both scripts now refuse to run when `NODE_ENV=production`.

Create the first administrator after the schema is ready. Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and a unique `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters) as temporary Render environment variables, open the service shell, and run:

```bash
npm run prisma:bootstrap-admin
```

Then remove those three temporary variables from Render. The script refuses to run if an admin already exists or the email is already in use.

After Render creates the API hostname, set Vercel's `VITE_API_URL` to that origin and redeploy. Set Render's `FRONTEND_URL` to the final Vercel origin and redeploy the API. In Google Cloud Console, add this exact authorized redirect URI if Google sign-in is enabled:

```text
https://your-api.onrender.com/api/auth/google/callback
```

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Render; keep the secret only in the hosting provider's secret settings. Optional AI and email providers can be configured there too. Never commit `.env` files or put backend secrets in `VITE_*` variables, since frontend variables are public.

Production startup requires `DATABASE_URL`, `JWT_SECRET`, and `FRONTEND_URL`. The API refuses untrusted browser origins and reports unhealthy when MongoDB cannot be reached.
