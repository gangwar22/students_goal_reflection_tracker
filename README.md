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

### 1. Deploy Backend (Render / Railway / Fly.io / VPS)
- **Root Directory:** `backend`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Environment Variables:**
  - `DATABASE_URL` = Your MongoDB Atlas connection string
  - `JWT_SECRET` = Strong random secret
  - `NODE_ENV` = `production`
  - `FRONTEND_URL` = Your deployed React URL (e.g. `https://reflectai.vercel.app`)
  - `BACKEND_URL` = Your deployed Backend URL (e.g. `https://reflectai-api.onrender.com`)
  - Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`

### 2. Deploy Frontend (Vercel / Netlify / Cloudflare Pages / Render Static)
- **Root Directory:** `frontend`
- **Build Command:** `npm install && npm run build`
- **Output Directory:** `dist`
- **Environment Variables:**
  - `VITE_API_URL` = Your deployed Backend URL (e.g. `https://reflectai-api.onrender.com`)
