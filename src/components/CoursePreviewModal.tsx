import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { CourseItem, PageId } from '../types';
import { CourseDiagram } from './CourseDiagram';

interface CoursePreviewModalProps {
  course: CourseItem | null;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
}

export const CoursePreviewModal: React.FC<CoursePreviewModalProps> = ({
  course,
  onClose,
  onNavigate,
}) => {
  useEffect(() => {
    if (!course) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [course, onClose]);

  return (
    <AnimatePresence>
      {course && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-preview-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#F4BE2C]/40 bg-[#07152B] text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#B8C2D2]">
                <span className="font-mono-tabular font-semibold text-[#F4BE2C]">
                  Module {course.order}
                </span>
                <span aria-hidden="true">·</span>
                <span>{course.level}</span>
                <span aria-hidden="true">·</span>
                <span>Public Syllabus Preview</span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#B8C2D2] transition-colors hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                aria-label="Close course preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <CourseDiagram type={course.diagram} className="aspect-[16/7] w-full" />

            <div className="p-6 sm:p-8">
              <h2
                id="course-preview-title"
                className="font-display text-2xl font-bold text-white sm:text-3xl"
              >
                {course.title}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#E6ECF5]">
                {course.description}
              </p>

              <div className="mt-6 rounded-xl border border-[#F4BE2C]/25 bg-[#030B1C] p-5">
                <h3 className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                  Primary Study Focus
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B8C2D2]">
                  {course.studyFocus}
                </p>
              </div>

              <div className="mt-6">
                <h3 className="text-xs font-semibold tracking-[0.16em] text-[#F4BE2C] uppercase">
                  Lesson Breakdown
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {course.topics.map((topic) => (
                    <li key={topic} className="flex items-start gap-2.5 text-sm text-[#E6ECF5]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F4BE2C]" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 flex flex-col gap-3 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#B8C2D2]">
                  Full lessons unlock inside the approved Learner Dashboard.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('login');
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-white/20 px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    Member Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('signup');
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#F4BE2C] px-5 py-2.5 text-sm font-semibold text-[#030B1C] transition-colors hover:bg-[#D99B13] cursor-pointer"
                  >
                    <span>Sign Up for Full Access</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

