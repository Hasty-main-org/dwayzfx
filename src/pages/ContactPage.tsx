import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  LifeBuoy,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { BRAND } from '../data/academyData';
import { ACADEMY_CREDENTIALS } from '../data/legalComplianceData';
import {
  formatSupportCategoryLabel,
  submitSupportTicket,
  SUPPORT_CATEGORY_OPTIONS,
  SupportTicketCategory,
} from '../services/supportService';
import { PageId } from '../types';

export interface ContactPageProps {
  onNavigate?: (page: PageId) => void;
}

export interface ContactFormPayload {
  fullName: string;
  email: string;
  phone: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  subject?: string;
  message?: string;
}

interface SubmittedTicketSummary extends ContactFormPayload {
  ticketRef: string;
  createdAt: string;
  learnerEmailSent: boolean;
}

export const ContactPage: React.FC<ContactPageProps> = ({ onNavigate }) => {
  const { profile } = useAuth();
  const [formData, setFormData] = useState<ContactFormPayload>({
    fullName: profile?.fullName ?? '',
    email: profile?.email ?? '',
    phone: '',
    category: 'curriculum',
    subject: '',
    message: '',
  });

  useEffect(() => {
    if (!profile) return;
    setFormData((prev) => ({
      ...prev,
      fullName: prev.fullName.trim() ? prev.fullName : profile.fullName,
      email: prev.email.trim() ? prev.email : profile.email,
    }));
  }, [profile]);

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedData, setSubmittedData] = useState<SubmittedTicketSummary | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (data: ContactFormPayload): FormErrors => {
    const nextErrors: FormErrors = {};
    if (!data.fullName.trim() || data.fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter your full name (at least 2 characters).';
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.email.trim() || !emailPattern.test(data.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!data.subject.trim() || data.subject.trim().length < 3) {
      nextErrors.subject = 'Please enter a brief subject for your ticket (at least 3 characters).';
    }
    if (!data.message.trim() || data.message.trim().length < 15) {
      nextErrors.message = 'Please enter a message of at least 15 characters.';
    }
    return nextErrors;
  };

  const handleChange = <K extends keyof ContactFormPayload>(
    field: K,
    value: ContactFormPayload[K]
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field in errors) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);
    const validationErrors = validate(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitSupportTicket({
        requesterName: formData.fullName,
        requesterEmail: formData.email,
        requesterPhone: formData.phone,
        category: formData.category,
        subject: formData.subject,
        message: formData.message,
        source: 'contact_page',
      });

      setSubmittedData({
        ...formData,
        ticketRef: result.ticket_ref,
        createdAt: result.created_at,
        learnerEmailSent: result.learnerEmailSent,
      });
      setCopiedRef(false);
      setFormData({
        fullName: profile?.fullName ?? '',
        email: profile?.email ?? '',
        phone: '',
        category: 'curriculum',
        subject: '',
        message: '',
      });
      setErrors({});
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your support ticket right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      setCopiedRef(false);
    }
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Header */}
      <section className="border-b border-[#F4BE2C]/30 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            Support & Desk
          </p>
          <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
            Contact {BRAND.name}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            Open a tracked support ticket for curriculum guidance, UGX payment verification, or
            account assistance.
          </p>
        </div>
      </section>

      {/* Form & Support Standards Grid */}
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Context Panel */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#07152B]/15 bg-[#030B1C] p-6 sm:p-8 text-white">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Support Desk</span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-bold text-white">
                {BRAND.name}
              </h2>
              <p className="mt-2 text-xs font-semibold tracking-[0.14em] text-[#F4BE2C] uppercase">
                {BRAND.tagline}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-[#B8C2D2]">
                {BRAND.slogan} Every inquiry is logged with a unique tracking reference and
                reviewed by our administration desk.
              </p>

              <dl className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" aria-hidden="true" />
                  <div>
                    <dt className="font-semibold text-white">Operating Hours</dt>
                    <dd className="mt-0.5 text-[#B8C2D2]">{ACADEMY_CREDENTIALS.supportHours}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]"
                    aria-hidden="true"
                  />
                  <div>
                    <dt className="font-semibold text-white">Target Response SLA</dt>
                    <dd className="mt-0.5 text-[#B8C2D2]">{ACADEMY_CREDENTIALS.responseSla}</dd>
                  </div>
                </div>
              </dl>

              <div className="mt-6">
                <a
                  href={BRAND.whatsappCommunityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Join WhatsApp Community</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Policy Shortcuts */}
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#9A6700] uppercase">
                <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Policies & Safeguards</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                Looking for refund eligibility, mobile money verification rules, or educational
                disclosures?
              </p>

              {onNavigate && (
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('refund-policy')}
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:bg-white cursor-pointer"
                  >
                    <span>Refund Policy</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#9A6700]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('risk-disclosure')}
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:bg-white cursor-pointer"
                  >
                    <span>Risk Disclosure</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#9A6700]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('terms')}
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:bg-white cursor-pointer"
                  >
                    <span>Terms of Service</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#9A6700]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] hover:bg-white cursor-pointer"
                  >
                    <span>Privacy Policy</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#9A6700]" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Ticket Submission Form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#07152B]/12 bg-white p-6 sm:p-8 lg:p-10">
              {submittedData ? (
                <div
                  role="status"
                  className="rounded-xl border border-[#030B1C]/15 bg-[#F8FAFC] p-6 sm:p-8"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold tracking-[0.16em] text-emerald-700 uppercase">
                        Ticket Received
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#030B1C]">
                        Support Ticket Received
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                        Thank you, <span className="font-semibold">{submittedData.fullName}</span>.
                        Your support ticket has been received and saved.{' '}
                        {submittedData.learnerEmailSent
                          ? `A confirmation email with your reference and subject has been sent to ${submittedData.email}. `
                          : 'Please save your ticket reference below for follow-up. '}
                        Target response:{' '}
                        <span className="font-medium text-[#030B1C]">
                          {ACADEMY_CREDENTIALS.responseSla}
                        </span>
                        .
                      </p>

                      {/* Ticket Reference Box */}
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#07152B]/15 bg-white px-4 py-3">
                        <div>
                          <p className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                            Ticket Reference
                          </p>
                          <p className="mt-0.5 font-mono-tabular text-base font-bold text-[#030B1C]">
                            {submittedData.ticketRef}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyRef(submittedData.ticketRef)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#07152B]/15 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#030B1C] transition-colors hover:border-[#D99B13] cursor-pointer"
                        >
                          {copiedRef ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copy Reference</span>
                            </>
                          )}
                        </button>
                      </div>

                      <dl className="mt-5 space-y-2 border-t border-[#07152B]/10 pt-4 text-xs text-[#475569]">
                        <div className="flex flex-wrap gap-2">
                          <dt className="font-semibold text-[#030B1C]">Category:</dt>
                          <dd>{formatSupportCategoryLabel(submittedData.category)}</dd>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <dt className="font-semibold text-[#030B1C]">Email:</dt>
                          <dd>{submittedData.email}</dd>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <dt className="font-semibold text-[#030B1C]">Subject:</dt>
                          <dd>{submittedData.subject}</dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        onClick={() => setSubmittedData(null)}
                        className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#07152B] cursor-pointer"
                      >
                        Open Another Ticket
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#030B1C]">
                      Open a Support Ticket
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Provide clear details so our team can respond quickly. If this is about a
                      mobile money upgrade, include your payment phone number and DWAYZ-PAY reference.
                    </p>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs leading-relaxed text-red-900"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-fullName"
                        className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                      >
                        Full Name
                      </label>
                      <input
                        id="contact-fullName"
                        name="fullName"
                        type="text"
                        value={formData.fullName}
                        onChange={(e) => handleChange('fullName', e.target.value)}
                        aria-invalid={Boolean(errors.fullName)}
                        aria-describedby={errors.fullName ? 'error-fullName' : undefined}
                        placeholder="Enter your full name"
                        className={`mt-2 h-11 w-full rounded-lg border px-3.5 text-sm text-[#030B1C] placeholder:text-[#94A3B8] focus:outline-none ${
                          errors.fullName
                            ? 'border-red-600 bg-red-50/40 focus:border-red-600'
                            : 'border-[#07152B]/20 bg-white focus:border-[#D99B13]'
                        }`}
                      />
                      {errors.fullName && (
                        <p id="error-fullName" className="mt-1.5 text-xs font-medium text-red-700">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                      >
                        Email
                      </label>
                      <input
                        id="contact-email"
                        name="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleChange('email', e.target.value)}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'error-email' : undefined}
                        placeholder="you@example.com"
                        className={`mt-2 h-11 w-full rounded-lg border px-3.5 text-sm text-[#030B1C] placeholder:text-[#94A3B8] focus:outline-none ${
                          errors.email
                            ? 'border-red-600 bg-red-50/40 focus:border-red-600'
                            : 'border-[#07152B]/20 bg-white focus:border-[#D99B13]'
                        }`}
                      />
                      {errors.email && (
                        <p id="error-email" className="mt-1.5 text-xs font-medium text-red-700">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="contact-category"
                        className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                      >
                        Topic Category
                      </label>
                      <select
                        id="contact-category"
                        name="category"
                        value={formData.category}
                        onChange={(e) =>
                          handleChange('category', e.target.value as SupportTicketCategory)
                        }
                        className="mt-2 h-11 w-full rounded-lg border border-[#07152B]/20 bg-white px-3 text-sm text-[#030B1C] focus:border-[#D99B13] focus:outline-none"
                      >
                        {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="contact-phone"
                        className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                      >
                        Phone / WhatsApp (Optional)
                      </label>
                      <input
                        id="contact-phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleChange('phone', e.target.value)}
                        placeholder="+256 7XX XXX XXX"
                        className="mt-2 h-11 w-full rounded-lg border border-[#07152B]/20 bg-white px-3.5 text-sm text-[#030B1C] placeholder:text-[#94A3B8] focus:border-[#D99B13] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                    >
                      Subject
                    </label>
                    <input
                      id="contact-subject"
                      name="subject"
                      type="text"
                      value={formData.subject}
                      onChange={(e) => handleChange('subject', e.target.value)}
                      aria-invalid={Boolean(errors.subject)}
                      aria-describedby={errors.subject ? 'error-subject' : undefined}
                      placeholder="Short summary of your inquiry or payment reference"
                      className={`mt-2 h-11 w-full rounded-lg border px-3.5 text-sm text-[#030B1C] placeholder:text-[#94A3B8] focus:outline-none ${
                        errors.subject
                          ? 'border-red-600 bg-red-50/40 focus:border-red-600'
                          : 'border-[#07152B]/20 bg-white focus:border-[#D99B13]'
                      }`}
                    />
                    {errors.subject && (
                      <p id="error-subject" className="mt-1.5 text-xs font-medium text-red-700">
                        {errors.subject}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-semibold tracking-wider text-[#030B1C] uppercase"
                    >
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      name="message"
                      rows={5}
                      value={formData.message}
                      onChange={(e) => handleChange('message', e.target.value)}
                      aria-invalid={Boolean(errors.message)}
                      aria-describedby={errors.message ? 'error-message' : undefined}
                      placeholder="Describe your question, registration email, or mobile money transaction details..."
                      className={`mt-2 w-full rounded-lg border p-3.5 text-sm text-[#030B1C] placeholder:text-[#94A3B8] focus:outline-none ${
                        errors.message
                          ? 'border-red-600 bg-red-50/40 focus:border-red-600'
                          : 'border-[#07152B]/20 bg-white focus:border-[#D99B13]'
                      }`}
                    />
                    {errors.message && (
                      <p id="error-message" className="mt-1.5 text-xs font-medium text-red-700">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-7 py-3 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
                    >
                      <span>{isSubmitting ? 'Submitting Ticket...' : 'Submit Support Ticket'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
