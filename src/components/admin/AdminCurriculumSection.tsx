import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminLessonRow,
  AdminModuleRow,
  createLesson,
  createModule,
  deleteLesson,
  deleteModule,
  LessonContentType,
  updateLesson,
  updateModule,
  uploadLessonMaterialFile,
} from '../../services/adminService';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  PublicationStatusIndicator,
} from './AdminUiPrimitives';

interface AdminCurriculumSectionProps {
  courses: AdminCourseRow[];
  modules: AdminModuleRow[];
  lessons: AdminLessonRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

export const AdminCurriculumSection: React.FC<AdminCurriculumSectionProps> = ({
  courses,
  modules,
  lessons,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  // Module modal state
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<AdminModuleRow | null>(null);
  const [modOrder, setModOrder] = useState('1');
  const [modTitle, setModTitle] = useState('');
  const [modDescription, setModDescription] = useState('');
  const [modPublished, setModPublished] = useState(false);
  const [modError, setModError] = useState<string | null>(null);
  const [isSavingMod, setIsSavingMod] = useState(false);

  // Lesson modal state
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<AdminLessonRow | null>(null);
  const [lesModuleId, setLesModuleId] = useState('');
  const [lesOrder, setLesOrder] = useState('1');
  const [lesTitle, setLesTitle] = useState('');
  const [lesSummary, setLesSummary] = useState('');
  const [lesContentType, setLesContentType] = useState<LessonContentType>('article');
  const [lesDuration, setLesDuration] = useState('');
  const [lesMarkdown, setLesMarkdown] = useState('');
  const [lesPreview, setLesPreview] = useState(false);
  const [lesPublished, setLesPublished] = useState(false);
  const [lesFile, setLesFile] = useState<File | null>(null);
  const [lesExistingPath, setLesExistingPath] = useState<string | null>(null);
  const [lesError, setLesError] = useState<string | null>(null);
  const [isSavingLesson, setIsSavingLesson] = useState(false);

  const activeCourse = useMemo(() => {
    if (selectedCourseId) {
      const found = courses.find((c) => c.id === selectedCourseId);
      if (found) return found;
    }
    return courses.find((c) => !c.is_archived) ?? courses[0] ?? null;
  }, [courses, selectedCourseId]);

  const courseModules = useMemo(() => {
    if (!activeCourse) return [];
    return modules
      .filter((m) => m.course_id === activeCourse.id)
      .sort((a, b) => a.module_order - b.module_order);
  }, [modules, activeCourse]);

  const courseLessons = useMemo(() => {
    if (!activeCourse) return [];
    return lessons
      .filter((l) => l.course_id === activeCourse.id)
      .sort((a, b) => a.lesson_order - b.lesson_order);
  }, [lessons, activeCourse]);

  const openCreateModule = () => {
    if (!activeCourse) return;
    setEditingModule(null);
    setModOrder(String(courseModules.length + 1));
    setModTitle('');
    setModDescription('');
    setModPublished(false);
    setModError(null);
    setModuleModalOpen(true);
  };

  const openEditModule = (mod: AdminModuleRow) => {
    setEditingModule(mod);
    setModOrder(String(mod.module_order));
    setModTitle(mod.title);
    setModDescription(mod.description);
    setModPublished(mod.is_published);
    setModError(null);
    setModuleModalOpen(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || isSavingMod) return;

    const orderNum = Number(modOrder);
    if (!modTitle.trim()) {
      setModError('Module title is required.');
      return;
    }
    if (!Number.isFinite(orderNum) || orderNum < 1) {
      setModError('Module order must be 1 or greater.');
      return;
    }

    setModError(null);
    setIsSavingMod(true);
    try {
      if (editingModule) {
        await updateModule(editingModule.id, {
          module_order: orderNum,
          title: modTitle,
          description: modDescription,
          is_published: modPublished,
        });
        onNotify('success', `Updated module "${modTitle.trim()}".`);
      } else {
        await createModule({
          course_id: activeCourse.id,
          module_order: orderNum,
          title: modTitle,
          description: modDescription,
          is_published: modPublished,
        });
        onNotify('success', `Created module "${modTitle.trim()}".`);
      }
      await onRefresh();
      setModuleModalOpen(false);
    } catch (err) {
      setModError(err instanceof Error ? err.message : 'Unable to save module.');
    } finally {
      setIsSavingMod(false);
    }
  };

  const handleDeleteModule = (mod: AdminModuleRow) => {
    onRequestConfirm({
      title: `Delete Module "${mod.title}"`,
      description:
        'Removes this module from the course curriculum. Modules that still contain lessons or linked resources cannot be deleted until emptied.',
      confirmLabel: 'Delete Module',
      tone: 'danger',
      onConfirm: async () => {
        await deleteModule(mod.id);
        await onRefresh();
        onNotify('success', `Deleted module "${mod.title}".`);
      },
    });
  };

  const openCreateLesson = (defaultModuleId?: string) => {
    const targetModId = defaultModuleId ?? courseModules[0]?.id ?? '';
    const modLessons = courseLessons.filter((l) => l.module_id === targetModId);
    setEditingLesson(null);
    setLesModuleId(targetModId);
    setLesOrder(String(modLessons.length + 1));
    setLesTitle('');
    setLesSummary('');
    setLesContentType('article');
    setLesDuration('');
    setLesMarkdown('');
    setLesPreview(false);
    setLesPublished(false);
    setLesFile(null);
    setLesExistingPath(null);
    setLesError(null);
    setLessonModalOpen(true);
  };

  const openEditLesson = (lesson: AdminLessonRow) => {
    setEditingLesson(lesson);
    setLesModuleId(lesson.module_id);
    setLesOrder(String(lesson.lesson_order));
    setLesTitle(lesson.title);
    setLesSummary(lesson.summary);
    setLesContentType(lesson.content_type);
    setLesDuration(lesson.duration_minutes !== null ? String(lesson.duration_minutes) : '');
    setLesMarkdown(lesson.content_markdown ?? '');
    setLesPreview(lesson.is_preview);
    setLesPublished(lesson.is_published);
    setLesFile(null);
    setLesExistingPath(lesson.storage_path);
    setLesError(null);
    setLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !lesModuleId || isSavingLesson) return;

    const orderNum = Number(lesOrder);
    if (!lesTitle.trim()) {
      setLesError('Lesson title is required.');
      return;
    }
    if (!Number.isFinite(orderNum) || orderNum < 1) {
      setLesError('Lesson order must be 1 or greater.');
      return;
    }

    const durationNum = lesDuration.trim() ? Number(lesDuration) : null;
    if (durationNum !== null && (!Number.isFinite(durationNum) || durationNum < 0)) {
      setLesError('Duration must be 0 or greater.');
      return;
    }

    setLesError(null);
    setIsSavingLesson(true);
    try {
      let storageBucket: string | null = lesExistingPath ? 'lesson-materials' : null;
      let storagePath: string | null = lesExistingPath;

      if (lesFile) {
        const uploaded = await uploadLessonMaterialFile(
          lesFile,
          activeCourse.id,
          lesModuleId
        );
        storageBucket = uploaded.storage_bucket;
        storagePath = uploaded.storage_path;
      }

      if (editingLesson) {
        await updateLesson(editingLesson.id, {
          lesson_order: orderNum,
          title: lesTitle,
          summary: lesSummary,
          content_markdown: lesMarkdown,
          content_type: lesContentType,
          storage_bucket: storageBucket,
          storage_path: storagePath,
          duration_minutes: durationNum,
          is_preview: lesPreview,
          is_published: lesPublished,
        });
        onNotify('success', `Updated lesson "${lesTitle.trim()}".`);
      } else {
        await createLesson({
          course_id: activeCourse.id,
          module_id: lesModuleId,
          lesson_order: orderNum,
          title: lesTitle,
          summary: lesSummary,
          content_markdown: lesMarkdown,
          content_type: lesContentType,
          storage_bucket: storageBucket,
          storage_path: storagePath,
          duration_minutes: durationNum,
          is_preview: lesPreview,
          is_published: lesPublished,
        });
        onNotify('success', `Created lesson "${lesTitle.trim()}".`);
      }
      await onRefresh();
      setLessonModalOpen(false);
    } catch (err) {
      setLesError(err instanceof Error ? err.message : 'Unable to save lesson.');
    } finally {
      setIsSavingLesson(false);
    }
  };

  const handleToggleLessonPublish = async (lesson: AdminLessonRow) => {
    try {
      const updated = await updateLesson(lesson.id, {
        is_published: !lesson.is_published,
      });
      await onRefresh();
      onNotify(
        'success',
        `"${updated.title}" is now ${updated.is_published ? 'published' : 'draft'}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update lesson.');
    }
  };

  const handleToggleLessonPreview = async (lesson: AdminLessonRow) => {
    try {
      const updated = await updateLesson(lesson.id, {
        is_preview: !lesson.is_preview,
      });
      await onRefresh();
      onNotify(
        'success',
        `"${updated.title}" marked as ${updated.is_preview ? 'Preview' : 'Enrolled-Only'}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update lesson access.');
    }
  };

  const handleDeleteLesson = (lesson: AdminLessonRow) => {
    onRequestConfirm({
      title: `Delete Lesson "${lesson.title}"`,
      description:
        'Deletes this lesson record from public.lessons. Lessons with existing learner progress rows cannot be deleted to protect historical learning records.',
      confirmLabel: 'Delete Lesson',
      tone: 'danger',
      onConfirm: async () => {
        await deleteLesson(lesson.id);
        await onRefresh();
        onNotify('success', `Deleted lesson "${lesson.title}".`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Curriculum Builder"
        title="Modules & Lesson Management"
        description="Structure ordered modules and private lessons per course. Lesson attachments are stored privately inside the lesson-materials Supabase Storage bucket."
        actions={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#07152B] px-4 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        }
      />

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && courses.length === 0 ? (
        <AdminLoadingRows rows={4} message="Loading courses, modules, and lessons..." />
      ) : courses.length === 0 ? (
        <AdminEmptyState
          title="No Courses Available"
          description="Create at least one course in Course Management before adding modules and lessons."
        />
      ) : (
        <>
          {/* Course Selector Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#07152B] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
              <label
                htmlFor="curriculum-course-select"
                className="text-xs font-semibold text-[#94A3B8] whitespace-nowrap"
              >
                Active Course:
              </label>
              <select
                id="curriculum-course-select"
                value={activeCourse?.id ?? ''}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="h-10 w-full max-w-md rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm font-semibold text-white focus:border-[#F4BE2C] focus:outline-none"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {c.is_archived ? '(Archived)' : c.is_published ? '' : '(Draft)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openCreateModule}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Module</span>
              </button>
              <button
                type="button"
                disabled={courseModules.length === 0}
                onClick={() => openCreateLesson()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-45 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Lesson</span>
              </button>
            </div>
          </div>

          {/* Modules & Lessons List */}
          {courseModules.length === 0 ? (
            <AdminEmptyState
              title="No Modules Created for This Course"
              description="Add your first curriculum module to begin sequencing lessons."
              action={
                <button
                  type="button"
                  onClick={openCreateModule}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Create Module 1</span>
                </button>
              }
            />
          ) : (
            <div className="space-y-4">
              {courseModules.map((mod) => {
                const modLessons = courseLessons.filter((l) => l.module_id === mod.id);
                return (
                  <section
                    key={mod.id}
                    className="rounded-xl border border-white/10 bg-[#07152B] overflow-hidden"
                  >
                    <div className="flex flex-col gap-3 border-b border-white/10 bg-[#061124] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="font-mono-tabular font-bold text-[#F4BE2C]">
                            Module {mod.module_order}
                          </span>
                          <PublicationStatusIndicator isPublished={mod.is_published} />
                          <span className="font-mono-tabular text-[#94A3B8]">
                            {modLessons.length} lesson{modLessons.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <h2 className="mt-1 text-base font-bold text-white">{mod.title}</h2>
                        {mod.description && (
                          <p className="mt-0.5 text-xs text-[#94A3B8]">{mod.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCreateLesson(mod.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#F4BE2C] px-3 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lesson</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModule(mod)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteModule(mod)}
                          aria-label={`Delete module ${mod.title}`}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-red-400/35 bg-red-950/35 px-2.5 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {modLessons.length === 0 ? (
                      <div className="px-5 py-6 text-xs text-[#94A3B8]">
                        No lessons in this module yet. Add a lesson above.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/10">
                        {modLessons.map((lesson) => (
                          <div
                            key={lesson.id}
                            className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono-tabular font-semibold text-[#F4BE2C]">
                                  #{lesson.lesson_order}
                                </span>
                                <span className="uppercase text-[#94A3B8]">
                                  {lesson.content_type.replace('_', ' ')}
                                </span>
                                {lesson.duration_minutes !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-tabular text-[#94A3B8]">
                                      {lesson.duration_minutes} min
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <PublicationStatusIndicator isPublished={lesson.is_published} />
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold ${
                                    lesson.is_preview ? 'text-sky-300' : 'text-[#CBD5E1]'
                                  }`}
                                >
                                  {lesson.is_preview ? (
                                    <>
                                      <Unlock className="h-3 w-3" aria-hidden="true" />
                                      <span>Preview</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-3 w-3" aria-hidden="true" />
                                      <span>Enrolled Only</span>
                                    </>
                                  )}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-white">{lesson.title}</p>
                              {lesson.storage_path && (
                                <p className="truncate font-mono-tabular text-[11px] text-[#94A3B8]">
                                  Storage: {lesson.storage_bucket}/{lesson.storage_path}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleToggleLessonPreview(lesson)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                              >
                                {lesson.is_preview ? 'Lock to Enrolled' : 'Mark Preview'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleLessonPublish(lesson)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
                              >
                                {lesson.is_published ? (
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
                              <button
                                type="button"
                                onClick={() => openEditLesson(lesson)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-white hover:border-[#F4BE2C] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLesson(lesson)}
                                aria-label={`Delete lesson ${lesson.title}`}
                                className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-red-400/35 bg-red-950/35 px-2.5 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Module Modal */}
      {moduleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="module-modal-title"
          onClick={() => !isSavingMod && setModuleModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveModule(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="module-modal-title" className="text-lg font-bold text-white">
                    {editingModule ? 'Edit Module' : 'Create Module'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">{activeCourse?.title}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingMod}
                onClick={() => setModuleModalOpen(false)}
                aria-label="Close module modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="mod-order" className="block text-xs font-semibold text-[#CBD5E1]">
                    Order
                  </label>
                  <input
                    id="mod-order"
                    type="number"
                    min={1}
                    required
                    value={modOrder}
                    onChange={(e) => setModOrder(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="mod-title" className="block text-xs font-semibold text-[#CBD5E1]">
                    Module Title
                  </label>
                  <input
                    id="mod-title"
                    type="text"
                    required
                    value={modTitle}
                    onChange={(e) => setModTitle(e.target.value)}
                    placeholder="e.g. Liquidity & Order Blocks"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mod-desc" className="block text-xs font-semibold text-[#CBD5E1]">
                  Description
                </label>
                <textarea
                  id="mod-desc"
                  rows={3}
                  value={modDescription}
                  onChange={(e) => setModDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={modPublished}
                  onChange={(e) => setModPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                />
                <span>Publish module</span>
              </label>

              {modError && (
                <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {modError}
                </p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={isSavingMod}
                onClick={() => setModuleModalOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/20 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingMod}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#F4BE2C] px-5 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                {isSavingMod ? 'Saving...' : 'Save Module'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lesson Modal */}
      {lessonModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lesson-modal-title"
          onClick={() => !isSavingLesson && setLessonModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleSaveLesson(e)}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="lesson-modal-title" className="text-lg font-bold text-white">
                    {editingLesson ? `Edit Lesson: ${editingLesson.title}` : 'Create Lesson'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">{activeCourse?.title}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingLesson}
                onClick={() => setLessonModalOpen(false)}
                aria-label="Close lesson modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label htmlFor="les-module" className="block text-xs font-semibold text-[#CBD5E1]">
                    Module
                  </label>
                  <select
                    id="les-module"
                    value={lesModuleId}
                    disabled={Boolean(editingLesson)}
                    onChange={(e) => setLesModuleId(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none disabled:opacity-60"
                  >
                    {courseModules.map((m) => (
                      <option key={m.id} value={m.id}>
                        Module {m.module_order}: {m.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="les-order" className="block text-xs font-semibold text-[#CBD5E1]">
                    Lesson Order
                  </label>
                  <input
                    id="les-order"
                    type="number"
                    min={1}
                    required
                    value={lesOrder}
                    onChange={(e) => setLesOrder(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="les-title" className="block text-xs font-semibold text-[#CBD5E1]">
                  Lesson Title
                </label>
                <input
                  id="les-title"
                  type="text"
                  required
                  value={lesTitle}
                  onChange={(e) => setLesTitle(e.target.value)}
                  placeholder="e.g. Identifying Fair Value Gaps on H4"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="les-type" className="block text-xs font-semibold text-[#CBD5E1]">
                    Content Type
                  </label>
                  <select
                    id="les-type"
                    value={lesContentType}
                    onChange={(e) => setLesContentType(e.target.value as LessonContentType)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="article">Article</option>
                    <option value="video">Video</option>
                    <option value="pdf">PDF Study Pack</option>
                    <option value="chart_study">Chart Study</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="les-duration" className="block text-xs font-semibold text-[#CBD5E1]">
                    Duration (Minutes, Optional)
                  </label>
                  <input
                    id="les-duration"
                    type="number"
                    min={0}
                    value={lesDuration}
                    onChange={(e) => setLesDuration(e.target.value)}
                    placeholder="e.g. 25"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 font-mono-tabular text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="les-summary" className="block text-xs font-semibold text-[#CBD5E1]">
                  Lesson Summary
                </label>
                <input
                  id="les-summary"
                  type="text"
                  value={lesSummary}
                  onChange={(e) => setLesSummary(e.target.value)}
                  placeholder="Key takeaway for enrolled learners"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="les-markdown" className="block text-xs font-semibold text-[#CBD5E1]">
                  Lesson Notes / Markdown
                </label>
                <textarea
                  id="les-markdown"
                  rows={4}
                  value={lesMarkdown}
                  onChange={(e) => setLesMarkdown(e.target.value)}
                  placeholder="Written study guide or execution checklist..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="les-file" className="block text-xs font-semibold text-[#CBD5E1]">
                  Private Lesson Attachment (lesson-materials bucket, Optional)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 rounded-xl border border-white/15 bg-[#030B1C] p-3 sm:flex-row sm:items-center sm:justify-between">
                  <input
                    id="les-file"
                    type="file"
                    onChange={(e) => setLesFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-[#CBD5E1] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F4BE2C] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#030B1C]"
                  />
                  {lesFile ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#F4BE2C]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lesFile.name}</span>
                    </span>
                  ) : lesExistingPath ? (
                    <span className="truncate font-mono-tabular text-[11px] text-[#94A3B8]">
                      Current: {lesExistingPath}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lesPublished}
                    onChange={(e) => setLesPublished(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                  />
                  <span>Publish lesson</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lesPreview}
                    onChange={(e) => setLesPreview(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                  />
                  <span>Allow approved learners to preview without enrollment</span>
                </label>
              </div>

              {lesError && (
                <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {lesError}
                </p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={isSavingLesson}
                onClick={() => setLessonModalOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/20 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingLesson}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#F4BE2C] px-5 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                {isSavingLesson ? 'Saving...' : 'Save Lesson'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
