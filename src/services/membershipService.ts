import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabaseConfig';
import {
  getLearnerSafePaymentIssueSummary,
  inspectUgandaPhoneInput,
  ManualMobileMoneyNetwork,
} from '../lib/manualPaymentValidation';
import {
  AdminChatMessageRow,
  AdminChatRoomRow,
  AdminCourseRow,
  AdminEnrollmentRow,
  AdminLessonProgressRow,
  AdminLessonRow,
  AdminModuleRow,
  AdminResourceRow,
} from './adminService';

export type { ManualMobileMoneyNetwork };
export { getLearnerSafePaymentIssueSummary, inspectUgandaPhoneInput };

export type OfficialPackageCode = 'free_pool' | 'full_course' | 'psychological_course';

export type MembershipStatus =
  | 'active'
  | 'suspended'
  | 'superseded'
  | 'revoked'
  | 'expired';

export type MembershipSource =
  | 'approval_default'
  | 'admin_assigned'
  | 'upgrade_approved'
  | 'manual_payment'
  | 'lworxpay_payment'
  | 'kawrie_payment'
  | 'downgrade'
  | 'restored'
  | 'backfill';

export type PaymentMethodDb =
  | 'mtn_momo'
  | 'airtel_money'
  | 'lworxpay'
  | 'kawrie_pay'
  | 'bank_transfer'
  | 'cash'
  | 'waiver'
  | 'other';

export type PaymentVerificationStatus =
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'cancelled'
  | 'failed'
  | 'reversed';

export type UpgradeRequestStatus =
  | 'pending'
  | 'payment_submitted'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export type MembershipHistoryAction =
  | 'assigned_default'
  | 'activated'
  | 'upgraded'
  | 'downgraded'
  | 'reassigned'
  | 'suspended'
  | 'revoked'
  | 'restored'
  | 'backfilled';

export interface OfficialCourseProductMeta {
  code: OfficialPackageCode;
  name: string;
  priceUgx: number;
  badgeLabel: string;
  roomSlug: string;
  roomName: string;
  shortDescription: string;
}

export const OFFICIAL_COURSE_CATALOG: OfficialCourseProductMeta[] = [
  {
    code: 'free_pool',
    name: 'Free Course',
    priceUgx: 0,
    badgeLabel: 'FREE POOL',
    roomSlug: 'general-community-chat',
    roomName: 'General Community Chat',
    shortDescription:
      'Default entry lobby assigned on approval. Includes foundational Forex orientation lessons, public resources, and General Community Chat.',
  },
  {
    code: 'psychological_course',
    name: 'Psychological Course',
    priceUgx: 100000,
    badgeLabel: 'PSYCHOLOGICAL COURSE',
    roomSlug: 'psychological-course-chat',
    roomName: 'Psychological Course Chat',
    shortDescription:
      'Specialized trading psychology & execution discipline curriculum covering emotional control, drawdown recovery, and Psychological Course Chat.',
  },
  {
    code: 'full_course',
    name: 'Full Course',
    priceUgx: 200000,
    badgeLabel: 'FULL COURSE',
    roomSlug: 'full-course-chat',
    roomName: 'Full Course Chat',
    shortDescription:
      'Complete technical & execution curriculum covering market structure, supply & demand, fair value gaps, risk management, and Full Course Chat.',
  },
];

