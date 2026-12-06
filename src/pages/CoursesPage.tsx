import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Check,
  Clock,
  Lock,
  MessageCircle,
  RefreshCw,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { ASSETS, BRAND, COURSE_TIERS, COURSES } from '../data/academyData';
import { CourseItem, CourseLevel, CourseTier, PageId } from '../types';
import { CourseCard } from '../components/CourseCard';
import { PackageCheckoutModal } from '../components/PackageCheckoutModal';
import { useAuth } from '../contexts/AuthContext';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';
import {
  fetchLearnerCourseTierAccess,
  formatPackagePriceUgx,
  isMembershipCurrentlyActive,
  LearnerCourseTierAccessSummary,
  MembershipPackageRow,
  OfficialPackageCode,
  PaymentRecordRow,
} from '../services/membershipService';

interface CoursesPageProps {
  onSelectCourse: (course: CourseItem) => void;
  onNavigate?: (page: PageId) => void;
}

const FILTER_OPTIONS: ('All' | CourseLevel)[] = [
  'All',
  'Foundation',
  'Technical Analysis',
  'Execution & Mindset',
];

const TIER_TO_PACKAGE_CODE: Record<string, OfficialPackageCode> = {
  'free-course': 'free_pool',
  'psychological-part': 'psychological_course',
  'full-course': 'full_course',
};

type TierPromptState =
  | { kind: 'auth_required'; tier: CourseTier }
  | { kind: 'approval_required'; tier: CourseTier }
  | { kind: 'load_error'; tier: CourseTier; message: string };

