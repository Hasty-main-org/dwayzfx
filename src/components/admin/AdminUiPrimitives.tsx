import React from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ShieldAlert,
} from 'lucide-react';
import { ApprovalStatus } from '../../types';

export function formatAdminDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatAdminDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatUgx(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'Free (UGX 0)';
  return `UGX ${amount.toLocaleString('en-US')}`;
}

export const ApprovalStatusIndicator: React.FC<{ status: ApprovalStatus }> = ({
  status,
}) => {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Rejected</span>
      </span>
    );
  }
  if (status === 'suspended') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300">
        <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Suspended</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4BE2C]">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
};

export const PublicationStatusIndicator: React.FC<{
  isPublished: boolean;
  isArchived?: boolean;
}> = ({ isPublished, isArchived }) => {
  if (isArchived) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8]">
        <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Archived</span>
      </span>
    );
  }
  if (isPublished) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
        <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Published</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
      <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Draft</span>
    </span>
  );
};

export const AdminSectionHeader: React.FC<{
  eyebrow: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, description, actions }) => (
  <div className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <p className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
        {eyebrow}
      </p>
      <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl text-balance">
        {title}
      </h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#94A3B8]">
        {description}
      </p>
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
    )}
  </div>
);

export const AdminLoadingRows: React.FC<{ rows?: number; message?: string }> = ({
  rows = 4,
  message = 'Loading live Supabase records...',
}) => (
  <div className="space-y-3 rounded-xl border border-white/10 bg-[#07152B] p-5">
    <p className="text-xs font-medium text-[#94A3B8]">{message}</p>
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-11 w-full animate-pulse rounded-lg bg-white/[0.05]"
        />
      ))}
    </div>
  </div>
);

export const AdminErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-col gap-3 rounded-xl border border-red-400/35 bg-red-950/50 p-4 text-sm text-red-100 sm:flex-row sm:items-center sm:justify-between"
  >
    <div className="flex items-start gap-2.5">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-red-300/40 bg-[#030B1C] px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap shrink-0 cursor-pointer"
      >
        Retry Query
      </button>
    )}
  </div>
);

export const AdminEmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="rounded-xl border border-white/10 bg-[#07152B] px-6 py-12 text-center">
    <h2 className="text-base font-semibold text-white">{title}</h2>
    <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#94A3B8]">
      {description}
    </p>
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);