export const PAYMENT_METHOD_OPTIONS: { value: PaymentMethodDb; label: string }[] = [
  { value: 'mtn_momo', label: 'MTN Mobile Money' },
  { value: 'airtel_money', label: 'Airtel Money' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash Receipt' },
  { value: 'waiver', label: 'Authorized Waiver' },
  { value: 'other', label: 'Other Verified Channel' },
];

export interface MembershipPackageRow {
  id: string;
  code: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  price_ugx: number;
  currency: string;
  badge_label: string;
  features: string[];
  payment_instructions: string;
  is_default_on_approval: boolean;
  is_system_package: boolean;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PackageCourseRow {
  id: string;
  package_id: string;
  course_id: string;
  sort_order: number;
  created_at: string;
}

export interface MemberMembershipRow {
  id: string;
  user_id: string;
  package_id: string;
  status: MembershipStatus;
  source: MembershipSource;
  assigned_by: string | null;
  payment_record_id: string | null;
  upgrade_request_id: string | null;
  notes: string;
  started_at: string;
  ended_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentRecordRow {
  id: string;
  user_id: string;
  package_id: string;
  upgrade_request_id: string | null;
  amount_ugx: number;
  currency: string;
  payment_method: PaymentMethodDb;
  external_reference: string;
  provider?: 'manual' | 'lworxpay' | 'kawrie';
  merchant_reference?: string | null;
  lworxpay_reference?: string | null;
  kawrie_reference?: string | null;
  idempotency_key?: string | null;
  provider_status?: string;
  failure_reason?: string;
  reversed_at?: string | null;
  review_flagged?: boolean;
  flagged_reason?: string;
  flagged_by?: string | null;
  flagged_at?: string | null;
  rejection_reason?: string;
  rejected_by?: string | null;
  rejected_at?: string | null;
  learner_note?: string;
  cancelled_at?: string | null;
  fallback_triggered?: boolean;
  fallback_triggered_at?: string | null;
  fallback_source_payment_id?: string | null;
  payer_name: string;
  payer_phone: string;
  paid_at: string | null;
  verification_status: PaymentVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  verification_notes: string;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentMerchantSettingRow {
  id: string;
  network: ManualMobileMoneyNetwork;
  display_name: string;
  merchant_code: string;
  merchant_account_name: string;
  instructions: string;
  is_active: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type MemberNotificationEventType =
  | 'payment_submitted'
  | 'payment_verified'
  | 'payment_rejected'
  | 'payment_flagged'
  | 'payment_cancelled'
  | 'payment_failed'
  | 'payment_reversed'
  | 'membership_activated';

export interface MemberNotificationRow {
  id: string;
  user_id: string;
  category: 'payment' | 'membership' | 'account';
  event_type: MemberNotificationEventType;
  title: string;
  body: string;
  related_payment_id: string | null;
  related_package_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubmitManualPaymentResult {
  ok: true;
  payment_record_id: string;
  upgrade_request_id: string;
  payment_reference: string;
  payer_phone: string;
  amount_ugx: number;
  currency: 'UGX';
  package_id: string;
  package_code: string;
  package_name: string;
  payment_method: ManualMobileMoneyNetwork;
  merchant_account_name: string;
  verification_status: 'pending';
  submitted_at?: string;
}

export interface UpgradeRequestRow {
  id: string;
  user_id: string;
  current_package_id: string | null;
  requested_package_id: string;
  quoted_price_ugx: number;
  status: UpgradeRequestStatus;
  preferred_contact: string;
  payment_channel: string;
  payment_reference: string;
  learner_note: string;
  admin_notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MembershipHistoryRow {
  id: string;
  user_id: string;
  from_package_id: string | null;
  to_package_id: string | null;
  membership_id: string | null;
  payment_record_id: string | null;
  upgrade_request_id: string | null;
  action: MembershipHistoryAction;
  actor_id: string | null;
  reason: string;
  created_at: string;
}

export interface ExtendedChatRoomRow extends Omit<AdminChatRoomRow, 'room_scope'> {
  room_scope: 'general' | 'course' | 'package';
  package_id?: string | null;
  is_system_room?: boolean;
}

export interface ExtendedResourceRow extends Omit<AdminResourceRow, 'access_level'> {
  access_level: AdminResourceRow['access_level'] | 'package_only';
  package_id?: string | null;
}

export interface AdminMembershipSnapshot {
  packages: MembershipPackageRow[];
  packageCourses: PackageCourseRow[];
  memberships: MemberMembershipRow[];
  paymentRecords: PaymentRecordRow[];
  upgradeRequests: UpgradeRequestRow[];
  history: MembershipHistoryRow[];
  merchantSettings: PaymentMerchantSettingRow[];
}

export interface RoomParticipantInfo {
  user_id: string;
  display_name: string;
  is_admin: boolean;
}

export interface AdminMembershipLoadResult {
  snapshot: AdminMembershipSnapshot | null;
  supportsMultiMembership: boolean;
  schemaWarning: string | null;
}

export interface LearnerPortalSnapshot {
  packages: MembershipPackageRow[];
  packageCourses: PackageCourseRow[];
  memberships: MemberMembershipRow[];
  paymentRecords: PaymentRecordRow[];
  upgradeRequests: UpgradeRequestRow[];
  merchantSettings: PaymentMerchantSettingRow[];
  notifications: MemberNotificationRow[];
  courses: AdminCourseRow[];
  modules: AdminModuleRow[];
  lessons: AdminLessonRow[];
  enrollments: AdminEnrollmentRow[];
  lessonProgress: AdminLessonProgressRow[];
  chatRooms: ExtendedChatRoomRow[];
  resources: ExtendedResourceRow[];
  supportsMultiMembership: boolean;
  schemaWarning: string | null;
}

export const EMPTY_ADMIN_MEMBERSHIP_SNAPSHOT: AdminMembershipSnapshot = {
  packages: [],
  packageCourses: [],
  memberships: [],
  paymentRecords: [],
  upgradeRequests: [],
  history: [],
  merchantSettings: [],
};

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase client is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
  }
  return client;
}

function isMissingRelationError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && msg.includes('does not exist'))
  );
}

function isMissingRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

function mapMembershipDbError(
  error: { code?: string; message?: string } | null,
  fallback: string
): Error {
  if (!error) return new Error(fallback);
  const msg = error.message ?? fallback;
  if (error.code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return new Error(
      'Permission denied by Supabase Row Level Security. Ensure your account is signed in and approved.'
    );
  }
  if (error.code === '23505') {
    if (msg.includes('uq_member_memberships_one_active_per_user')) {
      return new Error(
        'A learner can only hold one active package at a time. Switch packages instead of creating a duplicate active membership.'
      );
    }
    if (msg.includes('uq_upgrade_requests_one_open_per_user')) {
      return new Error('An open upgrade request already exists for this learner.');
    }
    if (msg.includes('uq_payment_records_manual_network_txid')) {
      return new Error(
        'This payment reference already exists on the selected mobile money network.'
      );
    }
    return new Error(`Duplicate record conflict: ${msg}`);
  }
  if (error.code === '23514') {
    return new Error(`Database validation failed: ${msg}`);
  }
  return new Error(msg || fallback);
}

export function formatPackagePriceUgx(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'UGX 0';
  return `UGX ${amount.toLocaleString('en-US')}`;
}

export function formatPaymentMethodLabel(method: string): string {
  if (method === 'lworxpay') return 'LworxPay Mobile Money';
  if (method === 'kawrie_pay') return 'Kawrie Pay (Historical)';
  return (
    PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === method)?.label ??
    method.replace(/_/g, ' ')
  );
}

export function formatPaymentProviderLabel(provider?: string): string {
  if (provider === 'lworxpay') return 'Automated (LworxPay)';
  if (provider === 'kawrie') return 'Kawrie Pay (Historical)';
  return 'Manual Merchant';
}

export function isMembershipCurrentlyActive(m: MemberMembershipRow): boolean {
  if (m.status !== 'active') return false;
  if (!m.expires_at) return true;
  const exp = new Date(m.expires_at).getTime();
  return Number.isNaN(exp) || exp > Date.now();
}

export async function fetchAdminMembershipSnapshot(): Promise<AdminMembershipLoadResult> {
  if (!isSupabaseConfigured) {
    return {
      snapshot: null,
      supportsMultiMembership: false,
      schemaWarning: 'Supabase client environment variables are not configured.',
    };
  }

  const client = requireClient();

  const [
    packagesRes,
    packageCoursesRes,
    membershipsRes,
    paymentsRes,
    requestsRes,
    historyRes,
    roomColumnProbeRes,
    merchantSettingsRes,
  ] = await Promise.all([
    client
      .from('membership_packages')
      .select(
        'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
      )
      .order('sort_order', { ascending: true }),
    client
      .from('package_courses')
      .select('id, package_id, course_id, sort_order, created_at')
      .order('sort_order', { ascending: true }),
    client
      .from('member_memberships')
      .select(
        'id, user_id, package_id, status, source, assigned_by, payment_record_id, upgrade_request_id, notes, started_at, ended_at, expires_at, created_at, updated_at'
      )
      .order('started_at', { ascending: false }),
    client
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, provider, merchant_reference, lworxpay_reference, idempotency_key, provider_status, failure_reason, reversed_at, review_flagged, flagged_reason, flagged_by, flagged_at, rejection_reason, rejected_by, rejected_at, learner_note, cancelled_at, fallback_triggered, fallback_triggered_at, fallback_source_payment_id, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
      )
      .order('created_at', { ascending: false }),
    client
      .from('upgrade_requests')
      .select(
        'id, user_id, current_package_id, requested_package_id, quoted_price_ugx, status, preferred_contact, payment_channel, payment_reference, learner_note, admin_notes, reviewed_by, reviewed_at, created_at, updated_at'
      )
      .order('created_at', { ascending: false }),
    client
      .from('membership_history')
      .select(
        'id, user_id, from_package_id, to_package_id, membership_id, payment_record_id, upgrade_request_id, action, actor_id, reason, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(500),
    client.from('chat_rooms').select('id, package_id').limit(1),
    client
      .from('payment_merchant_settings')
      .select(
        'id, network, display_name, merchant_code, merchant_account_name, instructions, is_active, updated_by, created_at, updated_at'
      )
      .order('network', { ascending: true }),
  ]);

  let paymentRowsData: PaymentRecordRow[] = (paymentsRes.data ?? []) as PaymentRecordRow[];
  let paymentRowsError = paymentsRes.error;
  if (paymentsRes.error && isMissingColumnError(paymentsRes.error)) {
    const fallbackPaymentsRes = await client
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
      )
      .order('created_at', { ascending: false });
    paymentRowsData = (fallbackPaymentsRes.data ?? []) as PaymentRecordRow[];
    paymentRowsError = fallbackPaymentsRes.error;
  }

  const manualMigrationPending =
    isMissingRelationError(merchantSettingsRes.error) ||
    isMissingColumnError(paymentsRes.error);

  const firstMissing = [
    packagesRes.error,
    packageCoursesRes.error,
    membershipsRes.error,
    paymentRowsError,
    requestsRes.error,
    historyRes.error,
  ].find((e) => isMissingRelationError(e));

  if (firstMissing) {
    return {
      snapshot: null,
      supportsMultiMembership: false,
      schemaWarning:
        'Membership & payment tables are not yet provisioned in Supabase. Apply migrations 0003 through 0009 to activate membership and manual mobile money management.',
    };
  }

  const firstFatal = [
    packagesRes.error,
    packageCoursesRes.error,
    membershipsRes.error,
    paymentRowsError,
    requestsRes.error,
    historyRes.error,
  ].find(Boolean);

  if (firstFatal) {
    throw mapMembershipDbError(firstFatal, 'Failed to load membership and payment records.');
  }

  if (merchantSettingsRes.error && !isMissingRelationError(merchantSettingsRes.error)) {
    throw mapMembershipDbError(
      merchantSettingsRes.error,
      'Failed to load merchant payment settings.'
    );
  }

  const hasPackageRoomSupport = !isMissingColumnError(roomColumnProbeRes.error);

  let schemaWarning: string | null = null;
  if (!hasPackageRoomSupport) {
    schemaWarning =
      'Migrations 0004/0005 for package-bound chat rooms and Realtime participant lookup are pending on the database.';
  } else if (manualMigrationPending) {
    schemaWarning =
      'Migration 0009_manual_mobile_money_payments.sql is pending on Supabase. Apply it before accepting or verifying MTN/Airtel merchant payments.';
  }

  return {
    snapshot: {
      packages: (packagesRes.data ?? []) as MembershipPackageRow[],
      packageCourses: (packageCoursesRes.data ?? []) as PackageCourseRow[],
      memberships: (membershipsRes.data ?? []) as MemberMembershipRow[],
      paymentRecords: paymentRowsData,
      upgradeRequests: (requestsRes.data ?? []) as UpgradeRequestRow[],
      history: (historyRes.data ?? []) as MembershipHistoryRow[],
      merchantSettings: isMissingRelationError(merchantSettingsRes.error)
        ? []
        : ((merchantSettingsRes.data ?? []) as PaymentMerchantSettingRow[]),
    },
    supportsMultiMembership: hasPackageRoomSupport,
    schemaWarning,
  };
}