export const CoursesPage: React.FC<CoursesPageProps> = ({
  onSelectCourse,
  onNavigate,
}) => {
  const { accessState, isLoading: authLoading, user, profile } = useAuth();
  const [activeFilter, setActiveFilter] = useState<'All' | CourseLevel>('All');
  const [imgError, setImgError] = useState(false);
  const modulesSectionRef = useRef<HTMLElement | null>(null);

  const [publicPackages, setPublicPackages] = useState<MembershipPackageRow[]>([]);
  const [tierSummary, setTierSummary] =
    useState<LearnerCourseTierAccessSummary | null>(null);
  const [isLoadingTierAccess, setIsLoadingTierAccess] = useState(false);
  const [tierLoadError, setTierLoadError] = useState<string | null>(null);

  const [manualPayPkg, setManualPayPkg] = useState<MembershipPackageRow | null>(null);
  const [manualInspectPayment, setManualInspectPayment] =
    useState<PaymentRecordRow | null>(null);
  const [promptState, setPromptState] = useState<TierPromptState | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const client = getSupabaseClient();
    if (!client) return;
    let active = true;
    void client
      .from('membership_packages')
      .select(
        'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        if (active && Array.isArray(data)) {
          setPublicPackages(data as MembershipPackageRow[]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadTierAccess = useCallback(async () => {
    if (accessState !== 'approved_learner' || !user?.id) {
      setTierSummary(null);
      setTierLoadError(null);
      setIsLoadingTierAccess(false);
      return;
    }
    setIsLoadingTierAccess(true);
    setTierLoadError(null);
    try {
      const summary = await fetchLearnerCourseTierAccess(user.id);
      setTierSummary(summary);
    } catch (err) {
      setTierLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to verify your package & payment status right now.'
      );
    } finally {
      setIsLoadingTierAccess(false);
    }
  }, [accessState, user?.id]);

  useEffect(() => {
    void loadTierAccess();
  }, [loadTierAccess]);

  const activeMembership = useMemo(
    () =>
      tierSummary?.memberships.find((m) => isMembershipCurrentlyActive(m)) ?? null,
    [tierSummary?.memberships]
  );

  const availablePackages = tierSummary?.packages ?? publicPackages;

  const activePackage = useMemo(
    () =>
      activeMembership
        ? availablePackages.find((p) => p.id === activeMembership.package_id) ??
          null
        : null,
    [activeMembership, availablePackages]
  );

  const resolveTierStatus = useCallback(
    (tier: CourseTier) => {
      const packageCode = TIER_TO_PACKAGE_CODE[tier.id];
      const dbPkg =
        (packageCode
          ? availablePackages.find((p) => p.code === packageCode)
          : undefined) ?? null;
      const isFreeTier = tier.id === 'free-course' || (dbPkg?.price_ugx ?? -1) === 0;
      const isActivePackage = Boolean(dbPkg && activePackage?.id === dbPkg.id);
      const hasPaidAccess =
        accessState === 'approved_learner' && (isFreeTier || isActivePackage);

      const latestPayment = dbPkg
        ? tierSummary?.paymentRecords.find((p) => p.package_id === dbPkg.id) ?? null
        : null;
      const pendingPayment = dbPkg
        ? tierSummary?.paymentRecords.find(
            (p) => p.package_id === dbPkg.id && p.verification_status === 'pending'
          ) ?? null
        : null;
      const retryablePayment =
        !pendingPayment &&
        latestPayment &&
        (latestPayment.verification_status === 'rejected' ||
          latestPayment.verification_status === 'failed' ||
          latestPayment.verification_status === 'reversed')
          ? latestPayment
          : null;

      return {
        dbPkg,
        isFreeTier,
        isActivePackage,
        hasPaidAccess,
        pendingPayment,
        rejectedPayment: retryablePayment,
      };
    },
    [accessState, activePackage?.id, availablePackages, tierSummary?.paymentRecords]
  );

  const handleTierActionClick = (tier: CourseTier) => {
    if (authLoading || (accessState === 'approved_learner' && isLoadingTierAccess)) {
      return;
    }

    if (accessState === 'admin') {
      onNavigate?.('admin');
      return;
    }

    if (
      accessState === 'pending_learner' ||
      accessState === 'rejected' ||
      accessState === 'suspended' ||
      accessState === 'profile_unavailable'
    ) {
      setPromptState({ kind: 'approval_required', tier });
      return;
    }

    if (accessState === 'anonymous') {
      setPromptState({ kind: 'auth_required', tier });
      return;
    }

    // Approved learner flow
    const {
      dbPkg,
      hasPaidAccess,
      pendingPayment,
      rejectedPayment,
    } = resolveTierStatus(tier);

    if (hasPaidAccess) {
      onNavigate?.('dashboard');
      return;
    }

    if (tierLoadError || !dbPkg) {
      setPromptState({
        kind: 'load_error',
        tier,
        message:
          tierLoadError ||
          'Package payment details are temporarily unavailable. Please retry or open your Learning Portal.',
      });
      return;
    }

    if (pendingPayment) {
      setManualInspectPayment(pendingPayment);
      setManualPayPkg(dbPkg);
      return;
    }

    // Not paid (or previous submission rejected) -> prompt manual MTN / Airtel payment
    setManualInspectPayment(rejectedPayment);
    setManualPayPkg(dbPkg);
  };

  const filteredCourses =
    activeFilter === 'All'
      ? COURSES
      : COURSES.filter((course) => course.level === activeFilter);

  const handleExploreTierModules = (level?: CourseLevel | 'All') => {
    if (level) {
      setActiveFilter(level);
    }
    modulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Hero Header */}
      <section className="border-b border-[#F4BE2C]/25 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
                Public Course Previews
              </p>
              <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
                Structured Forex Curriculum
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
                Review our public syllabus outlines below. Actual lessons, downloadable materials,
                and progress tracking open exclusively to approved Learners inside the LMS portal.
              </p>
              <p className="mt-4 text-xs text-[#B8C2D2]">
                Tuition displayed in Ugandan Shillings (UGX) · Select any module card below for a
                public syllabus preview.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-2xl border border-[#F4BE2C]/35 bg-[#07152B] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.65),0_8px_24px_-6px_rgba(244,190,44,0.22)]">
                {!imgError ? (
                  <motion.img
                    src={ASSETS.coursesVisual}
                    alt="DWAYZ Forex Academy trading workstation with candlestick charts, Fibonacci structure lines, and study journal"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    animate={{
                      scale: [1, 1.07, 1.03, 1],
                      x: ['0%', '-1.5%', '1.2%', '0%'],
                      y: ['0%', '-1%', '0.8%', '0%'],
                    }}
                    transition={{
                      duration: 18,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="aspect-[16/10] w-full object-cover will-change-transform"
                  />
                ) : (
                  <div className="aspect-[16/10] w-full bg-[#07152B]" />
                )}

                {/* Subtle looping golden chart light-sweep for living video feel */}
                <motion.div
                  aria-hidden="true"
                  animate={{ x: ['-120%', '140%'] }}
                  transition={{
                    duration: 7.5,
                    repeat: Infinity,
                    repeatDelay: 2.5,
                    ease: 'easeInOut',
                  }}
                  className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-[#F4BE2C]/14 to-transparent"
                />

                {/* Soft bottom vignette + animated subtle gold market-wave line */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030B1C]/75 via-transparent to-[#030B1C]/15"
                />
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 44"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-11 w-full opacity-80"
                >
                  <motion.path
                    d="M0 32 Q45 24 85 28 T165 18 T245 22 T325 11 T400 14"
                    fill="none"
                    stroke="#F4BE2C"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.15, opacity: 0.45 }}
                    animate={{ pathLength: [0.2, 1, 0.2], opacity: [0.45, 0.95, 0.45] }}
                    transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                  <motion.circle
                    r="3.2"
                    fill="#F4BE2C"
                    animate={{
                      cx: [20, 120, 220, 325, 390],
                      cy: [28, 25, 19, 11, 14],
                      opacity: [0.4, 1, 0.95, 1, 0.4],
                    }}
                    transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UGX Course Tiers */}
      <section className="border-b border-[#07152B]/10 bg-white">
        <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-[#D99B13] uppercase">
                Study Tracks & Tuition
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#030B1C] sm:text-3xl">
                Choose Your Learning Path (UGX)
              </h2>
            </div>
            <a
              href={BRAND.whatsappCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#030B1C]/20 px-4 py-2 text-sm font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:text-[#D99B13]"
            >
              <MessageCircle className="h-4 w-4 text-[#D99B13]" />
              <span>Join WhatsApp Community</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {COURSE_TIERS.map((tier) => {
              const isHighlighted = Boolean(tier.recommended);
              const {
                dbPkg,
                hasPaidAccess,
                pendingPayment,
                rejectedPayment,
              } = resolveTierStatus(tier);
              const displayName = dbPkg?.name || tier.name;
              const displayPrice = dbPkg
                ? formatPackagePriceUgx(dbPkg.price_ugx)
                : tier.priceLabel;
              const displaySummary = dbPkg?.description || tier.summary;
              const displayFeatures =
                dbPkg?.features && dbPkg.features.length > 0
                  ? dbPkg.features
                  : tier.includes;
              const isChecking =
                authLoading ||
                (accessState === 'approved_learner' && isLoadingTierAccess);

              let buttonLabel =
                tier.id === 'free-course'
                  ? 'Access Free Track'
                  : `Enroll & Pay (${displayPrice})`;
              let ButtonIcon: React.ComponentType<{ className?: string }> = ArrowRight;

              if (isChecking) {
                buttonLabel = 'Checking Access...';
                ButtonIcon = RefreshCw;
              } else if (accessState === 'admin') {
                buttonLabel = 'Open Administrator Portal';
                ButtonIcon = ArrowRight;
              } else if (
                accessState === 'pending_learner' ||
                accessState === 'rejected' ||
                accessState === 'suspended' ||
                accessState === 'profile_unavailable'
              ) {
                buttonLabel = 'View Account Approval Status';
                ButtonIcon = Clock;
              } else if (accessState === 'approved_learner') {
                if (hasPaidAccess) {
                  buttonLabel = 'Go to Learning Portal';
                  ButtonIcon = ArrowRight;
                } else if (pendingPayment) {
                  buttonLabel =
                    pendingPayment.provider === 'lworxpay'
                      ? 'Awaiting Mobile Money PIN · Check Status'
                      : 'Payment Pending · View Status';
                  ButtonIcon = Clock;
                } else if (rejectedPayment) {
                  buttonLabel = 'Retry Mobile Money Payment';
                  ButtonIcon = Smartphone;
                } else {
                  buttonLabel = `Pay with Mobile Money (${displayPrice})`;
                  ButtonIcon = Smartphone;
                }
              }

              return (
                <motion.article
                  key={tier.id}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col justify-between rounded-2xl border p-6 sm:p-7 transition-shadow duration-150 ${
                    isHighlighted
                      ? 'border-[#F4BE2C] bg-[#030B1C] text-white shadow-[0_18px_48px_4px_rgba(3,11,28,0.48),0_8px_28px_2px_rgba(244,190,44,0.34)] hover:shadow-[0_24px_60px_6px_rgba(3,11,28,0.58),0_12px_34px_4px_rgba(244,190,44,0.42)]'
                      : 'border-[#07152B]/12 bg-[#F8FAFC] text-[#030B1C] shadow-[0_16px_44px_4px_rgba(3,11,28,0.20),0_6px_24px_2px_rgba(217,155,19,0.22)] hover:shadow-[0_22px_54px_6px_rgba(3,11,28,0.28),0_10px_30px_4px_rgba(217,155,19,0.28)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`text-xs font-semibold tracking-[0.16em] uppercase ${
                          isHighlighted ? 'text-[#F4BE2C]' : 'text-[#D99B13]'
                        }`}
                      >
                        {dbPkg?.badge_label || tier.categoryLabel}
                      </span>
                      {isHighlighted && (
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#F4BE2C] uppercase">
                          Complete Track
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 font-display text-2xl font-bold">
                      {displayName}
                    </h3>

                    <div className="mt-4 flex items-baseline gap-2.5 border-b border-current/10 pb-4">
                      <span className="font-mono-tabular text-3xl font-bold tracking-tight">
                        {displayPrice}
                      </span>
                      <span
                        className={`text-xs ${
                          isHighlighted ? 'text-[#B8C2D2]' : 'text-[#475569]'
                        }`}
                      >
                        {tier.currencyNote}
                      </span>
                    </div>

                    <p
                      className={`mt-4 text-sm leading-relaxed ${
                        isHighlighted ? 'text-[#B8C2D2]' : 'text-[#334155]'
                      }`}
                    >
                      {displaySummary}
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {displayFeatures.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-sm">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isHighlighted ? 'text-[#F4BE2C]' : 'text-[#D99B13]'
                            }`}
                          />
                          <span className={isHighlighted ? 'text-white/90' : 'text-[#334155]'}>
                            {item}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-7 pt-2 flex flex-col gap-2.5">
                    <button
                      type="button"
                      disabled={isChecking}
                      onClick={() => handleTierActionClick(tier)}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold transition-colors disabled:opacity-65 cursor-pointer ${
                        isHighlighted
                          ? 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#D99B13]'
                          : 'bg-[#030B1C] text-white hover:bg-[#07152B]'
                      }`}
                    >
                      <span>{buttonLabel}</span>
                      <ButtonIcon
                        className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExploreTierModules(tier.filterLevel)}
                      className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        isHighlighted
                          ? 'border-white/20 text-[#E2E8F0] hover:border-[#F4BE2C] hover:text-[#F4BE2C]'
                          : 'border-[#07152B]/20 text-[#030B1C] hover:border-[#D99B13]'
                      }`}
                    >
                      <span>Preview Included Syllabus</span>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Filter Bar & Course Grid */}
      <section
        ref={modulesSectionRef}
        className="w-full bg-gradient-to-br from-[#DCE5F2] via-[#F8FAFC] to-[#FDE68A]/75 px-4 py-12 sm:px-6 sm:py-16 lg:px-[max(2rem,calc(50%-628px))]"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#07152B]/15 pb-6 sm:flex-row sm:items-center">
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Filter courses by level"
          >
            {FILTER_OPTIONS.map((option) => {
              const isSelected = activeFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFilter(option)}
                  className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#030B1C] text-[#F4BE2C]'
                      : 'border border-[#07152B]/15 bg-white text-[#334155] hover:border-[#D99B13] hover:text-[#030B1C]'
                  }`}
                >
                  {option === 'All' ? 'All Modules' : option}
                </button>
              );
            })}
          </div>

          <p className="font-mono-tabular text-xs font-medium text-[#475569]">
            Showing {filteredCourses.length} of {COURSES.length} modules
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onViewCourse={onSelectCourse}
              variant="light"
            />
          ))}
        </div>
      </section>

      {/* Prompt Modal for Unauthenticated / Pending / Error States */}
      {promptState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-access-prompt-title"
          onClick={() => setPromptState(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#07152B]/20 bg-white p-6 text-[#030B1C] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#07152B]/10 pb-3.5">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#D99B13] uppercase">
                  {promptState.tier.name} · {promptState.tier.priceLabel}
                </p>
                <h2
                  id="course-access-prompt-title"
                  className="mt-1 font-display text-lg font-bold"
                >
                  {promptState.kind === 'auth_required'
                    ? promptState.tier.id === 'free-course'
                      ? 'Sign In or Register for Free Access'
                      : 'Sign In to Pay or Enter Learning Portal'
                    : promptState.kind === 'approval_required'
                      ? 'Learner Account Approval Required'
                      : 'Unable to Open Payment Instructions'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPromptState(null)}
                aria-label="Close prompt"
                className="rounded-lg p-1.5 text-[#64748B] hover:text-[#030B1C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {promptState.kind === 'auth_required' && (
              <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#334155]">
                <div className="flex items-start gap-2.5 rounded-xl border border-[#07152B]/10 bg-[#F8FAFC] p-3.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#D99B13]" />
                  <p>
                    {promptState.tier.id === 'free-course'
                      ? 'Already have an approved learner account? Sign in to go straight to your Learning Portal, or register a new account to begin.'
                      : `Already paid for ${promptState.tier.name}? Sign in to enter your Learning Portal. If you have not paid yet, sign in to submit your MTN Mobile Money or Airtel Money payment (${promptState.tier.priceLabel}).`}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPromptState(null);
                      onNavigate?.('login');
                    }}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2.5 text-sm font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    <span>
                      {promptState.tier.id === 'free-course'
                        ? 'Sign In to Learning Portal'
                        : 'Sign In (Pay or Open Portal)'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPromptState(null);
                      onNavigate?.('signup');
                    }}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#07152B]/20 bg-white px-4 py-2 text-xs font-semibold text-[#030B1C] hover:border-[#D99B13] cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#D99B13]" />
                    <span>New Learner? Create Account</span>
                  </button>
                </div>
              </div>
            )}

            {promptState.kind === 'approval_required' && (
              <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#334155]">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p>
                    {profile?.approvalStatus === 'rejected' ||
                    profile?.approvalStatus === 'suspended'
                      ? 'Your learner account is not currently approved for course access or mobile money submissions. Review your account status for details.'
                      : 'Your learner registration is currently pending administrator approval. Once approved, you can enter the Learning Portal or submit MTN / Airtel Mobile Money payment for paid packages.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPromptState(null);
                    onNavigate?.('pending-approval');
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2.5 text-sm font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                >
                  <span>View Approval Status</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {promptState.kind === 'load_error' && (
              <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#334155]">
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-red-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <p>{promptState.message}</p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setPromptState(null);
                      void loadTierAccess();
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#07152B]/20 px-4 py-2 text-xs font-semibold text-[#030B1C] hover:border-[#D99B13] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPromptState(null);
                      onNavigate?.('dashboard');
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#030B1C] px-4 py-2 text-xs font-bold text-[#F4BE2C] hover:bg-[#0B1B36] cursor-pointer"
                  >
                    <span>Open Learning Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Instant LworxPay & Manual Merchant Fallback Checkout */}
      <PackageCheckoutModal
        targetPackage={manualPayPkg}
        activePackageName={activePackage?.name ?? null}
        merchantSettings={tierSummary?.merchantSettings ?? []}
        existingPayment={manualInspectPayment}
        defaultPayerPhone={
          (tierSummary?.paymentRecords ?? []).find((p) => p.payer_phone)?.payer_phone ??
          null
        }
        onClose={() => {
          setManualPayPkg(null);
          setManualInspectPayment(null);
        }}
        onRefreshWorkspace={loadTierAccess}
        onOpenPackageChat={() => onNavigate?.('dashboard')}
      />
    </div>
  );
};

