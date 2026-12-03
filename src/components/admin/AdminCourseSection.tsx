import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminEnrollmentRow,
  AdminLessonRow,
  AdminModuleRow,
  CourseLevelDb,
  createCourse,
  slugifyValue,
  updateCourse,
} from '../../services/adminService';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatUgx,
  PublicationStatusIndicator,
} from './AdminUiPrimitives';

interface AdminCourseSectionProps {
  currentAdminId: string;
  courses: AdminCourseRow[];
  modules: AdminModuleRow[];
  lessons: AdminLessonRow[];
  enrollments: AdminEnrollmentRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

interface CourseFormState {
  title: string;
  slug: string;
  subtitle: string;
  description: string;
  level: CourseLevelDb;
  priceUgx: string;
  sortOrder: string;
  isPublished: boolean;
}

const EMPTY_FORM: CourseFormState = {
  title: '',
  slug: '',
  subtitle: '',
  description: '',
  level: 'Foundation',
  priceUgx: '0',
  sortOrder: '1',
  isPublished: false,
};

export const AdminCourseSection: React.FC<AdminCourseSectionProps> = ({
  currentAdminId,
  courses,
  modules,
  lessons,
  enrollments,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<AdminCourseRow | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<CourseFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((c) => {
      if (!showArchived && c.is_archived) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.level.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
      );
    });
  }, [courses, searchQuery, showArchived]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setSlugTouched(false);
    setForm({
      ...EMPTY_FORM,
      sortOrder: String(courses.length + 1),
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (course: AdminCourseRow) => {
    setEditingCourse(course);
    setSlugTouched(true);
    setForm({
      title: course.title,
      slug: course.slug,
      subtitle: course.subtitle,
      description: course.description,
      level: course.level,
      priceUgx: String(course.price_ugx),
      sortOrder: String(course.sort_order),
      isPublished: course.is_published,
    });
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanSlug = slugifyValue(form.slug || form.title);
    if (!form.title.trim()) {
      setFormError('Course title is required.');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      setFormError('Slug must contain only lowercase letters, numbers, and hyphens.');
      return;
    }

    const parsedPrice = Number(form.priceUgx);
    const parsedOrder = Number(form.sortOrder);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError('Price (UGX) must be 0 or a positive number.');
      return;
    }
    if (!Number.isFinite(parsedOrder) || parsedOrder < 0) {
      setFormError('Sort order must be 0 or higher.');
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      if (editingCourse) {
        const updated = await updateCourse(editingCourse.id, {
          title: form.title,
          slug: cleanSlug,
          subtitle: form.subtitle,
          description: form.description,
          level: form.level,
          price_ugx: parsedPrice,
          sort_order: parsedOrder,
          is_published: editingCourse.is_archived ? false : form.isPublished,
        });
        await onRefresh();
        onNotify('success', `Updated course "${updated.title}".`);
      } else {
        const created = await createCourse({
          title: form.title,
          slug: cleanSlug,
          subtitle: form.subtitle,
          description: form.description,
          level: form.level,
          price_ugx: parsedPrice,
          sort_order: parsedOrder,
          is_published: form.isPublished,
          is_archived: false,
          created_by: currentAdminId,
        });
        await onRefresh();
        onNotify('success', `Created course "${created.title}".`);
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save course.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublish = async (course: AdminCourseRow) => {
    if (course.is_archived) {
      onNotify('error', 'Archived courses must be restored before publishing.');
      return;
    }
    try {
      const updated = await updateCourse(course.id, {
        is_published: !course.is_published,
      });
      await onRefresh();
      onNotify(
        'success',
        `"${updated.title}" is now ${updated.is_published ? 'published' : 'saved as draft'}.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to change publication state.'
      );
    }
  };

  const handleArchiveToggle = (course: AdminCourseRow) => {
    const archiving = !course.is_archived;
    onRequestConfirm({
      title: archiving ? `Archive "${course.title}"` : `Restore "${course.title}"`,
      description: archiving
        ? 'Archiving unpublishes this course from the learner catalog while preserving all historical enrollments, modules, lessons, and learner progress (courses are never deleted).'
        : 'Restoring moves this course back into draft state so you can review and publish it again.',
      confirmLabel: archiving ? 'Archive Course' : 'Restore as Draft',
      tone: archiving ? 'danger' : 'gold',
      onConfirm: async () => {
        const updated = await updateCourse(course.id, {
          is_archived: archiving,
          is_published: false,
        });
        await onRefresh();
        onNotify(
          'success',
          archiving
            ? `"${updated.title}" archived and unpublished.`
            : `"${updated.title}" restored as draft.`
        );
      },
    });
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Curriculum Catalog"
        title="Course Management"
        description="Create, edit, publish, and safely archive DWAYZ Forex Academy courses. Archiving hides a course from active enrollment without erasing learner records."
        actions={
          <>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#F4BE2C] hover:text-[#F4BE2C] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] transition-colors hover:bg-[#D99B13] whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Course</span>
            </button>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
          />
          <span>
            Show archived courses ({courses.filter((c) => c.is_archived).length})
          </span>
        </label>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses or slug..."
            aria-label="Search courses"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#07152B] pl-10 pr-4 text-sm text-white placeholder:text-[#64748B] focus:border-[#F4BE2C] focus:outline-none"
          />
        </div>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && courses.length === 0 ? (
        <AdminLoadingRows rows={4} message="Querying public.courses..." />
      ) : filteredCourses.length === 0 ? (
        <AdminEmptyState
          title="No Courses Found"
          description={
            courses.length === 0
              ? 'Create your first DWAYZ Forex Academy course to organize modules, lessons, and learner enrollments.'
              : 'No courses matched your current filter or search query.'
          }
          action={
            courses.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create First Course</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredCourses.map((course) => {
            const moduleCount = modules.filter((m) => m.course_id === course.id).length;
            const lessonCount = lessons.filter((l) => l.course_id === course.id).length;
            const activeEnrollCount = enrollments.filter(
              (e) => e.course_id === course.id && e.status !== 'revoked'
            ).length;

            return (
              <article
                key={course.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#07152B] p-5 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="font-mono-tabular text-[#F4BE2C]">
                          #{course.sort_order}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{course.level}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{course.slug}</span>
                      </div>
                      <h2 className="mt-1.5 text-lg font-bold text-white">
                        {course.title}
                      </h2>
                      {course.subtitle && (
                        <p className="mt-1 text-xs text-[#CBD5E1]">{course.subtitle}</p>
                      )}
                    </div>

                    <PublicationStatusIndicator
                      isPublished={course.is_published}
                      isArchived={course.is_archived}
                    />
                  </div>

                  {course.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#94A3B8]">
                      {course.description}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-[#94A3B8]">Tuition</p>
                      <p className="mt-0.5 font-mono-tabular font-semibold text-white">
                        {formatUgx(course.price_ugx)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#94A3B8]">Modules</p>
                      <p className="mt-0.5 font-mono-tabular font-semibold text-white">
                        {moduleCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#94A3B8]">Lessons</p>
                      <p className="mt-0.5 font-mono-tabular font-semibold text-white">
                        {lessonCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#94A3B8]">Enrollments</p>
                      <p className="mt-0.5 font-mono-tabular font-semibold text-[#F4BE2C]">
                        {activeEnrollCount}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(course)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  {!course.is_archived && (
                    <button
                      type="button"
                      onClick={() => void handleTogglePublish(course)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                    >
                      {course.is_published ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Unpublish</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                          <span>Publish</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleArchiveToggle(course)}
                    className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:border-orange-400/50 hover:text-orange-200 cursor-pointer"
                  >
                    {course.is_archived ? (
                      <>
                        <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restore</span>
                      </>
                    ) : (
                      <>
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Archive</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Course Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-editor-title"
          onClick={() => {
            if (!isSaving) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveCourse(e)}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="course-editor-title" className="text-lg font-bold text-white">
                    {editingCourse ? `Edit Course: ${editingCourse.title}` : 'Create New Course'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Persisted directly to public.courses
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setEditorOpen(false)}
                aria-label="Close course editor"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="course-title" className="block text-xs font-semibold text-[#CBD5E1]">
                  Course Title
                </label>
                <input
                  id="course-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      title: nextTitle,
                      slug: slugTouched ? prev.slug : slugifyValue(nextTitle),
                    }));
                  }}
                  placeholder="e.g. Price Action & Market Structure"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="course-slug" className="block text-xs font-semibold text-[#CBD5E1]">
                    URL Slug
                  </label>
                  <input
                    id="course-slug"
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    placeholder="price-action-market-structure"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="course-level" className="block text-xs font-semibold text-[#CBD5E1]">
                    Track Level
                  </label>
                  <select
                    id="course-level"
                    value={form.level}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        level: e.target.value as CourseLevelDb,
                      }))
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="Foundation">Foundation</option>
                    <option value="Technical Analysis">Technical Analysis</option>
                    <option value="Execution & Mindset">Execution & Mindset</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="course-subtitle" className="block text-xs font-semibold text-[#CBD5E1]">
                  Subtitle
                </label>
                <input
                  id="course-subtitle"
                  type="text"
                  value={form.subtitle}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  placeholder="Short one-line summary for learners"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="course-description" className="block text-xs font-semibold text-[#CBD5E1]">
                  Description
                </label>
                <textarea
                  id="course-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Outline learning outcomes and prerequisites..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="course-price" className="block text-xs font-semibold text-[#CBD5E1]">
                    Tuition (UGX)
                  </label>
                  <input
                    id="course-price"
                    type="number"
                    min={0}
                    step={1000}
                    value={form.priceUgx}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, priceUgx: e.target.value }))
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="course-order" className="block text-xs font-semibold text-[#CBD5E1]">
                    Catalog Sort Order
                  </label>
                  <input
                    id="course-order"
                    type="number"
                    min={0}
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, sortOrder: e.target.value }))
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              {!editingCourse?.is_archived && (
                <label className="flex items-center gap-2.5 pt-1 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isPublished: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                  />
                  <span>Publish course immediately to eligible learners</span>
                </label>
              )}

              {formError && (
                <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setEditorOpen(false)}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/20 bg-[#030B1C] px-5 py-2 text-sm font-semibold text-white hover:border-white/40 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#F4BE2C] px-5 py-2 text-sm font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                {isSaving
                  ? 'Saving...'
                  : editingCourse
                    ? 'Save Changes'
                    : 'Create Course'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
