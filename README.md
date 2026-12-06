<div align="center">

<a href="https://dwayzfx.com">
  <img src="public/assets/aistudio/logo_0c28d758.jpeg" alt="DWAYZ Forex Academy Emblem" width="84" height="84" />
</a>

<h1>DWAYZ Forex Academy</h1>

<p>
  <a href="https://dwayzfx.com">
    <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=700&size=22&duration=3200&pause=1100&color=38BDF8&center=true&vCenter=true&width=640&height=42&lines=Learn.+Grow.+Excel.;Learn+Today%2C+Lead+Tomorrow.;Knowledge+%E2%80%A2+Discipline+%E2%80%A2+Confidence" alt="Learn. Grow. Excel. — Learn Today, Lead Tomorrow." />
  </a>
</p>

<p>
  <strong>Forex education built around knowledge, discipline and confidence.</strong><br />
  <sub>Structured Forex learning platform, Uganda Mobile Money checkout, live market workspace, and role-based LMS.</sub>
</p>

<p>
  <a href="https://dwayzfx.com"><img src="https://img.shields.io/badge/Live_Platform-dwayzfx.com-F4BE2C?style=for-the-badge&logo=vercel&logoColor=030B1C&labelColor=030B1C" alt="Live Platform: dwayzfx.com" /></a>
  <a href="https://dwayzfx.com/courses"><img src="https://img.shields.io/badge/Curriculum-9_Modules-38BDF8?style=for-the-badge&logo=bookstack&logoColor=white&labelColor=07152B" alt="Curriculum: 9 Modules" /></a>
  <a href="https://github.com/Hasty-main-org/dwayzfx/actions/workflows/deploy-lworxpay-functions.yml"><img src="https://img.shields.io/badge/Edge_Functions-CI%2FCD-0EA5E9?style=for-the-badge&logo=githubactions&logoColor=white&labelColor=07152B" alt="Edge Functions CI/CD" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-07152B?style=flat-square&logo=react&logoColor=38BDF8" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-07152B?style=flat-square&logo=typescript&logoColor=38BDF8" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-07152B?style=flat-square&logo=vite&logoColor=F4BE2C" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-07152B?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Supabase-Auth_%26_Edge-07152B?style=flat-square&logo=supabase&logoColor=3ECF8E" alt="Supabase" />
  <img src="https://img.shields.io/badge/PostgreSQL-RLS-07152B?style=flat-square&logo=postgresql&logoColor=38BDF8" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Vercel-Hosted-07152B?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/GitHub_Actions-Automated-07152B?style=flat-square&logo=githubactions&logoColor=38BDF8" alt="GitHub Actions" />
</p>

<p>
  <a href="#overview">Overview</a> •
  <a href="#platform-features">Features</a> •
  <a href="#payment-architecture">Payments</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#project-structure">Structure</a> •
  <a href="#local-development">Setup</a> •
  <a href="#deployment">Deployment</a>
</p>

</div>

---

## Overview