export async function switchLearnerPackageDirectly(input: {
  userId: string;
  packageId: string;
  packageName?: string;
  verificationNotes?: string;
  paymentTimestamp?: string;
  expiresAt?: string | null;
  upgradeRequestId?: string | null;
}): Promise<MemberMembershipRow> {
  const client = requireClient();

  if (input.expiresAt) {
    const parsedExp = new Date(input.expiresAt);
    if (Number.isNaN(parsedExp.getTime())) {
      throw new Error('Please enter a valid expiry date or leave it blank.');
    }
    if (parsedExp.getTime() <= Date.now()) {
      throw new Error('Optional expiry date must be in the future.');
    }
  }

  let formattedPaidAt = '';
  if (input.paymentTimestamp && input.paymentTimestamp.trim()) {
    const parsedPaid = new Date(input.paymentTimestamp);
    if (Number.isNaN(parsedPaid.getTime())) {
      throw new Error('Please enter a valid payment timestamp or leave it blank.');
    }
    formattedPaidAt = parsedPaid.toISOString();
  }

  const baseNote =
    input.verificationNotes?.trim() ||
    `Switched to ${input.packageName || 'selected package'} by administrator.`;
  const fullReason = formattedPaidAt
    ? `${baseNote} (Payment timestamp: ${formattedPaidAt})`
    : baseNote;

  const { data, error } = await client.rpc('admin_assign_membership', {
    p_user_id: input.userId,
    p_package_id: input.packageId,
    p_reason: fullReason,
    p_payment_record_id: null,
    p_upgrade_request_id: input.upgradeRequestId ?? null,
    p_expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
  });

  if (error) {
    if (
      (error.message ?? '').toLowerCase().includes('require a verified payment record')
    ) {
      throw new Error(
        'Database migration 0006_direct_admin_package_switch.sql is required on Supabase to switch paid packages directly without payment verification.'
      );
    }
    throw mapMembershipDbError(
      error,
      `Failed to switch learner to ${input.packageName || 'selected package'}.`
    );
  }
  return data as MemberMembershipRow;
}

export async function assignFreePackageMembership(input: {
  userId: string;
  packageId: string;
  reason?: string;
  hasOtherActiveMemberships?: boolean;
  supportsMultiMembership?: boolean;
}): Promise<MemberMembershipRow> {
  return switchLearnerPackageDirectly({
    userId: input.userId,
    packageId: input.packageId,
    packageName: 'Free Course',
    verificationNotes:
      input.reason?.trim() || 'Switched to Free Course (free_pool) by administrator.',
  });
}

export async function recordPendingPayment(input: {
  userId: string;
  packageId: string;
  amountUgx: number;
  paymentMethod: PaymentMethodDb;
  externalReference: string;
  payerName?: string;
  payerPhone?: string;
  paidAt?: string;
  upgradeRequestId?: string | null;
  verificationNotes?: string;
}): Promise<PaymentRecordRow> {
  const client = requireClient();
  const ref = input.externalReference.trim();
  if (ref.length < 2) {
    throw new Error('A valid payment reference (at least 2 characters) is required.');
  }

  const { data, error } = await client
    .from('payment_records')
    .insert({
      user_id: input.userId,
      package_id: input.packageId,
      upgrade_request_id: input.upgradeRequestId || null,
      amount_ugx: Math.max(0, Math.round(input.amountUgx)),
      currency: 'UGX',
      payment_method: input.paymentMethod,
      external_reference: ref,
      payer_name: input.payerName?.trim() ?? '',
      payer_phone: input.payerPhone?.trim() ?? '',
      paid_at: input.paidAt ? new Date(input.paidAt).toISOString() : null,
      verification_status: 'pending',
      verification_notes: input.verificationNotes?.trim() ?? '',
    })
    .select(
      'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(
      error,
      'Failed to record pending payment (no package access granted).'
    );
  }
  return data as PaymentRecordRow;
}

export async function verifyAndActivatePaidMembership(input: {
  userId: string;
  packageId: string;
  packagePriceUgx: number;
  amountUgx: number;
  paymentMethod: PaymentMethodDb;
  externalReference: string;
  payerName?: string;
  payerPhone?: string;
  paidAt?: string;
  upgradeRequestId?: string | null;
  verificationNotes?: string;
  expiresAt?: string | null;
  hasOtherActiveMemberships?: boolean;
  supportsMultiMembership?: boolean;
}): Promise<MemberMembershipRow> {
  const client = requireClient();

  const ref = input.externalReference.trim();
  if (ref.length < 2) {
    throw new Error('A valid payment reference is required for payment verification.');
  }

  const cleanAmount = Math.max(0, Math.round(input.amountUgx));
  if (input.paymentMethod !== 'waiver' && cleanAmount < input.packagePriceUgx) {
    throw new Error(
      `Verified payment amount (${formatPackagePriceUgx(cleanAmount)}) is below package price (${formatPackagePriceUgx(input.packagePriceUgx)}).`
    );
  }

  const { data, error } = await client.rpc('admin_verify_payment_and_assign_membership', {
    p_user_id: input.userId,
    p_package_id: input.packageId,
    p_amount_ugx: cleanAmount,
    p_payment_method: input.paymentMethod,
    p_external_reference: ref,
    p_payer_name: input.payerName?.trim() ?? '',
    p_payer_phone: input.payerPhone?.trim() ?? '',
    p_paid_at: input.paidAt ? new Date(input.paidAt).toISOString() : new Date().toISOString(),
    p_upgrade_request_id: input.upgradeRequestId || null,
    p_verification_notes: input.verificationNotes?.trim() ?? '',
    p_expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
  });

  if (error) {
    throw mapMembershipDbError(error, 'Failed to verify payment and activate package.');
  }
  return data as MemberMembershipRow;
}

