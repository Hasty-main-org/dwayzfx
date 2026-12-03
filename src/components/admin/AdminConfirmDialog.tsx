import React, { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

export interface AdminConfirmConfig {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'gold' | 'danger';
  requireReason?: boolean;
  showReasonField?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  initialReason?: string;
  showTrackField?: boolean;
  initialTrack?: string;
  trackOptions?: string[];
  onConfirm: (payload: { reason: string; enrolledTrack?: string }) => Promise<void>;
}

interface AdminConfirmDialogProps {
  config: AdminConfirmConfig | null;
  onClose: () => void;
}

export const AdminConfirmDialog: React.FC<AdminConfirmDialogProps> = ({
  config,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  const [enrolledTrack, setEnrolledTrack] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!config) return;
    setReason(config.initialReason ?? '');
    setEnrolledTrack(config.initialTrack ?? '');
    setError(null);
    setIsSubmitting(false);
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [config, isSubmitting, onClose]);

  if (!config) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (config.requireReason && !reason.trim()) {
      setError('Please enter a brief note or reason before confirming.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await config.onConfirm({
        reason: reason.trim(),
        enrolledTrack: config.showTrackField ? enrolledTrack.trim() : undefined,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Action could not be completed. Please try again.'
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#030B1C] ${
                config.tone === 'danger'
                  ? 'border-red-400/40 text-red-300'
                  : 'border-[#F4BE2C]/40 text-[#F4BE2C]'
              }`}
            >
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="admin-confirm-title" className="text-lg font-bold text-white">
                {config.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#CBD5E1]">
                {config.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {config.showTrackField && (
            <div>
              <label
                htmlFor="confirm-enrolled-track"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                Assigned Track (Optional)
              </label>
              <select
                id="confirm-enrolled-track"
                value={enrolledTrack}
                onChange={(e) => setEnrolledTrack(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
              >
                <option value="">No track pre-assigned</option>
                {(config.trackOptions ?? []).map((track) => (
                  <option key={track} value={track}>
                    {track}
                  </option>
                ))}
              </select>
            </div>
          )}

          {config.showReasonField && (
            <div>
              <label
                htmlFor="confirm-status-reason"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                {config.reasonLabel ?? 'Administrator Note / Reason'}
                {config.requireReason ? ' (Required)' : ' (Optional)'}
              </label>
              <textarea
                id="confirm-status-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={
                  config.reasonPlaceholder ?? 'Document the review decision for audit clarity...'
                }
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
              {error}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-5 py-2 text-sm font-semibold text-white hover:border-white/40 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={`inline-flex min-h-[42px] items-center justify-center rounded-xl px-5 py-2 text-sm font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer ${
              config.tone === 'danger'
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-[#F4BE2C] text-[#030B1C] hover:bg-[#D99B13]'
            }`}
          >
            {isSubmitting ? 'Processing...' : config.confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
