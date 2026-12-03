# DWAYZ Forex Academy

**Learn • Grow • Excel** — *Learn Today, Lead Tomorrow.*

Phase 2 build for **DWAYZ Forex Academy**, a Forex education platform built with React, TypeScript, Vite, Tailwind CSS, UGX course tiers, WhatsApp community onboarding, and a floating AI FAQ assistant powered by Hugging Face Inference Providers.

> **Official Vision:**
> *"To become a leading centre of excellence in forex education, empowering a new generation of knowledgeable, disciplined and confident traders who achieve financial independence through skill, patience and continuous learning."*

---

## Tech Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Motion:** Framer Motion (`motion/react`) with user `prefers-reduced-motion` compliance
- **Quantitative & Topic ML:** TensorFlow.js (`@tensorflow/tfjs`) powering the interactive Risk & Expectancy Simulator and in-browser FAQ module matching
- **Icons:** Lucide React (`lucide-react`)
- **AI FAQ Backend:** Vercel Serverless Function (`/api/faq`) & local Express proxy (`server.ts`) calling Hugging Face Inference Providers (`https://router.huggingface.co/v1/chat/completions`)
- **Routing:** Client-side History API routing with public routes (`/`, `/courses`, `/about`, `/resources`, `/blog`, `/contact`, `/login`, `/signup`) and guarded LMS routes (`/pending-approval`, `/dashboard`, `/admin`) with Vercel SPA fallback
- **Auth & LMS Architecture:** Prepared for Supabase Authentication (`@supabase/supabase-js`), PostgreSQL, private Storage signed URLs, and Row Level Security (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- **Deployment Target:** Vercel (Vite SPA + `/api/faq` Serverless Function)

---

## Project Structure

```text
├── api/
│   └── faq.ts                    # Vercel Serverless Function endpoint for POST /api/faq
├── server/
│   └── faqHandler.ts             # Shared validation, Hugging Face router & verified FAQ fallback
├── server.ts                     # Local Express + Vite middleware dev/start server (port 3000)
├── public/
│   ├── assets/aistudio/          # Brand logo, reference layout, and hero image assets
│   └── robots.txt                # Search crawler instructions
├── src/
│   ├── assets/images/            # Supporting editorial imagery bundled into dist/
│   ├── lib/
│   │   └── supabaseConfig.ts     # Lazy Supabase client & PostgreSQL/Storage/RLS contracts
│   ├── contexts/
│   │   └── AuthContext.tsx       # Supabase Auth state, role & pending-approval workflow
│   ├── components/               # Reusable UI components & ProtectedRouteGate
│   │   ├── BrandLogo.tsx
│   │   ├── CourseCard.tsx
│   │   ├── CourseDiagram.tsx
│   │   ├── CoursePreviewModal.tsx
│   │   ├── FaqAssistant.tsx
│   │   ├── FeatureStrip.tsx
│   │   ├── Footer.tsx
│   │   ├── Header.tsx
│   │   ├── Hero.tsx
│   │   ├── HomeMarketCommunitySection.tsx
│   │   ├── HomeSections.tsx
│   │   ├── ProtectedRouteGate.tsx
│   │   └── RiskExpectancyLab.tsx
│   ├── utils/
│   │   ├── dwayzFaqResponder.ts  # Verified DWAYZ FAQ responder (shared server + client)
│   │   └── tfTopicMatcher.ts     # Client-side TensorFlow.js cosine similarity matcher
│   ├── data/
│   │   └── academyData.ts        # Brand constants, UGX tiers, curriculum, resources, glossary
│   ├── pages/                    # Public, Auth, and Protected LMS route views
│   │   ├── AboutPage.tsx
│   │   ├── AdminDashboardPage.tsx
│   │   ├── BlogPage.tsx
│   │   ├── ContactPage.tsx
│   │   ├── CoursesPage.tsx
│   │   ├── LearnerDashboardPage.tsx
│   │   ├── LoginPage.tsx
│   │   ├── PendingApprovalPage.tsx
│   │   ├── ResourcesPage.tsx
│   │   └── SignUpPage.tsx
│   ├── App.tsx                   # Route management, AuthProvider & ProtectedRouteGate wiring
│   ├── index.css                 # Tailwind theme tokens, typography & responsive utilities
│   ├── main.tsx                  # React entry point
│   └── types.ts                  # Shared TypeScript interfaces
├── .env.example                  # Environment variable template (HF_TOKEN + Supabase)
├── .gitignore                    # Excludes node_modules, dist, .env*, .vercel
├── index.html                    # Entry HTML with fonts, favicon, and OpenGraph metadata
├── package.json                  # Scripts & dependencies
├── tsconfig.json                 # TypeScript configuration
├── vercel.json                   # Vercel SPA + /api/* rewrites, security headers & cache rules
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

To enable the floating AI FAQ assistant (`/api/faq`), configure a **server-side** Hugging Face token:

- `HF_TOKEN` — Your Hugging Face access token with Inference Providers permission (add in `.env.local` locally and in **Vercel → Project Settings → Environment Variables**).
- `HF_MODEL` *(optional)* — Defaults to `meta-llama/Llama-3.1-8B-Instruct:fastest`.

Refer to `.env.example` for exact variable names and Phase 3 Supabase placeholders. Never store `HF_TOKEN` or service-role keys in `VITE_*` variables or commit `.env` files to Git.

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

### 5. Configure Environment Variables

1. Before clicking Deploy (or under **Project → Settings → Environment Variables**), add `HF_TOKEN` (from Hugging Face) and optionally `HF_MODEL` for **Production**, **Preview**, and **Development** environments.
2. Never add `VITE_` to `HF_TOKEN`—it is read exclusively on the server inside `/api/faq`.
3. In Phase 3 (Supabase), add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then redeploy.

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