export async function verifyExistingPaymentAndActivate(input: {
  paymentRecordId: string;
  verificationNotes?: string;
  expiresAt?: string | null;
}): Promise<MemberMembershipRow> {
  const client = requireClient();
  const { data, error } = await client.rpc(
    'admin_verify_existing_payment_and_activate',
    {
      p_payment_record_id: input.paymentRecordId,
      p_verification_notes: input.verificationNotes?.trim() ?? '',
      p_expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
    }
  );

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0010_harden_manual_payments.sql to verify existing pending payments.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to verify existing payment and activate package.');
  }
  return data as MemberMembershipRow;
}

export async function adminApproveManualPayment(input: {
  paymentRecordId: string;
  verificationNotes?: string;
  expiresAt?: string | null;
  verifiedReference?: string;
}): Promise<MemberMembershipRow> {
  const client = requireClient();
  const { data, error } = await client.rpc('admin_approve_manual_payment', {
    p_payment_record_id: input.paymentRecordId,
    p_verification_notes: input.verificationNotes?.trim() ?? '',
    p_expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
    p_paid_at: null,
    p_verified_reference: input.verifiedReference?.trim() || null,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0017_auto_approve_and_phone_manual_payments.sql to verify and approve manual mobile money payments.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to verify and approve payment.');
  }
  return data as MemberMembershipRow;
}

export async function adminRejectManualPayment(input: {
  paymentRecordId: string;
  reason: string;
}): Promise<PaymentRecordRow> {
  const client = requireClient();
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    throw new Error('A clear rejection reason is required.');
  }

  const { data, error } = await client.rpc('admin_reject_manual_payment', {
    p_payment_record_id: input.paymentRecordId,
    p_reason: cleanReason,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0009_manual_mobile_money_payments.sql to reject manual mobile money payments.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to reject payment record.');
  }
  return data as PaymentRecordRow;
}

export async function adminFlagManualPayment(input: {
  paymentRecordId: string;
  reason: string;
}): Promise<PaymentRecordRow> {
  const client = requireClient();
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    throw new Error('Provide an explanation before flagging this payment for review.');
  }

  const { data, error } = await client.rpc('admin_flag_manual_payment', {
    p_payment_record_id: input.paymentRecordId,
    p_reason: cleanReason,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0009_manual_mobile_money_payments.sql to flag payments for review.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to flag payment for review.');
  }
  return data as PaymentRecordRow;
}

export async function adminUpsertMerchantSetting(input: {
  network: ManualMobileMoneyNetwork;
  displayName: string;
  merchantCode: string;
  merchantAccountName: string;
  instructions: string;
  isActive: boolean;
}): Promise<PaymentMerchantSettingRow> {
  const client = requireClient();
  const codeClean = input.merchantCode.trim();
  if (input.isActive && codeClean.length < 3) {
    throw new Error(
      `Enter your official ${input.displayName} merchant code (at least 3 characters) before activating.`
    );
  }

  const { data, error } = await client.rpc('admin_upsert_merchant_payment_setting', {
    p_network: input.network,
    p_display_name: input.displayName.trim(),
    p_merchant_code: codeClean,
    p_merchant_account_name: input.merchantAccountName.trim() || 'DWAYZ Forex Academy',
    p_instructions: input.instructions.trim(),
    p_is_active: input.isActive,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0009_manual_mobile_money_payments.sql to configure MTN/Airtel merchant codes.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to update merchant payment configuration.');
  }
  return data as PaymentMerchantSettingRow;
}

export async function rejectPaymentRecord(input: {
  paymentRecordId: string;
  reason: string;
}): Promise<PaymentRecordRow> {
  return adminRejectManualPayment(input);
}

export async function setIndividualMembershipStatus(input: {
  userId: string;
  packageId: string;
  nextStatus: 'active' | 'suspended' | 'revoked';
  reason: string;
}): Promise<MemberMembershipRow> {
  const client = requireClient();
  const cleanReason = input.reason.trim();
  if ((input.nextStatus === 'suspended' || input.nextStatus === 'revoked') && !cleanReason) {
    throw new Error('A reason is required when suspending or revoking a course membership.');
  }

  const { data, error } = await client.rpc('admin_set_individual_membership_status', {
    p_user_id: input.userId,
    p_package_id: input.packageId,
    p_next_status: input.nextStatus,
    p_reason: cleanReason,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0005_independent_course_memberships.sql to suspend, revoke, or restore individual course memberships.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to update individual course membership status.');
  }
  return data as MemberMembershipRow;
}

export async function rejectUpgradeRequest(input: {
  requestId: string;
  reason: string;
}): Promise<UpgradeRequestRow> {
  const client = requireClient();
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    throw new Error('A rejection reason is required.');
  }

  const { data, error } = await client.rpc('admin_reject_upgrade_request', {
    p_request_id: input.requestId,
    p_reason: cleanReason,
  });

  if (error) {
    throw mapMembershipDbError(error, 'Failed to reject access request.');
  }
  return data as UpgradeRequestRow;
}

export async function fetchLearnerPortalSnapshot(
  userId: string
): Promise<LearnerPortalSnapshot> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase environment variables are not configured.');
  }
  const client = requireClient();

  const [
    coursesRes,
    modulesRes,
    lessonsRes,
    enrollmentsRes,
    progressRes,
    roomsResWithPkg,
    resourcesResWithPkg,
    packagesRes,
    packageCoursesRes,
    membershipsRes,
    paymentsRes,
    requestsRes,
    merchantSettingsRes,
    notificationsRes,
  ] = await Promise.all([
    client
      .from('courses')
      .select(
        'id, slug, title, subtitle, description, level, price_ugx, sort_order, thumbnail_bucket, thumbnail_path, is_published, is_archived, archived_at, archived_by, created_by, created_at, updated_at'
      )
      .order('sort_order', { ascending: true }),
    client
      .from('modules')
      .select('id, course_id, module_order, title, description, is_published, created_at, updated_at')
      .order('module_order', { ascending: true }),
    client
      .from('lessons')
      .select(
        'id, course_id, module_id, lesson_order, title, summary, content_markdown, content_type, storage_bucket, storage_path, duration_minutes, is_preview, is_published, created_at, updated_at'
      )
      .order('lesson_order', { ascending: true }),
    client
      .from('enrollments')
      .select('id, user_id, course_id, status, granted_by, enrolled_at, expires_at, created_at, updated_at')
      .eq('user_id', userId),
    client
      .from('lesson_progress')
      .select(
        'id, user_id, course_id, lesson_id, completed, progress_percent, last_accessed_at, completed_at, created_at, updated_at'
      )
      .eq('user_id', userId),
    client
      .from('chat_rooms')
      .select(
        'id, slug, name, description, room_scope, course_id, package_id, is_system_room, is_active, is_locked, created_by, created_at, updated_at'
      )
      .order('created_at', { ascending: true }),
    client
      .from('resources')
      .select(
        'id, course_id, module_id, title, category, description, resource_type, storage_bucket, storage_path, external_url, file_name, mime_type, file_size_bytes, access_level, package_id, is_published, uploaded_by, created_at, updated_at'
      )
      .order('created_at', { ascending: false }),
    client
      .from('membership_packages')
      .select(
        'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
      )
      .order('sort_order', { ascending: true }),
    client
      .from('package_courses')
      .select('id, package_id, course_id, sort_order, created_at')
      .order('sort_order', { ascending: true }),
    client
      .from('member_memberships')
      .select(
        'id, user_id, package_id, status, source, assigned_by, payment_record_id, upgrade_request_id, notes, started_at, ended_at, expires_at, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('started_at', { ascending: false }),
    client
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, provider, merchant_reference, lworxpay_reference, idempotency_key, provider_status, failure_reason, reversed_at, review_flagged, flagged_reason, flagged_by, flagged_at, rejection_reason, rejected_by, rejected_at, learner_note, cancelled_at, fallback_triggered, fallback_triggered_at, fallback_source_payment_id, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    client
      .from('upgrade_requests')
      .select(
        'id, user_id, current_package_id, requested_package_id, quoted_price_ugx, status, preferred_contact, payment_channel, payment_reference, learner_note, admin_notes, reviewed_by, reviewed_at, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    client.rpc('get_active_manual_payment_instructions'),
    client
      .from('member_notifications')
      .select(
        'id, user_id, category, event_type, title, body, related_payment_id, related_package_id, is_read, read_at, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if (coursesRes.error) throw mapMembershipDbError(coursesRes.error, 'Failed to load courses.');
  if (modulesRes.error) throw mapMembershipDbError(modulesRes.error, 'Failed to load modules.');
  if (lessonsRes.error) throw mapMembershipDbError(lessonsRes.error, 'Failed to load lessons.');
  if (enrollmentsRes.error) {
    throw mapMembershipDbError(enrollmentsRes.error, 'Failed to load enrollments.');
  }
  if (progressRes.error) {
    throw mapMembershipDbError(progressRes.error, 'Failed to load lesson progress.');
  }

  let chatRoomsData: ExtendedChatRoomRow[] = [];
  let supportsMultiMembership = true;

  if (roomsResWithPkg.error && isMissingColumnError(roomsResWithPkg.error)) {
    supportsMultiMembership = false;
    const roomsFallback = await client
      .from('chat_rooms')
      .select(
        'id, slug, name, description, room_scope, course_id, is_active, is_locked, created_by, created_at, updated_at'
      )
      .order('created_at', { ascending: true });
    if (roomsFallback.error) {
      throw mapMembershipDbError(roomsFallback.error, 'Failed to load chat rooms.');
    }
    chatRoomsData = (roomsFallback.data ?? []) as ExtendedChatRoomRow[];
  } else if (roomsResWithPkg.error) {
    throw mapMembershipDbError(roomsResWithPkg.error, 'Failed to load chat rooms.');
  } else {
    chatRoomsData = (roomsResWithPkg.data ?? []) as ExtendedChatRoomRow[];
  }

  let resourcesData: ExtendedResourceRow[] = [];
  if (resourcesResWithPkg.error && isMissingColumnError(resourcesResWithPkg.error)) {
    const resFallback = await client
      .from('resources')
      .select(
        'id, course_id, module_id, title, category, description, resource_type, storage_bucket, storage_path, external_url, file_name, mime_type, file_size_bytes, access_level, is_published, uploaded_by, created_at, updated_at'
      )
      .order('created_at', { ascending: false });
    if (resFallback.error) {
      throw mapMembershipDbError(resFallback.error, 'Failed to load resources.');
    }
    resourcesData = (resFallback.data ?? []) as ExtendedResourceRow[];
  } else if (resourcesResWithPkg.error) {
    throw mapMembershipDbError(resourcesResWithPkg.error, 'Failed to load resources.');
  } else {
    resourcesData = (resourcesResWithPkg.data ?? []) as ExtendedResourceRow[];
  }

  let learnerPaymentsData: PaymentRecordRow[] = (paymentsRes.data ?? []) as PaymentRecordRow[];
  let learnerPaymentsError = paymentsRes.error;
  if (paymentsRes.error && isMissingColumnError(paymentsRes.error)) {
    const fallbackLearnerPayments = await client
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    learnerPaymentsData = (fallbackLearnerPayments.data ?? []) as PaymentRecordRow[];
    learnerPaymentsError = fallbackLearnerPayments.error;
  }

  const membershipMissing = [
    packagesRes.error,
    packageCoursesRes.error,
    membershipsRes.error,
    learnerPaymentsError,
    requestsRes.error,
  ].some((e) => isMissingRelationError(e));

  if (merchantSettingsRes.error) {
    if (isMissingRpcError(merchantSettingsRes.error)) {
      throw new Error(
        'Mobile money payment instructions RPC (get_active_manual_payment_instructions) is missing or unavailable. Ensure migration 0010_harden_manual_payments.sql has been applied.'
      );
    }
    throw mapMembershipDbError(
      merchantSettingsRes.error,
      'Failed to load mobile money payment instructions.'
    );
  }

  const rawInstructions = (merchantSettingsRes.data ?? []) as Array<{
    network: ManualMobileMoneyNetwork;
    display_name: string;
    merchant_code: string;
    merchant_account_name: string;
    instructions: string;
  }>;
  const activeMerchantInstructions: PaymentMerchantSettingRow[] = rawInstructions.map((row) => ({
    id: row.network,
    network: row.network,
    display_name: row.display_name,
    merchant_code: row.merchant_code,
    merchant_account_name: row.merchant_account_name,
    instructions: row.instructions,
    is_active: true,
    updated_by: null,
    created_at: '',
    updated_at: '',
  }));

  const manualPaymentSchemaPending =
    isMissingRelationError(notificationsRes.error) ||
    isMissingColumnError(paymentsRes.error);

  if (notificationsRes.error && !isMissingRelationError(notificationsRes.error)) {
    throw mapMembershipDbError(
      notificationsRes.error,
      'Failed to load payment notifications.'
    );
  }

  let schemaWarning: string | null = null;
  if (membershipMissing) {
    schemaWarning =
      'Membership package tables are not yet provisioned on Supabase (migrations 0003 & 0005). Showing course enrollments authorized by RLS.';
  } else {
    const membershipError = [
      packagesRes.error,
      packageCoursesRes.error,
      membershipsRes.error,
      learnerPaymentsError,
      requestsRes.error,
    ].find(Boolean);
    if (membershipError) {
      throw mapMembershipDbError(membershipError, 'Failed to load learner memberships.');
    }
    if (!supportsMultiMembership) {
      schemaWarning =
        'Database migrations 0004/0005 for package-bound chat rooms and live participant names are pending.';
    } else if (manualPaymentSchemaPending) {
      schemaWarning =
        'Migrations 0009/0010 for manual mobile money payments and alerts are pending on Supabase.';
    }
  }

  return {
    packages: membershipMissing ? [] : ((packagesRes.data ?? []) as MembershipPackageRow[]),
    packageCourses: membershipMissing
      ? []
      : ((packageCoursesRes.data ?? []) as PackageCourseRow[]),
    memberships: membershipMissing ? [] : ((membershipsRes.data ?? []) as MemberMembershipRow[]),
    paymentRecords: membershipMissing ? [] : learnerPaymentsData,
    upgradeRequests: membershipMissing ? [] : ((requestsRes.data ?? []) as UpgradeRequestRow[]),
    merchantSettings: activeMerchantInstructions,
    notifications: isMissingRelationError(notificationsRes.error)
      ? []
      : ((notificationsRes.data ?? []) as MemberNotificationRow[]),
    courses: (coursesRes.data ?? []) as AdminCourseRow[],
    modules: (modulesRes.data ?? []) as AdminModuleRow[],
    lessons: (lessonsRes.data ?? []) as AdminLessonRow[],
    enrollments: (enrollmentsRes.data ?? []) as AdminEnrollmentRow[],
    lessonProgress: (progressRes.data ?? []) as AdminLessonProgressRow[],
    chatRooms: chatRoomsData,
    resources: resourcesData,
    supportsMultiMembership,
    schemaWarning,
  };
}

export interface LearnerCourseTierAccessSummary {
  packages: MembershipPackageRow[];
  memberships: MemberMembershipRow[];
  paymentRecords: PaymentRecordRow[];
  merchantSettings: PaymentMerchantSettingRow[];
}

export async function fetchLearnerCourseTierAccess(
  userId: string
): Promise<LearnerCourseTierAccessSummary> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase environment variables are not configured.');
  }
  const client = requireClient();

  const [packagesRes, membershipsRes, paymentsRes, merchantInstructionsRes] =
    await Promise.all([
      client
        .from('membership_packages')
        .select(
          'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
        )
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      client
        .from('member_memberships')
        .select(
          'id, user_id, package_id, status, source, assigned_by, payment_record_id, upgrade_request_id, notes, started_at, ended_at, expires_at, created_at, updated_at'
        )
        .eq('user_id', userId)
        .order('started_at', { ascending: false }),
      client
        .from('payment_records')
        .select(
          'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, provider, merchant_reference, lworxpay_reference, idempotency_key, provider_status, failure_reason, reversed_at, review_flagged, flagged_reason, flagged_by, flagged_at, rejection_reason, rejected_by, rejected_at, learner_note, cancelled_at, fallback_triggered, fallback_triggered_at, fallback_source_payment_id, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      client.rpc('get_active_manual_payment_instructions'),
    ]);

  if (packagesRes.error) {
    if (isMissingRelationError(packagesRes.error)) {
      throw new Error('Membership packages are not yet provisioned on Supabase.');
    }
    throw mapMembershipDbError(packagesRes.error, 'Failed to load membership packages.');
  }

  if (membershipsRes.error && !isMissingRelationError(membershipsRes.error)) {
    throw mapMembershipDbError(membershipsRes.error, 'Failed to load active memberships.');
  }

  let paymentsData: PaymentRecordRow[] = (paymentsRes.data ?? []) as PaymentRecordRow[];
  if (paymentsRes.error && isMissingColumnError(paymentsRes.error)) {
    const fallbackPayments = await client
      .from('payment_records')
      .select(
        'id, user_id, package_id, upgrade_request_id, amount_ugx, currency, payment_method, external_reference, payer_name, payer_phone, paid_at, verification_status, verified_by, verified_at, verification_notes, recorded_by, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (fallbackPayments.error && !isMissingRelationError(fallbackPayments.error)) {
      throw mapMembershipDbError(fallbackPayments.error, 'Failed to load payment records.');
    }
    paymentsData = (fallbackPayments.data ?? []) as PaymentRecordRow[];
  } else if (paymentsRes.error && !isMissingRelationError(paymentsRes.error)) {
    throw mapMembershipDbError(paymentsRes.error, 'Failed to load payment records.');
  }

  if (merchantInstructionsRes.error) {
    if (isMissingRpcError(merchantInstructionsRes.error)) {
      throw new Error(
        'Mobile money payment instructions RPC (get_active_manual_payment_instructions) is missing or unavailable. Ensure migration 0010_harden_manual_payments.sql has been applied.'
      );
    }
    throw mapMembershipDbError(
      merchantInstructionsRes.error,
      'Failed to load mobile money payment instructions.'
    );
  }

  const rawInstructions = (merchantInstructionsRes.data ?? []) as Array<{
    network: ManualMobileMoneyNetwork;
    display_name: string;
    merchant_code: string;
    merchant_account_name: string;
    instructions: string;
  }>;

  const merchantSettings: PaymentMerchantSettingRow[] = rawInstructions.map((row) => ({
    id: row.network,
    network: row.network,
    display_name: row.display_name,
    merchant_code: row.merchant_code,
    merchant_account_name: row.merchant_account_name,
    instructions: row.instructions,
    is_active: true,
    updated_by: null,
    created_at: '',
    updated_at: '',
  }));

  return {
    packages: (packagesRes.data ?? []) as MembershipPackageRow[],
    memberships: isMissingRelationError(membershipsRes.error)
      ? []
      : ((membershipsRes.data ?? []) as MemberMembershipRow[]),
    paymentRecords: paymentsData,
    merchantSettings,
  };
}

export async function submitIndependentCourseRequest(input: {
  userId: string;
  requestedPackageId: string;
  paymentChannel: string;
  paymentReference: string;
  preferredContact: string;
  learnerNote: string;
}): Promise<UpgradeRequestRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('upgrade_requests')
    .insert({
      user_id: input.userId,
      requested_package_id: input.requestedPackageId,
      payment_channel: input.paymentChannel.trim(),
      payment_reference: input.paymentReference.trim(),
      preferred_contact: input.preferredContact.trim(),
      learner_note: input.learnerNote.trim(),
    })
    .select(
      'id, user_id, current_package_id, requested_package_id, quoted_price_ugx, status, preferred_contact, payment_channel, payment_reference, learner_note, admin_notes, reviewed_by, reviewed_at, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to submit course access request.');
  }
  return data as UpgradeRequestRow;
}

export async function cancelLearnerUpgradeRequest(
  requestId: string
): Promise<UpgradeRequestRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('upgrade_requests')
    .update({ status: 'cancelled' })
    .eq('id', requestId)
    .select(
      'id, user_id, current_package_id, requested_package_id, quoted_price_ugx, status, preferred_contact, payment_channel, payment_reference, learner_note, admin_notes, reviewed_by, reviewed_at, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to cancel course access request.');
  }
  return data as UpgradeRequestRow;
}

