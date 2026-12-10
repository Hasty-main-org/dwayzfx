import { BRAND } from './academyData';
import { PageId } from '../types';

export const LEGAL_POLICY_VERSION = '2026-12-v1';

export const ACADEMY_CREDENTIALS = {
  legalName: BRAND.name,
  tradingName: 'DWAYZ Forex Academy',
  jurisdiction: 'Republic of Uganda (East Africa)',
  operatingModel: 'Online Cohort LMS, Live Classrooms & Risk Education',
  supportHours: 'Monday – Saturday · 08:30 – 18:00 EAT (UTC+3)',
  responseSla: 'Under 24 business hours via tracked support ticket',
  paymentAuditStandard:
    'Authoritative UGX package pricing verified server-side prior to tier activation',
  portalSecurityStandard:
    'Role-based access control, administrator account review, and private member storage',
} as const;

export const GOVERNANCE_COMMITMENTS = [
  {
    code: '01',
    title: 'Education Only — Never Investment Advice',
    summary:
      'DWAYZ Forex Academy teaches technical structure, position sizing, and trading psychology. We never provide personalized financial advice, trade signals, or portfolio management.',
  },
  {
    code: '02',
    title: 'No Managed Accounts or Deposit Collection',
    summary:
      'Tuition is paid solely for structured educational access (Free Course, Psychological Course at UGX 100,000, or Full Course at UGX 200,000). DWAYZ never solicits trading capital deposits.',
  },
  {
    code: '03',
    title: 'Transparent Payment Verification',
    summary:
      'All paid upgrades via LworxPay or verified MTN Mobile Money and Airtel Money merchant channels generate auditable references, timestamps, and immutable membership logs.',
  },
  {
    code: '04',
    title: 'Moderated Learner Conduct & Privacy',
    summary:
      'Every member account undergoes administrator review. Private community rooms prohibit hype, solicitation, external investment schemes, and unverified profit claims.',
  },
] as const;

export type LegalDocumentId =
  | 'terms'
  | 'privacy'
  | 'risk-disclosure'
  | 'refund-policy';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentContent {
  id: LegalDocumentId;
  eyebrow: string;
  title: string;
  subtitle: string;
  effectiveDate: string;
  version: string;
  jurisdiction: string;
  summaryNotice: string;
  sections: LegalSection[];
}

export const LEGAL_DOCUMENT_NAV: { id: LegalDocumentId; label: string }[] = [
  { id: 'terms', label: 'Terms of Service' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'risk-disclosure', label: 'Risk Disclosure' },
  { id: 'refund-policy', label: 'Refund Policy' },
];

