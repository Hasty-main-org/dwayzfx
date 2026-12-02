# DWAYZ Forex Academy

**Learn • Grow • Excel** — *Learn Today, Lead Tomorrow.*

Phase 1 frontend foundation for **DWAYZ Forex Academy**, a Forex education platform built with React, TypeScript, Vite, and Tailwind CSS.

> **Official Vision:**
> *"To become a leading centre of excellence in forex education, empowering a new generation of knowledgeable, disciplined and confident traders who achieve financial independence through skill, patience and continuous learning."*

---

## Tech Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Icons:** Lucide React (`lucide-react`)
- **Routing:** Client-side History API routing (`/`, `/courses`, `/about`, `/resources`, `/blog`, `/contact`) with Vercel SPA fallback
- **Deployment Target:** Vercel (Static Site / Vite)

---

## Project Structure

```text
├── public/
│   ├── assets/aistudio/          # Brand logo, reference layout, and hero image assets
│   └── robots.txt                # Search crawler instructions
├── src/
│   ├── assets/images/            # Supporting editorial imagery bundled into dist/
│   ├── components/               # Reusable UI components
│   │   ├── BrandLogo.tsx
│   │   ├── CourseCard.tsx
│   │   ├── CourseDiagram.tsx
│   │   ├── CoursePreviewModal.tsx
│   │   ├── FeatureStrip.tsx
│   │   ├── Footer.tsx
│   │   ├── Header.tsx
│   │   ├── Hero.tsx
│   │   └── HomeSections.tsx
│   ├── data/
│   │   └── academyData.ts        # Brand constants, curriculum, resources, glossary, sample blog data
│   ├── pages/                    # Dedicated route views
│   │   ├── AboutPage.tsx
│   │   ├── BlogPage.tsx
│   │   ├── ContactPage.tsx
│   │   ├── CoursesPage.tsx
│   │   └── ResourcesPage.tsx
│   ├── App.tsx                   # Route management & lazy-loaded page views
│   ├── index.css                 # Tailwind theme tokens, typography & responsive utilities
│   ├── main.tsx                  # React entry point
│   └── types.ts                  # Shared TypeScript interfaces
├── .env.example                  # Environment variable template (Phase 1 + future Supabase)
├── .gitignore                    # Excludes node_modules, dist, .env*, .vercel
├── index.html                    # Entry HTML with fonts, favicon, and OpenGraph metadata
├── package.json                  # Scripts & dependencies
├── tsconfig.json                 # TypeScript configuration
├── vercel.json                   # Vercel SPA rewrites, security headers & cache rules
└── vite.config.ts                # Vite build & static asset copy plugin
```

---

## Local Development

### Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`

### Installation

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

The development server starts on `http://localhost:3000`.

### Type Check & Lint

```bash
npm run lint
```

### Production Build & Local Preview

```bash
npm run build
npm run start
```

The production bundle is output to `dist/`.

---

## Environment Variables

Phase 1 requires **no environment variables** to run or build.

Refer to `.env.example` for optional public configuration and future Phase 2 placeholders (such as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`). Never store private keys or service-role credentials in `VITE_*` variables or commit `.env` files to Git.

---

## Vercel Deployment Guide

Follow these steps to publish DWAYZ Forex Academy to Vercel and connect your custom domain:

### 1. Export or Download the Project

Download the project archive from your workspace (or clone it locally) and verify that `package.json`, `vercel.json`, `public/`, `src/`, `.gitignore`, and `.env.example` are all present in the root folder.

### 2. Create a GitHub Repository

1. Sign in to [GitHub](https://github.com) and click **New repository**.
2. Name the repository (for example, `dwayz-forex-academy`).
3. Choose **Private** or **Public**, leave initialization empty (no extra README/license if pushing an existing folder), and click **Create repository**.

### 3. Upload or Push the Project to GitHub

From the project root directory on your machine:

```bash
git init
git add .
git commit -m "Initial commit: DWAYZ Forex Academy Phase 1 frontend"
git branch -M main
git remote add origin https://github.com/<your-username>/dwayz-forex-academy.git
git push -u origin main
```

Verify on GitHub that `.env` and `node_modules/` are **not** uploaded (`.gitignore` excludes them automatically).

### 4. Import the Repository into Vercel

1. Sign in to [Vercel](https://vercel.com) (preferably using **Continue with GitHub**).
2. Click **Add New… → Project**.
3. Select your `dwayz-forex-academy` GitHub repository and click **Import**.
4. Confirm the detected project settings:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`

### 5. Configure Environment Variables (Optional / Future Phases)

1. Before clicking Deploy (or later under **Project → Settings → Environment Variables**), add any needed `VITE_*` variables listed in `.env.example`.
2. For Phase 1, no environment variables are required.
3. In Phase 2 (Supabase), add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production**, **Preview**, and **Development** environments, then redeploy.

### 6. Deploy

1. Click **Deploy**.
2. Vercel installs dependencies, runs `npm run build`, and publishes `dist/` globally.
3. Once complete, test your live `*.vercel.app` URL directly on `/`, `/courses`, `/about`, `/resources`, `/blog`, and `/contact`, including browser refreshes on nested routes.

### 7. Connect `DWAYZ.com` Later

1. Open your project in Vercel and go to **Settings → Domains**.
2. Enter `dwayz.com` (and optionally `www.dwayz.com`) and click **Add**.
3. Vercel will display the required DNS records for your domain registrar:
   - **Apex domain (`dwayz.com`):** Add an `A` record pointing `@` to `76.76.21.21` (or the IP shown in your Vercel dashboard).
   - **Subdomain (`www.dwayz.com`):** Add a `CNAME` record pointing `www` to `cname.vercel-dns.com` (or the target shown in your Vercel dashboard).
4. Wait for DNS propagation; Vercel automatically provisions and renews the SSL/TLS certificate via Let's Encrypt.
