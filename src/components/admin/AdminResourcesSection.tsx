import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  FolderLock,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminCourseRow,
  AdminModuleRow,
  AdminResourceRow,
  createResource,
  deleteResource,
  resolveResourceDownloadUrl,
  ResourceAccessLevel,
  ResourceTypeDb,
  updateResourcePublication,
  uploadResourceFile,
} from '../../services/adminService';
import { AdminConfirmConfig } from './AdminConfirmDialog';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminLoadingRows,
  AdminSectionHeader,
  formatAdminDate,
  PublicationStatusIndicator,
} from './AdminUiPrimitives';

interface AdminResourcesSectionProps {
  currentAdminId: string;
  courses: AdminCourseRow[];
  modules: AdminModuleRow[];
  resources: AdminResourceRow[];
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (type: 'success' | 'error', message: string) => void;
  onRequestConfirm: (config: AdminConfirmConfig) => void;
}

const ACCESS_LABELS: Record<ResourceAccessLevel, string> = {
  public_preview: 'Public Preview',
  approved_members: 'Approved Members Only',
  enrolled_only: 'Enrolled Course Learners',
  admin_only: 'Admin Only',
};

export const AdminResourcesSection: React.FC<AdminResourcesSectionProps> = ({
  currentAdminId,
  courses,
  modules,
  resources,
  isLoading,
  error,
  onRefresh,
  onNotify,
  onRequestConfirm,
}) => {
  const [accessFilter, setAccessFilter] = useState<'all' | ResourceAccessLevel>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  // Create resource state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Trading Templates');
  const [description, setDescription] = useState('');
  const [accessLevel, setAccessLevel] = useState<ResourceAccessLevel>('approved_members');
  const [resourceType, setResourceType] = useState<ResourceTypeDb>('document');
  const [courseId, setCourseId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isPublished, setIsPublished] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<{
    title: string;
    url: string;
    isSigned: boolean;
  } | null>(null);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);

  const filteredModulesForForm = useMemo(
    () =>
      courseId
        ? modules
            .filter((m) => m.course_id === courseId)
            .sort((a, b) => a.module_order - b.module_order)
        : [],
    [modules, courseId]
  );

  const filteredResources = useMemo(() => {
    return resources.filter((r) => {
      const matchAccess = accessFilter === 'all' || r.access_level === accessFilter;
      const matchCourse =
        courseFilter === 'all' ||
        (courseFilter === 'general' ? !r.course_id : r.course_id === courseFilter);
      return matchAccess && matchCourse;
    });
  }, [resources, accessFilter, courseFilter]);

  const resetForm = () => {
    setTitle('');
    setCategory('Trading Templates');
    setDescription('');
    setAccessLevel('approved_members');
    setResourceType('document');
    setCourseId('');
    setModuleId('');
    setExternalUrl('');
    setSelectedFile(null);
    setIsPublished(true);
    setFormError(null);
  };

  const handleAccessLevelChange = (next: ResourceAccessLevel) => {
    setAccessLevel(next);
    if (next !== 'public_preview' && resourceType === 'external_link') {
      setResourceType('document');
      setExternalUrl('');
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!title.trim()) {
      setFormError('Resource title is required.');
      return;
    }

    if (accessLevel === 'enrolled_only' && !courseId) {
      setFormError('Enrolled-only resources must be linked to a specific course.');
      return;
    }

    if (moduleId && !courseId) {
      setFormError('Select the parent course before linking a module.');
      return;
    }

    const isExternal = accessLevel === 'public_preview' && resourceType === 'external_link';
    if (isExternal) {
      if (!/^https?:\/\/\S+$/i.test(externalUrl.trim())) {
        setFormError('Enter a valid http:// or https:// external URL.');
        return;
      }
    } else if (!selectedFile) {
      setFormError(
        accessLevel === 'public_preview'
          ? 'Upload a file to academy-public-media or switch type to External Link.'
          : 'Protected resources require uploading a file to the private member-resources bucket.'
      );
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      let storageBucket: string | null = null;
      let storagePath: string | null = null;
      let fileName: string | null = null;
      let mimeType: string | null = null;
      let fileSizeBytes: number | null = null;

      if (!isExternal && selectedFile) {
        const uploaded = await uploadResourceFile(selectedFile, accessLevel);
        storageBucket = uploaded.storage_bucket;
        storagePath = uploaded.storage_path;
        fileName = uploaded.file_name;
        mimeType = uploaded.mime_type;
        fileSizeBytes = uploaded.file_size_bytes;
      }

      const created = await createResource({
        course_id: courseId || null,
        module_id: courseId && moduleId ? moduleId : null,
        title,
        category: category || 'General',
        description,
        resource_type: resourceType,
        storage_bucket: storageBucket,
        storage_path: storagePath,
        external_url: isExternal ? externalUrl.trim() : null,
        file_name: fileName,
        mime_type: mimeType,
        file_size_bytes: fileSizeBytes,
        access_level: accessLevel,
        is_published: isPublished,
        uploaded_by: currentAdminId,
      });

      await onRefresh();
      setModalOpen(false);
      resetForm();
      onNotify('success', `Saved resource "${created.title}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePublished = async (res: AdminResourceRow) => {
    try {
      const updated = await updateResourcePublication(res.id, !res.is_published);
      await onRefresh();
      onNotify(
        'success',
        `"${updated.title}" is now ${updated.is_published ? 'published' : 'hidden'}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update visibility.');
    }
  };

  const handleDeleteResource = (res: AdminResourceRow) => {
    onRequestConfirm({
      title: `Delete Resource "${res.title}"`,
      description:
        'Deletes this resource metadata record from public.resources. Learners will immediately lose access to new signed downloads.',
      confirmLabel: 'Delete Resource',
      tone: 'danger',
      onConfirm: async () => {
        await deleteResource(res.id);
        await onRefresh();
        onNotify('success', `Deleted resource "${res.title}".`);
      },
    });
  };

  const handleGenerateLink = async (res: AdminResourceRow) => {
    try {
      const url = await resolveResourceDownloadUrl(res);
      if (!url) {
        onNotify('error', 'This resource does not have an attached file or URL.');
        return;
      }
      setGeneratedLink({
        title: res.title,
        url,
        isSigned: res.storage_bucket === 'member-resources',
      });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Could not resolve download link.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        eyebrow="Asset Governance"
        title="Learning Resources"
        description="Manage public previews (academy-public-media or external links) and private member assets (member-resources bucket with short-lived signed URLs)."
        actions={
          <>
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
            <button
              type="button"
              onClick={() => {
                resetForm();
                setModalOpen(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F4BE2C] px-4 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Upload Resource</span>
            </button>
          </>
        }
      />

      {generatedLink && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#F4BE2C]/45 bg-[#0B1B36] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F4BE2C]">
              {generatedLink.isSigned
                ? '90-Second Private Signed URL Ready'
                : 'Public Resource URL Ready'}
            </p>
            <p className="truncate text-sm font-semibold text-white">
              {generatedLink.title}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={generatedLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F4BE2C] px-3.5 py-1.5 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Resource</span>
            </a>
            <button
              type="button"
              onClick={() => setGeneratedLink(null)}
              aria-label="Dismiss generated link"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            ['all', 'public_preview', 'approved_members', 'enrolled_only', 'admin_only'] as const
          ).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setAccessFilter(lvl)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                accessFilter === lvl
                  ? 'bg-[#F4BE2C] text-[#030B1C]'
                  : 'border border-white/15 bg-[#07152B] text-[#CBD5E1] hover:border-white/30'
              }`}
            >
              {lvl === 'all' ? 'All Access Levels' : ACCESS_LABELS[lvl]}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter resources by course"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="h-10 rounded-xl border border-white/15 bg-[#07152B] px-3 text-xs text-white focus:border-[#F4BE2C] focus:outline-none"
        >
          <option value="all">All Courses</option>
          <option value="general">Academy-Wide (No Course)</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {error && <AdminErrorBanner message={error} onRetry={() => void onRefresh()} />}

      {isLoading && resources.length === 0 ? (
        <AdminLoadingRows rows={4} message="Querying public.resources..." />
      ) : filteredResources.length === 0 ? (
        <AdminEmptyState
          title="No Learning Resources Recorded"
          description="Upload worksheets, trading templates, PDFs, or preview links to organize academy learning assets."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#07152B]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-[#061124] text-xs font-semibold tracking-wider text-[#94A3B8] uppercase">
              <tr>
                <th className="px-5 py-3.5">Resource</th>
                <th className="px-5 py-3.5">Course / Module</th>
                <th className="px-5 py-3.5">Delivery & Access</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredResources.map((res) => {
                const course = res.course_id ? courseMap.get(res.course_id) : null;
                const mod = res.module_id ? moduleMap.get(res.module_id) : null;
                return (
                  <tr key={res.id} className="hover:bg-white/[0.03]">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white">{res.title}</p>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        {res.category} · {res.resource_type.replace('_', ' ')} ·{' '}
                        <span className="font-mono-tabular">{formatAdminDate(res.created_at)}</span>
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#CBD5E1]">
                      <p className="font-medium text-white">
                        {course?.title ?? 'Academy-Wide'}
                      </p>
                      {mod && <p className="mt-0.5 text-[#94A3B8]">Module {mod.module_order}: {mod.title}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-[#F4BE2C]">
                        {ACCESS_LABELS[res.access_level]}
                      </p>
                      <p className="mt-0.5 truncate max-w-[220px] font-mono-tabular text-[#94A3B8]">
                        {res.external_url
                          ? res.external_url
                          : `${res.storage_bucket}/${res.file_name ?? res.storage_path}`}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <PublicationStatusIndicator isPublished={res.is_published} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleGenerateLink(res)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-white hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
                        >
                          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Access</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePublished(res)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#030B1C] px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] cursor-pointer"
                        >
                          {res.is_published ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Hide</span>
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
                          onClick={() => handleDeleteResource(res)}
                          aria-label={`Delete resource ${res.title}`}
                          className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-red-400/35 bg-red-950/35 px-2.5 py-1 text-xs font-semibold text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload / Create Resource Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resource-modal-title"
          onClick={() => !isSubmitting && setModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateResource(e)}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/15 bg-[#07152B] p-6 text-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                  <FolderLock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="resource-modal-title" className="text-lg font-bold text-white">
                    Upload Learning Resource
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Enforces public vs private Supabase Storage bucket isolation
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setModalOpen(false)}
                aria-label="Close resource modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="res-title" className="block text-xs font-semibold text-[#CBD5E1]">
                  Resource Title
                </label>
                <input
                  id="res-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Institutional Risk Sizing Worksheet"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="res-access" className="block text-xs font-semibold text-[#CBD5E1]">
                    Access Level
                  </label>
                  <select
                    id="res-access"
                    value={accessLevel}
                    onChange={(e) =>
                      handleAccessLevelChange(e.target.value as ResourceAccessLevel)
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="approved_members">Approved Members (Private)</option>
                    <option value="enrolled_only">Enrolled Course Only (Private)</option>
                    <option value="admin_only">Admin Only (Private)</option>
                    <option value="public_preview">Public Preview</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="res-type" className="block text-xs font-semibold text-[#CBD5E1]">
                    Resource Type
                  </label>
                  <select
                    id="res-type"
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value as ResourceTypeDb)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="document">Document / PDF</option>
                    <option value="template">Trading Template</option>
                    <option value="worksheet">Worksheet</option>
                    <option value="video">Video File</option>
                    {accessLevel === 'public_preview' && (
                      <option value="external_link">External URL (Public Only)</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="res-course" className="block text-xs font-semibold text-[#CBD5E1]">
                    Course {accessLevel === 'enrolled_only' ? '(Required)' : '(Optional)'}
                  </label>
                  <select
                    id="res-course"
                    value={courseId}
                    onChange={(e) => {
                      setCourseId(e.target.value);
                      setModuleId('');
                    }}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  >
                    <option value="">Academy-Wide (No Specific Course)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="res-module" className="block text-xs font-semibold text-[#CBD5E1]">
                    Module (Optional)
                  </label>
                  <select
                    id="res-module"
                    disabled={!courseId}
                    value={moduleId}
                    onChange={(e) => setModuleId(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3 text-sm text-white focus:border-[#F4BE2C] focus:outline-none disabled:opacity-50"
                  >
                    <option value="">Entire Course</option>
                    {filteredModulesForForm.map((m) => (
                      <option key={m.id} value={m.id}>
                        Module {m.module_order}: {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="res-category" className="block text-xs font-semibold text-[#CBD5E1]">
                  Category Label
                </label>
                <input
                  id="res-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              {accessLevel === 'public_preview' && resourceType === 'external_link' ? (
                <div>
                  <label htmlFor="res-url" className="block text-xs font-semibold text-[#CBD5E1]">
                    External URL (Public Preview Only)
                  </label>
                  <input
                    id="res-url"
                    type="url"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="res-file" className="block text-xs font-semibold text-[#CBD5E1]">
                    Upload File (
                    {accessLevel === 'public_preview'
                      ? 'academy-public-media'
                      : 'private member-resources'}
                    )
                  </label>
                  <div className="mt-1.5 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#030B1C] p-3">
                    <input
                      id="res-file"
                      type="file"
                      required
                      onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                      className="text-xs text-[#CBD5E1] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F4BE2C] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#030B1C]"
                    />
                    {selectedFile && (
                      <span className="inline-flex items-center gap-1 text-xs text-[#F4BE2C]">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{selectedFile.name}</span>
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="res-desc" className="block text-xs font-semibold text-[#CBD5E1]">
                  Description
                </label>
                <textarea
                  id="res-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#030B1C] px-3.5 py-2.5 text-sm text-white focus:border-[#F4BE2C] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-white/25 bg-[#030B1C] accent-[#F4BE2C]"
                />
                <span>Publish resource immediately</span>
              </label>

              {formError && (
                <p role="alert" className="rounded-lg border border-red-400/35 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setModalOpen(false)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/20 bg-[#030B1C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#F4BE2C] px-5 py-2 text-xs font-bold text-[#030B1C] hover:bg-[#D99B13] disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? 'Uploading...' : 'Save Resource'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