export async function fetchAuthorizedRoomMessages(
  roomId: string
): Promise<AdminChatMessageRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('chat_messages')
    .select(
      'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
    )
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    throw mapMembershipDbError(error, 'Failed to load messages for this room.');
  }
  return ((data ?? []) as AdminChatMessageRow[]).reverse();
}

export async function fetchRoomParticipants(
  roomId: string
): Promise<Map<string, RoomParticipantInfo>> {
  const client = requireClient();
  const map = new Map<string, RoomParticipantInfo>();
  if (!roomId) return map;

  const { data, error } = await client.rpc('get_room_participants', {
    p_room_id: roomId,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return map;
    }
    return map;
  }

  for (const row of (data ?? []) as RoomParticipantInfo[]) {
    if (row?.user_id) {
      map.set(row.user_id, row);
    }
  }
  return map;
}

export async function postLearnerChatMessage(input: {
  roomId: string;
  senderId: string;
  body: string;
}): Promise<AdminChatMessageRow> {
  const client = requireClient();
  const trimmed = input.body.trim();
  if (!trimmed) {
    throw new Error('Message cannot be empty.');
  }

  const { data, error } = await client
    .from('chat_messages')
    .insert({
      room_id: input.roomId,
      sender_id: input.senderId,
      body: trimmed,
    })
    .select(
      'id, room_id, sender_id, body, moderation_status, moderated_by, moderated_at, moderation_reason, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(
      error,
      'You are not authorized to post in this channel or the channel is locked.'
    );
  }
  return data as AdminChatMessageRow;
}