export const LEGAL_DOCUMENTS: Record<LegalDocumentId, LegalDocumentContent> = {
  terms: {
    id: 'terms',
    eyebrow: 'Legal & Platform Governance',
    title: 'Terms of Service',
    subtitle:
      'Rules governing registration, curriculum access, community conduct, intellectual property, and acceptable use of the DWAYZ Forex Academy portal.',
    effectiveDate: 'December 10, 2026',
    version: LEGAL_POLICY_VERSION,
    jurisdiction: 'Republic of Uganda',
    summaryNotice:
      'By creating an account or using DWAYZ Forex Academy materials, you agree that access is strictly educational and personal to your approved learner profile.',
    sections: [
      {
        id: 'scope-and-eligibility',
        heading: '1. Academy Scope & Account Eligibility',
        paragraphs: [
          'DWAYZ Forex Academy provides structured foreign exchange education, risk management frameworks, live instructional sessions, and moderated study communities.',
          'All new registrations begin in a pending status and require administrator approval before unlocking learner portal access. You must provide accurate identity and contact details and be at least 18 years old (or the age of majority in your jurisdiction) to enroll.',
        ],
      },
      {
        id: 'membership-tiers',
        heading: '2. Membership Packages & Single-Tier Access',
        paragraphs: [
          'Each approved learner holds one active package tier at a time: Free Course (UGX 0), Psychological Course (UGX 100,000), or Full Course (UGX 200,000).',
          'Paid tier upgrades take effect only after verified payment confirmation. Switching or upgrading packages preserves historical membership records while updating active module and exclusive chat access.',
        ],
      },
      {
        id: 'intellectual-property',
        heading: '3. Intellectual Property & Non-Redistribution',
        paragraphs: [
          'All lesson videos, written modules, worksheets, charts, live classroom sessions, and community study templates remain the intellectual property of DWAYZ Forex Academy.',
        ],
        bullets: [
          'Accounts are strictly single-user; sharing login credentials or scraping portal content is prohibited.',
          'Downloading, re-uploading, reselling, or redistributing paid lessons or private community recordings may result in immediate account suspension without refund.',
        ],
      },
      {
        id: 'community-conduct',
        heading: '4. Community & Live Classroom Conduct',
        paragraphs: [
          'Moderated study rooms and live classrooms exist for constructive curriculum discussion, chart structure review, and disciplined trading education.',
          'Promoting third-party signal groups, investment pools, account management offers, affiliate spam, or abusive language inside DWAYZ channels results in message removal and potential revocation of access.',
        ],
      },
      {
        id: 'changes-and-governing-law',
        heading: '5. Amendments & Governing Law',
        paragraphs: [
          'DWAYZ Forex Academy may update these Terms as curriculum offerings, payment channels, or regulatory requirements evolve. Material updates are reflected by an updated policy version and effective date.',
          'These Terms are governed by the applicable laws of the Republic of Uganda.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    eyebrow: 'Data Protection & Security',
    title: 'Privacy Policy',
    subtitle:
      'How DWAYZ Forex Academy collects, protects, retains, and limits use of learner registration records, payment references, and support inquiries.',
    effectiveDate: 'December 10, 2026',
    version: LEGAL_POLICY_VERSION,
    jurisdiction: 'Uganda Data Protection & Privacy Principles',
    summaryNotice:
      'DWAYZ Forex Academy collects only the account, payment-verification, and learning-progress data required to operate the academy safely. We never sell learner data.',
    sections: [
      {
        id: 'data-collected',
        heading: '1. Information We Collect',
        paragraphs: [
          'When you register, submit a manual or automated mobile money payment, attend a live classroom, or submit a support inquiry, we process only necessary operational records:',
        ],
        bullets: [
          'Account identity: full name, email address, approval status, and legal consent timestamps.',
          'Learning telemetry: course enrollments, lesson completion progress, and community messages posted by you.',
          'Payment audit records: UGX package amount, payment channel (MTN Mobile Money, Airtel Money, or LworxPay), payer phone number, and transaction reference IDs.',
          'Support records: inquiry category, subject, message, and administrator resolution notes.',
        ],
      },
      {
        id: 'how-we-use-data',
        heading: '2. How Your Data Is Used',
        paragraphs: [
          'Your data is used exclusively to authenticate sessions, verify account eligibility, reconcile tuition payments, enforce package access boundaries, moderate learning rooms, and respond to support tickets.',
          'We do not sell, rent, or trade student email addresses, phone numbers, or payment records to external marketers or signal brokers.',
        ],
      },
      {
        id: 'access-and-security',
        heading: '3. Access Controls & Storage Safeguards',
        paragraphs: [
          'Database tables are protected with strict Row Level Security (RLS). Learners can read only their own profile, payment history, notifications, support tickets, and authorized package materials.',
          'Course videos and PDFs are served through short-lived signed URLs rather than unrestricted public buckets. Merchant settings and administrative audit tables remain inaccessible to standard learner accounts.',
        ],
      },
      {
        id: 'retention-and-rights',
        heading: '4. Record Retention & Deletion Requests',
        paragraphs: [
          'Verified payment references and membership history are retained for financial auditing and dispute protection. Learners may request profile updates, data export clarification, or account closure through the official Support & Contact channel.',
        ],
      },
    ],
  },
  'risk-disclosure': {
    id: 'risk-disclosure',
    eyebrow: 'Financial Education Notice',
    title: 'Forex Risk & Educational Disclaimer',
    subtitle:
      'Mandatory risk warning regarding leveraged foreign exchange trading, demo practice standards, and the strict educational boundary of all DWAYZ content.',
    effectiveDate: 'December 10, 2026',
    version: LEGAL_POLICY_VERSION,
    jurisdiction: 'Global & Ugandan Educational Standard',
    summaryNotice:
      'Trading foreign exchange (Forex) and commodities on margin carries a high level of risk and may not be suitable for all individuals. Past chart examples never guarantee future performance.',
    sections: [
      {
        id: 'high-risk-warning',
        heading: '1. High Risk of Loss in Leveraged Markets',
        paragraphs: [
          'Leveraged Forex and CFD/commodities trading (including currency pairs and XAU/USD) exposes capital to rapid magnification of both gains and losses. You may lose part or all of your deposited trading capital.',
          'Never trade with borrowed funds, tuition money, emergency savings, or capital whose loss would impact your essential living obligations.',
        ],
      },
      {
        id: 'not-financial-advice',
        heading: '2. Strictly Educational — Not Financial or Investment Advice',
        paragraphs: [
          'Every lesson, market breakdown, live classroom session, Risk & Expectancy Lab calculation, and FAQ response published by DWAYZ Forex Academy is for educational illustration only.',
        ],
        bullets: [
          'DWAYZ does not act as a licensed broker, investment advisor, fund manager, or fiduciary.',
          'Any chart markups, historical case studies, or session observations demonstrate analytical concepts—never recommendations to buy or sell any financial instrument.',
        ],
      },
      {
        id: 'no-profit-guarantees',
        heading: '3. No Income Claims or Managed Account Services',
        paragraphs: [
          'DWAYZ Forex Academy strictly prohibits promises of guaranteed returns, fixed weekly payouts, or "risk-free" trading setups. Trading competence develops slowly through demo execution, journaling, and disciplined risk control.',
          'Beware of impersonators on social media claiming to represent DWAYZ and asking for trading deposits or wallet transfers. Official tuition payments occur exclusively inside the authenticated DWAYZ portal.',
        ],
      },
      {
        id: 'demo-first-standard',
        heading: '4. Demo Execution & Independent Responsibility',
        paragraphs: [
          'Learners are strongly encouraged to practice strictly on simulated demo accounts while building consistency and reviewing trade logs. Any decision to open or fund a live brokerage account rests solely with you and an independently regulated broker of your choosing.',
        ],
      },
    ],
  },
  'refund-policy': {
    id: 'refund-policy',
    eyebrow: 'Tuition & Verification Policy',
    title: 'Payments & Refund Policy',
    subtitle:
      'Clear billing rules covering Free Course enrollment, UGX paid upgrades via MTN Mobile Money, Airtel Money, and LworxPay, and refund eligibility.',
    effectiveDate: 'December 10, 2026',
    version: LEGAL_POLICY_VERSION,
    jurisdiction: 'Ugandan Shillings (UGX) Billing',
    summaryNotice:
      'All course fees are billed transparently in UGX with zero hidden recurring subscriptions. Review package contents before submitting payment.',
    sections: [
      {
        id: 'transparent-pricing',
        heading: '1. Transparent UGX Tuition Pricing',
        paragraphs: [
          'DWAYZ Forex Academy operates three fixed one-time curriculum tiers with authoritative pricing enforced on the server:',
        ],
        bullets: [
          'Free Course: UGX 0 (assigned automatically when your learner registration is approved).',
          'Psychological Course: UGX 100,000 one-time upgrade.',
          'Full Course: UGX 200,000 one-time upgrade covering all nine modules and exclusive community access.',
        ],
      },
      {
        id: 'verification-and-duplicates',
        heading: '2. Payment Verification & Duplicate Protection',
        paragraphs: [
          'Manual mobile money payments require exact UGX payment to the active official merchant code shown inside your authenticated checkout modal, followed by submission of your SMS Transaction ID.',
          'Each mobile money Transaction ID is unique and cannot be reused across multiple requests, even after rejection or cancellation. If an incoming transfer is not matched, the payment is rejected with an explanation without altering your active tier.',
        ],
      },
      {
        id: 'refund-eligibility',
        heading: '3. Refund & Duplicate-Charge Resolution',
        paragraphs: [
          'Because paid packages grant immediate access to proprietary digital curriculum, downloadable worksheets, and private community rooms, tuition is generally non-refundable once a paid tier has been verified and unlocked.',
          'Exceptions eligible for full review and resolution include:',
        ],
        bullets: [
          'Accidental duplicate mobile money charges for the same package upgrade.',
          'Verified payment where technical access could not be provisioned within 48 hours of confirmation.',
          'Rejected manual submissions where the learner demonstrates an erroneous over-transfer or mistaken payment before activation.',
        ],
      },
      {
        id: 'how-to-request-review',
        heading: '4. Requesting a Billing Review',
        paragraphs: [
          'To open a billing review, submit a tracked support ticket under the Payments & Verification category on the Contact page with your registered email, Transaction ID, and payment reference (DWAYZ-PAY-...).',
        ],
      },
    ],
  },
};

export const PAGE_LABELS_FOR_LEGAL: Record<LegalDocumentId, PageId> = {
  terms: 'terms',
  privacy: 'privacy',
  'risk-disclosure': 'risk-disclosure',
  'refund-policy': 'refund-policy',
};
