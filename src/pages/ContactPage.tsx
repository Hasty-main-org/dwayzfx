import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Info, MessageCircle } from 'lucide-react';
import { BRAND } from '../data/academyData';

export interface ContactFormPayload {
  fullName: string;
  email: string;
  subject: string;
  message: string;
}

interface FormErrors {
  fullName?: string;
  email?: string;
  subject?: string;
  message?: string;
}

// Isolated submission adapter so a backend API route can be connected in Phase 2 without refactoring the UI.
async function submitContactInquiry(payload: ContactFormPayload): Promise<{ ok: boolean }> {
  // Phase 1 frontend demonstration: validate payload structure cleanly before resolving.
  if (!payload.fullName || !payload.email || !payload.subject || !payload.message) {
    return { ok: false };
  }
  return { ok: true };
}

export const ContactPage: React.FC = () => {
  const [formData, setFormData] = useState<ContactFormPayload>({
    fullName: '',
    email: '',
    subject: '',
    message: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedData, setSubmittedData] = useState<ContactFormPayload | null>(null);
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
      nextErrors.subject = 'Please enter a brief subject for your inquiry.';
    }
    if (!data.message.trim() || data.message.trim().length < 15) {
      nextErrors.message = 'Please enter a message of at least 15 characters.';
    }
    return nextErrors;
  };

  const handleChange = (field: keyof ContactFormPayload, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    const result = await submitContactInquiry(formData);
    setIsSubmitting(false);

    if (result.ok) {
      setSubmittedData({ ...formData });
      setFormData({ fullName: '', email: '', subject: '', message: '' });
      setErrors({});
    }
  };

  return (
    <div className="bg-[#F6F8FB] text-[#030B1C]">
      {/* Page Header */}
      <section className="border-b border-[#F4BE2C]/30 bg-[#030B1C] text-white">
        <div className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#F4BE2C] uppercase">
            Contact
          </p>
          <h1 className="mt-3 font-display text-[clamp(1.85rem,5vw,3rem)] font-bold tracking-tight text-white text-balance">
            Get in Touch With {BRAND.name}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#B8C2D2] sm:text-lg">
            Use the inquiry form below for general questions regarding our upcoming
            curriculum and educational structure.
          </p>
        </div>
      </section>

      {/* Form & Phase Notice Grid */}
      <section className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Context Panel */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#07152B]/15 bg-[#030B1C] p-6 sm:p-8 text-white">
              <h2 className="font-display text-2xl font-bold text-white">
                {BRAND.name}
              </h2>
              <p className="mt-2 text-sm font-semibold tracking-[0.14em] text-[#F4BE2C]">
                {BRAND.tagline}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-[#B8C2D2]">
                {BRAND.slogan} Our educational focus centres on structured market knowledge,
                discipline, and risk awareness.
              </p>

              <div className="mt-6">
                <a
                  href={BRAND.whatsappCommunityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>Join WhatsApp Community</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </a>
              </div>

              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="flex items-start gap-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" />
                  <p className="text-xs leading-relaxed text-[#B8C2D2]">
                    Official academy contact channels and backend message routing will be
                    configured in a subsequent phase. No contact details are fabricated on
                    this preview.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Inquiry Form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#07152B]/15 bg-white p-6 sm:p-8 lg:p-10">
              {submittedData ? (
                <div
                  role="status"
                  className="rounded-xl border border-[#030B1C]/15 bg-[#F8FAFC] p-6 sm:p-8"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#D99B13]" />
                    <div>
                      <p className="text-xs font-semibold tracking-[0.16em] text-[#D99B13] uppercase">
                        Demo Form Validated
                      </p>
                      <h2 className="mt-1 font-display text-2xl font-bold text-[#030B1C]">
                        Inquiry Preview Recorded
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                        Thank you, <span className="font-semibold">{submittedData.fullName}</span>.
                        Your form passed frontend validation. In this Phase 1 frontend build,
                        no backend message has been transmitted yet.
                      </p>

                      <dl className="mt-5 space-y-2 border-t border-[#07152B]/10 pt-4 text-xs text-[#475569]">
                        <div className="flex gap-2">
                          <dt className="font-semibold text-[#030B1C]">Email:</dt>
                          <dd>{submittedData.email}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="font-semibold text-[#030B1C]">Subject:</dt>
                          <dd>{submittedData.subject}</dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        onClick={() => setSubmittedData(null)}
                        className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#030B1C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#07152B] cursor-pointer"
                      >
                        Send Another Inquiry
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#030B1C]">
                      Send an Inquiry
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      All fields are required. Frontend validation is active.
                    </p>
                  </div>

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
                      placeholder="Curriculum question or general inquiry"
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
                      placeholder="Write your question or inquiry..."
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
                      <span>{isSubmitting ? 'Validating...' : 'Submit Inquiry'}</span>
                      <ArrowRight className="h-4 w-4" />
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