export async function upsertLearnerLessonProgress(input: {
  userId: string;
  courseId: string;
  lessonId: string;
  completed: boolean;
  progressPercent?: number;
}): Promise<AdminLessonProgressRow> {
  const client = requireClient();
  const pct = input.completed
    ? 100
    : Math.max(0, Math.min(99, Math.round(input.progressPercent ?? 25)));

  const { data, error } = await client
    .from('lesson_progress')
    .upsert(
      {
        user_id: input.userId,
        course_id: input.courseId,
        lesson_id: input.lessonId,
        completed: input.completed,
        progress_percent: pct,
      },
      { onConflict: 'user_id,lesson_id' }
    )
    .select(
      'id, user_id, course_id, lesson_id, completed, progress_percent, last_accessed_at, completed_at, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to save lesson progress.');
  }
  return data as AdminLessonProgressRow;
}

export async function resolveProtectedMediaUrl(input: {
  externalUrl?: string | null;
  storageBucket?: string | null;
  storagePath?: string | null;
}): Promise<string | null> {
  if (input.externalUrl) {
    return input.externalUrl;
  }
  if (!input.storageBucket || !input.storagePath) {
    return null;
  }
  const client = requireClient();
  if (input.storageBucket === 'academy-public-media') {
    const { data } = client.storage
      .from('academy-public-media')
      .getPublicUrl(input.storagePath);
    return data.publicUrl;
  }

  const { data, error } = await client.storage
    .from(input.storageBucket)
    .createSignedUrl(input.storagePath, 300);
  if (error) {
    throw new Error(error.message || 'Unable to generate short-lived signed media URL.');
  }
  return data.signedUrl;
}