**DWAYZ Forex Academy** ([dwayzfx.com](https://dwayzfx.com)) is a production Forex education and learning management platform serving learners across Uganda and online. It combines a public educational portal with a gated student LMS, automated and manual Mobile Money checkout in Ugandan Shillings (UGX), live chart study rooms, and an administrative operations console.

> **Official Vision**
>
> *"To become a leading centre of excellence in forex education, empowering a new generation of knowledgeable, disciplined and confident traders who achieve financial independence through skill, patience and continuous learning."*

### Who It Serves & Mission

| Audience | Purpose | Access Model |
| :--- | :--- | :--- |
| **Prospective Learners** | Explore the 9-module curriculum, interactive risk math, and study guides | Public routes (`/`, `/courses`, `/resources`, `/blog`, `/about`, `/contact`) |
| **Approved Students** | Study unlocked modules, track lesson progress, view live charts, and chat | Authenticated learner portal (`/dashboard`) gated by active membership |
| **Academy Administrators** | Approve registrations, verify payments, manage courses, and moderate rooms | Role-verified admin console (`/admin`) enforced by PostgreSQL RLS |

*DWAYZ Forex Academy provides structured financial education only. It does not issue live buy/sell trade signals, manage investor funds, or guarantee trading profits.*

---

## Platform Features

All capabilities below reflect the implemented production codebase.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Curriculum & Membership Tiers</h3>
      <ul>
        <li><strong>9-Module Forex Curriculum:</strong> From Foundations, Chart Fundamentals, and Candlesticks to Market Structure, Supply &amp; Demand, Fair Value Gaps, Risk Management, and Trading Psychology.</li>
        <li><strong>Three UGX Packages:</strong> <em>Free Course</em> (<code>UGX 0</code>), <em>Psychological Part</em> (<code>UGX 100,000</code>), and <em>Full Course</em> (<code>UGX 200,000</code>).</li>
        <li><strong>Single-Active Membership:</strong> Enforced in PostgreSQL (<code>member_memberships</code>) with package-to-course entitlements and atomic upgrades.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Mobile Money & Verification</h3>
      <ul>
        <li><strong>Automated LworxPay Checkout:</strong> Instant push prompts for <strong>MTN Mobile Money</strong> and <strong>Airtel Money</strong> with live polling and HMAC-verified webhooks.</li>
        <li><strong>Manual Merchant Fallback:</strong> Admin-configurable merchant codes with SMS transaction ID extraction, duplicate guards, and manual review.</li>
        <li><strong>Reversal Protection:</strong> Reversed or refunded settlements automatically revoke funded memberships and reconcile course enrollments.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Learner Portal (<code>/dashboard</code>)</h3>
      <ul>
        <li><strong>Lesson Player & Progress:</strong> Module navigation with persisted completion state (<code>lesson_progress</code>).</li>
        <li><strong>Protected Media:</strong> Private storage buckets (<code>lesson-materials</code>, <code>member-resources</code>) served via time-limited signed URLs.</li>
        <li><strong>Live Charts & Community:</strong> Embedded TradingView market charts paired with package-gated live chat rooms and in-app payment notifications.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Admin Console (<code>/admin</code>)</h3>
      <ul>
        <li><strong>10 Dedicated Workspaces:</strong> Overview, Registrations, Payments, Learners, Courses, Curriculum, Resources, Community Moderation, Analytics, and Settings.</li>
        <li><strong>Account Governance:</strong> Pending, approved, rejected, and suspended account states enforced at the database layer.</li>
        <li><strong>Zero-Trust RBAC:</strong> Client registration creates <code>learner</code> accounts only; admin privileges are verified server-side via <code>public.profiles</code>.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Interactive Quantitative Tools</h3>
      <ul>
        <li><strong>Risk & Expectancy Simulator:</strong> Browser-side Monte Carlo equity and drawdown simulation powered by <code>@tensorflow/tfjs</code>.</li>
        <li><strong>Study Resource Library:</strong> Interactive pre-trade checklists, drawdown recovery math tables, searchable glossary, and practice drills.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>AI FAQ & SEO Architecture</h3>
      <ul>
        <li><strong>Hybrid FAQ Assistant:</strong> Server-side <code>/api/faq</code> proxy using Hugging Face Inference Providers with automatic local responder and TensorFlow.js topic-matching fallback.</li>
        <li><strong>Search Indexing Hygiene:</strong> Dynamic canonical URLs, JSON-LD schema, XML sitemap, and <code>noindex</code> enforcement on private portals.</li>
      </ul>
    </td>
  </tr>
</table>

<details>
<summary><strong>Implementation Status & Retired Components</strong></summary>

- **Active Automated Gateway:** `LworxPay` (`lworxpay-initiate-payment`, `lworxpay-webhook`, `lworxpay-payment-status`) + Manual MTN/Airtel Merchant Verification.
- **Retired / Legacy Code:** Historical `kawrie-*` Edge Functions and migration `0008_kawrie_pay_integration.sql` are preserved strictly for historical database compatibility and are retired from active checkout.

</details>

---

## Payment Architecture

Package upgrades follow a strict **server-authoritative verification pipeline**. Pricing is always sourced from `public.membership_packages` on the server—never trusted from browser input—and memberships activate only after verified settlement.

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': {'primaryColor': '#07152B', 'primaryTextColor': '#F8FAFC', 'primaryBorderColor': '#38BDF8', 'lineColor': '#38BDF8', 'secondaryColor': '#0B1E3B', 'tertiaryColor': '#030B1C'}}}%%
flowchart LR
    A[Learner] --> B[Select Package<br/>UGX 100k / 200k]
    B --> C{Checkout Mode}
    C -->|Automated| D[MTN MoMo / Airtel Money<br/>via LworxPay Edge Function]
    D --> E[LworxPay Gateway<br/>Push Prompt]
    E --> F[HMAC Webhook<br/>lworxpay-webhook]
    C -->|Manual Fallback| G[Pay Merchant Code<br/>Submit SMS TX ID]
    G --> H[Admin Payment<br/>Verification]
    F --> I[(Supabase PostgreSQL<br/>Atomic RPC Verification)]
    H --> I
    I --> J[Membership Activated<br/>member_memberships]
    J --> K[Courses, Resources<br/>& Live Chat Unlocked]
```

### Verification & Security Guarantees

1. **Authoritative Pricing & Idempotency:** `lworxpay-initiate-payment` validates the caller's Supabase JWT, normalizes Ugandan phone numbers (`+2567XXXXXXXX`), and creates a pending record via `lworxpay_create_pending_payment()` using the database package price and an idempotency key.
2. **Constant-Time Webhook Verification:** `lworxpay-webhook` verifies the raw payload signature against `LWORXPAY_WEBHOOK_SECRET` before parsing JSON and deduplicates deliveries in `public.payment_webhook_events`.
3. **Atomic Activation & Reversal:** Only verified `completed` settlements matching the expected UGX amount trigger `lworxpay_finalize_payment_and_activate()`. Failed, cancelled, or reversed transactions invoke `lworxpay_mark_payment_failed()` or `lworxpay_reverse_payment_and_revoke_membership()`, ensuring unverified payments never unlock courses.

---

## Tech Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 7, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion/react`), Lucide React |
| **Client ML & Charts** | TensorFlow.js (`@tensorflow/tfjs`) for Monte Carlo expectancy & FAQ topic matching, TradingView Widget |
| **Backend & Database** | Supabase (`@supabase/supabase-js`), PostgreSQL with Row Level Security (RLS), Private Storage Signed URLs |
| **Edge Functions** | Deno / TypeScript (`lworxpay-initiate-payment`, `lworxpay-webhook`, `lworxpay-payment-status`, `admin-recovery`) |
| **Serverless & Local Dev** | Vercel Serverless Functions (`api/faq.ts`), Express 5 (`server.ts`), Hugging Face Inference Providers |
| **Hosting & CI/CD** | Vercel (`dwayzfx.com`), GitHub Actions (automated Edge Function deployment) |

---

## Project Structure

```text
├── .github/workflows/
│   └── deploy-lworxpay-functions.yml   # Automated Supabase Edge Function CI/CD
├── api/
│   └── faq.ts                          # Vercel serverless endpoint (POST /api/faq)
├── public/
│   ├── assets/aistudio/                # Brand logo & core hero imagery
│   ├── robots.txt                      # Search crawler allow/disallow rules
│   └── sitemap.xml                     # Public URL index for dwayzfx.com
├── server/
│   └── faqHandler.ts                   # Shared Hugging Face proxy + verified FAQ fallback
├── server.ts                           # Local Express + Vite dev/production server (port 3000)
├── src/
│   ├── components/
│   │   ├── admin/                      # 10 admin management sections & UI primitives
│   │   ├── FaqAssistant.tsx            # Floating AI FAQ widget
│   │   ├── PackageCheckoutModal.tsx    # Automated LworxPay + manual fallback checkout
│   │   ├── ManualPaymentModal.tsx      # Step-by-step MTN/Airtel merchant submission
│   │   ├── ProtectedRouteGate.tsx      # Auth, approval-status & admin route guard
│   │   ├── RiskExpectancyLab.tsx       # TensorFlow.js Monte Carlo risk simulator
│   │   └── TradingViewChartPanel.tsx   # Embedded live market charts
│   ├── contexts/
│   │   └── AuthContext.tsx             # Supabase session, profile & RBAC state
│   ├── data/
│   │   └── academyData.ts              # Brand vision, 9 modules, resources & articles
│   ├── lib/
│   │   ├── seo.ts                      # Route-level canonicals, meta tags & noindex rules
│   │   └── supabaseConfig.ts           # Public Supabase client initialization
│   ├── pages/                          # Public pages, Auth flows, Learner & Admin portals
│   ├── services/
│   │   ├── adminService.ts             # Admin queries & moderation RPC calls
│   │   └── membershipService.ts        # Packages, LworxPay, manual payments & chat APIs
│   └── utils/                          # FAQ responder, TF.js topic matcher & formatters
├── supabase/
│   ├── config.toml                     # Edge Function JWT verification settings
│   ├── functions/                      # Deno Edge Functions & shared payment helpers
│   └── migrations/                     # 12 sequential PostgreSQL & RLS migrations (0001–0012)
├── index.html                          # Entry HTML, OpenGraph & Schema.org JSON-LD
├── package.json                        # Scripts & dependencies
└── vercel.json                         # SPA rewrites, security headers & X-Robots-Tag rules
```

---

## Visual Preview & Screenshots

> **Screenshot Placeholder:** Dedicated UI screenshots for the authenticated portals and checkout flows are not yet committed to this repository. Real captures of the live interfaces will be placed here without altering production assets.

| Surface | Route | Capture Status |
| :--- | :--- | :--- |
| **Public Landing & Curriculum** | `/` · `/courses` | *Pending screenshot capture* (`https://dwayzfx.com`) |
| **Mobile Money Checkout** | `/dashboard` (Modal) | *Pending screenshot capture* (Automated LworxPay & Manual MoMo) |
| **Learner Dashboard & Live Desk** | `/dashboard` | *Pending screenshot capture* (Lessons, TradingView & Package Chat) |
| **Administrator Console** | `/admin` | *Pending screenshot capture* (10-section operations workspace) |

---

## Local Development

### Prerequisites

- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- **Supabase CLI** *(optional — only needed when editing migrations or deploying Edge Functions)*

### Setup & Commands

```bash
# 1. Clone the repository
git clone https://github.com/Hasty-main-org/dwayzfx.git
cd dwayzfx

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local

# 4. Start the local Express + Vite server on http://localhost:3000
npm run dev
```

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts local Express + Vite middleware dev server on port `3000` |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Builds the production SPA bundle into `dist/` |
| `npm run start` | Serves the production `dist/` build and `/api/faq` via `tsx server.ts` |

### Environment Variables

Keep **public frontend variables** (`VITE_*`) strictly separated from **server-side secrets**. Never expose secret tokens with a `VITE_` prefix or commit `.env*` files.

<details>
<summary><strong>Public Frontend Variables (Browser-Safe)</strong></summary>

| Variable | Description |
| :--- | :--- |
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase public publishable key (`VITE_SUPABASE_ANON_KEY` also supported) |
| `VITE_PUBLIC_SITE_URL` | Canonical site origin (e.g., `https://dwayzfx.com`) |

</details>

<details>
<summary><strong>Server-Side Secrets (Vercel / Local Server & Supabase Edge Functions)</strong></summary>

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `HF_TOKEN` | Vercel / `server.ts` | Hugging Face Inference Providers token for `/api/faq` |
| `HF_MODEL` | Vercel / `server.ts` | Optional model override (defaults to `meta-llama/Llama-3.1-8B-Instruct:fastest`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Edge | Privileged server key used strictly inside Edge Functions |
| `LWORXPAY_API_KEY` | Supabase Edge | LworxPay API key for `/collect-relworx` & status checks |
| `LWORXPAY_API_BASE_URL` | Supabase Edge | Optional LworxPay API base URL override |
| `LWORXPAY_WEBHOOK_SECRET` | Supabase Edge | Shared HMAC secret used to verify incoming LworxPay webhooks |
| `ADMIN_RECOVERY_SECRET` | Supabase Edge | High-entropy header secret protecting `admin-recovery` |

</details>

---

## Deployment

The platform is deployed and live in production across the following infrastructure:

| Component | Service | Details |
| :--- | :--- | :--- |
| **Source Repository** | GitHub | [`Hasty-main-org/dwayzfx`](https://github.com/Hasty-main-org/dwayzfx) |
| **Frontend & `/api/faq`** | Vercel | Builds via `npm run build` (`dist/`), with `vercel.json` SPA rewrites & security headers |
| **Custom Domain** | `dwayzfx.com` | Primary production domain (`https://dwayzfx.com`) |
| **Database, Auth & Storage** | Supabase | PostgreSQL (migrations `0001`–`0012`), RLS policies, and private signed-URL storage |
| **Payment Edge Functions** | GitHub Actions → Supabase | `.github/workflows/deploy-lworxpay-functions.yml` deploys `lworxpay-initiate-payment`, `lworxpay-webhook`, and `lworxpay-payment-status` on pushes to `main` |

---

## SEO & Public Website

Public discovery and indexing are managed via `index.html`, `src/lib/seo.ts`, `public/sitemap.xml`, `public/robots.txt`, and `vercel.json`:

- **Live Website:** [https://dwayzfx.com](https://dwayzfx.com)
- **Sitemap:** [https://dwayzfx.com/sitemap.xml](https://dwayzfx.com/sitemap.xml) — lists `/`, `/courses`, `/about`, `/resources`, `/blog`, and `/contact`.
- **Crawler Rules:** [https://dwayzfx.com/robots.txt](https://dwayzfx.com/robots.txt) — allows public pages and blocks `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/pending-approval`, `/dashboard`, `/admin`, and `/api/`.
- **Header & Meta Protection:** `vercel.json` sets `X-Robots-Tag: noindex, nofollow` on authenticated/API routes, paired with route-level `<meta name="robots">` updates and Schema.org JSON-LD (`EducationalOrganization`, `WebSite`, `Course`).

---

## Project Information & Governance

### Project Status

Actively maintained production platform powering **DWAYZ Forex Academy** at [dwayzfx.com](https://dwayzfx.com).

### Contribution Guidelines

1. Create a feature branch from `main` for proposed updates.
2. Run `npm run lint` and `npm run build` before opening a pull request.
3. Never modify historical executed SQL migrations (`0001`–`0012`); add new sequential migrations for schema changes.
4. Never commit `.env*` files, API tokens, or Supabase credentials.

### Security Reporting

If you discover a security issue affecting authentication, RLS policies, Mobile Money verification, or Edge Functions, please report it privately to the repository maintainers via GitHub or the official academy contact channels rather than opening a public issue with exploit details.

### License

This project is marked `"private": true` in `package.json` and does not include an open-source license file. All source code, curriculum content, and brand assets remain proprietary to **DWAYZ Forex Academy**.