export async function submitManualMobileMoneyPayment(input: {
  packageId: string;
  paymentMethod: ManualMobileMoneyNetwork;
  payerPhone: string;
  learnerNote?: string;
  fallbackSourcePaymentId?: string | null;
}): Promise<SubmitManualPaymentResult> {
  const client = requireClient();
  const phoneCheck = inspectUgandaPhoneInput(input.payerPhone);
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Enter a valid Ugandan mobile money number.');
  }

  let { data, error } = await client.rpc('submit_manual_mobile_money_payment', {
    p_package_id: input.packageId,
    p_payment_method: input.paymentMethod,
    p_payer_phone: phoneCheck.normalized,
    p_learner_note: input.learnerNote?.trim() ?? '',
    p_fallback_source_payment_id: input.fallbackSourcePaymentId ?? null,
  });

  // Backward compatibility if migration 0018 has not yet been applied
  if (error && isMissingRpcError(error)) {
    const legacyCall = await client.rpc('submit_manual_mobile_money_payment', {
      p_package_id: input.packageId,
      p_payment_method: input.paymentMethod,
      p_payer_phone: phoneCheck.normalized,
      p_learner_note: input.learnerNote?.trim() ?? '',
    });
    data = legacyCall.data;
    error = legacyCall.error;
  }

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0017_auto_approve_and_phone_manual_payments.sql to submit manual MTN & Airtel merchant payments.'
      );
    }
    throw mapMembershipDbError(error, 'Unable to submit payment confirmation.');
  }

  const result = data as Partial<SubmitManualPaymentResult> | null;
  if (!result?.ok || !result.payment_record_id || !result.payment_reference) {
    throw new Error('Payment submission did not return a confirmation reference.');
  }
  return result as SubmitManualPaymentResult;
}

export async function cancelOwnPendingPayment(
  paymentRecordId: string
): Promise<PaymentRecordRow> {
  const client = requireClient();
  const { data, error } = await client.rpc('cancel_own_pending_payment', {
    p_payment_record_id: paymentRecordId,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      throw new Error(
        'Apply migration 0009_manual_mobile_money_payments.sql to cancel pending payments.'
      );
    }
    throw mapMembershipDbError(error, 'Failed to cancel pending payment.');
  }
  return data as PaymentRecordRow;
}

export async function markMemberNotificationRead(
  notificationId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('member_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId);

  if (error && !isMissingRelationError(error)) {
    throw mapMembershipDbError(error, 'Failed to mark notification as read.');
  }
}

export async function markAllMemberNotificationsRead(userId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('member_notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('is_read', false);

  if (error && !isMissingRelationError(error)) {
    throw mapMembershipDbError(error, 'Failed to mark notifications as read.');
  }
}

export const SAFE_LWORXPAY_FALLBACK_TITLE = 'Complete Your Payment';
export const SAFE_LWORXPAY_FALLBACK_MESSAGE =
  "We're unable to complete your mobile money payment automatically. You can continue securely using our merchant-code payment option.";

export type LworxPayFallbackCategory =
  | 'initiation_rejected'
  | 'provider_failed'
  | 'provider_cancelled'
  | 'gateway_unavailable';

export interface LworxPayInitiateResult {
  ok: true;
  idempotent_replay?: boolean;
  payment_record_id: string;
  upgrade_request_id: string | null;
  package_id: string;
  package_code?: string;
  package_name?: string;
  amount_ugx: number;
  currency: string;
  payment_method: ManualMobileMoneyNetwork;
  payer_phone: string;
  merchant_reference: string;
  lworxpay_reference: string;
  verification_status: PaymentVerificationStatus;
  provider_status: string;
  message?: string;
}

export interface LworxPayInitiateFallbackResult {
  ok: false;
  fallbackToManual: true;
  category: LworxPayFallbackCategory;
  sourcePaymentRecordId: string | null;
  safeTitle: string;
  safeMessage: string;
}

export type LworxPayInitiateResponse =
  | LworxPayInitiateResult
  | LworxPayInitiateFallbackResult;

export interface LworxPayStatusResult {
  ok: true;
  payment: {
    id: string;
    package_id: string;
    upgrade_request_id: string | null;
    amount_ugx: number;
    currency: string;
    payment_method: PaymentMethodDb;
    merchant_reference: string | null;
    lworxpay_reference: string | null;
    verification_status: PaymentVerificationStatus;
    provider_status: string;
    failure_reason: string | null;
    paid_at: string | null;
    verified_at: string | null;
  };
  fallback_to_manual?: boolean;
  fallback_category?: LworxPayFallbackCategory | null;
  safe_title?: string | null;
  safe_message?: string | null;
}

async function extractEdgeFunctionPayload(
  error: unknown
): Promise<{ message: string; code?: string; paymentRecordId?: string; statusCode?: number }> {
  if (error && typeof error === 'object') {
    const errRecord = error as { message?: string; context?: unknown };
    if (errRecord.context && typeof (errRecord.context as Response).json === 'function') {
      const resp = errRecord.context as Response;
      try {
        const parsed = (await resp.clone().json()) as {
          error?: unknown;
          message?: unknown;
          code?: unknown;
          payment_record_id?: unknown;
        };
        const msg =
          (typeof parsed?.error === 'string' && parsed.error.trim()) ||
          (typeof parsed?.message === 'string' && parsed.message.trim()) ||
          '';
        const code = typeof parsed?.code === 'string' ? parsed.code.trim() : undefined;
        const paymentRecordId =
          typeof parsed?.payment_record_id === 'string'
            ? parsed.payment_record_id.trim()
            : undefined;
        return { message: msg, code, paymentRecordId, statusCode: resp.status };
      } catch {
        return { message: '', statusCode: resp.status };
      }
    }
    if (typeof errRecord.message === 'string' && errRecord.message.trim()) {
      return { message: errRecord.message.trim() };
    }
  }
  return { message: '' };
}

export async function initiateLworxPayPayment(input: {
  packageId: string;
  paymentMethod: ManualMobileMoneyNetwork;
  phone: string;
  idempotencyKey?: string;
}): Promise<LworxPayInitiateResponse> {
  const client = requireClient();
  const phoneCheck = inspectUgandaPhoneInput(input.phone);
  if (!phoneCheck.valid) {
    throw new Error(phoneCheck.error || 'Enter a valid Ugandan mobile money number.');
  }

  const { data, error } = await client.functions.invoke('lworxpay-initiate-payment', {
    body: {
      packageId: input.packageId,
      paymentMethod: input.paymentMethod,
      phone: phoneCheck.normalized,
      idempotencyKey: input.idempotencyKey,
    },
  });

  if (error) {
    const extracted = await extractEdgeFunctionPayload(error);
    if (
      extracted.code === 'already_active' ||
      extracted.message.toLowerCase().includes('already holds an active membership')
    ) {
      throw new Error(extracted.message);
    }
    if (
      extracted.code === 'invalid_phone' ||
      extracted.message.toLowerCase().includes('ugandan mobile money number')
    ) {
      throw new Error(extracted.message);
    }

    // Any definitive gateway failure or unconfigured gateway switches checkout cleanly to manual payment
    return {
      ok: false,
      fallbackToManual: true,
      category: 'initiation_rejected',
      sourcePaymentRecordId: extracted.paymentRecordId ?? null,
      safeTitle: SAFE_LWORXPAY_FALLBACK_TITLE,
      safeMessage: SAFE_LWORXPAY_FALLBACK_MESSAGE,
    };
  }

  const payload = data as Partial<
    LworxPayInitiateResult & {
      fallback_to_manual?: boolean;
      failure_category?: LworxPayFallbackCategory;
      safe_title?: string;
      safe_message?: string;
      code?: string;
      error?: string;
    }
  > | null;

  if (payload?.ok && payload.payment_record_id) {
    return payload as LworxPayInitiateResult;
  }

  if (payload?.code === 'already_active' && payload.error) {
    throw new Error(payload.error);
  }

  // Sanitized server fallback response (HTTP 200 with ok: false, fallback_to_manual: true)
  return {
    ok: false,
    fallbackToManual: true,
    category: payload?.failure_category ?? 'initiation_rejected',
    sourcePaymentRecordId: payload?.payment_record_id ?? null,
    safeTitle: payload?.safe_title || SAFE_LWORXPAY_FALLBACK_TITLE,
    safeMessage: payload?.safe_message || SAFE_LWORXPAY_FALLBACK_MESSAGE,
  };
}

export async function checkLworxPayPaymentStatus(
  paymentRecordId: string
): Promise<LworxPayStatusResult> {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('lworxpay-payment-status', {
    body: { paymentRecordId },
  });

  if (error) {
    // Keep pending status safely without exposing HTTP status codes or gateway internals
    throw new Error(
      'Unable to confirm status right now. Your payment check will retry shortly.'
    );
  }

  const payload = data as Partial<LworxPayStatusResult> | null;
  if (!payload?.ok || !payload.payment) {
    throw new Error(
      'Unable to confirm status right now. Your payment check will retry shortly.'
    );
  }
  return payload as LworxPayStatusResult;
}

export async function adminUpdateMembershipPackage(
  packageId: string,
  patch: Partial<
    Pick<
      MembershipPackageRow,
      | 'name'
      | 'tagline'
      | 'description'
      | 'price_ugx'
      | 'badge_label'
      | 'features'
      | 'payment_instructions'
      | 'is_active'
      | 'is_featured'
      | 'sort_order'
    >
  >
): Promise<MembershipPackageRow> {
  const client = requireClient();
  const cleanPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) cleanPatch.name = patch.name.trim();
  if (patch.tagline !== undefined) cleanPatch.tagline = patch.tagline.trim();
  if (patch.description !== undefined) cleanPatch.description = patch.description.trim();
  if (patch.price_ugx !== undefined) {
    cleanPatch.price_ugx = Math.max(0, Math.round(patch.price_ugx));
  }
  if (patch.badge_label !== undefined) cleanPatch.badge_label = patch.badge_label.trim();
  if (patch.features !== undefined) {
    cleanPatch.features = patch.features.map((f) => f.trim()).filter(Boolean);
  }
  if (patch.payment_instructions !== undefined) {
    cleanPatch.payment_instructions = patch.payment_instructions.trim();
  }
  if (patch.is_active !== undefined) cleanPatch.is_active = patch.is_active;
  if (patch.is_featured !== undefined) cleanPatch.is_featured = patch.is_featured;
  if (patch.sort_order !== undefined) {
    cleanPatch.sort_order = Math.max(0, Math.round(patch.sort_order));
  }

  const { data, error } = await client
    .from('membership_packages')
    .update(cleanPatch)
    .eq('id', packageId)
    .select(
      'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to update membership package.');
  }
  return data as MembershipPackageRow;
}

export async function adminCreateMembershipPackage(input: {
  code: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  price_ugx: number;
  badge_label: string;
  features: string[];
  payment_instructions: string;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
}): Promise<MembershipPackageRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('membership_packages')
    .insert({
      code: input.code.trim().toLowerCase(),
      slug: input.slug.trim().toLowerCase(),
      name: input.name.trim(),
      tagline: input.tagline.trim(),
      description: input.description.trim(),
      price_ugx: Math.max(0, Math.round(input.price_ugx)),
      currency: 'UGX',
      badge_label: input.badge_label.trim() || input.name.trim().toUpperCase(),
      features: input.features.map((f) => f.trim()).filter(Boolean),
      payment_instructions: input.payment_instructions.trim(),
      is_default_on_approval: false,
      is_system_package: false,
      is_active: input.is_active,
      is_featured: input.is_featured,
      sort_order: Math.max(0, Math.round(input.sort_order)),
    })
    .select(
      'id, code, slug, name, tagline, description, price_ugx, currency, badge_label, features, payment_instructions, is_default_on_approval, is_system_package, is_active, is_featured, sort_order, created_at, updated_at'
    )
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to create membership package.');
  }
  return data as MembershipPackageRow;
}

export async function adminAssignCourseToPackage(
  packageId: string,
  courseId: string,
  sortOrder = 1
): Promise<PackageCourseRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('package_courses')
    .upsert(
      {
        package_id: packageId,
        course_id: courseId,
        sort_order: Math.max(0, Math.round(sortOrder)),
      },
      { onConflict: 'package_id,course_id' }
    )
    .select('id, package_id, course_id, sort_order, created_at')
    .single();

  if (error) {
    throw mapMembershipDbError(error, 'Failed to assign course to package.');
  }
  return data as PackageCourseRow;
}

export async function adminRemoveCourseFromPackage(
  packageId: string,
  courseId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('package_courses')
    .delete()
    .eq('package_id', packageId)
    .eq('course_id', courseId);

  if (error) {
    throw mapMembershipDbError(error, 'Failed to remove course from package.');
  }
}
