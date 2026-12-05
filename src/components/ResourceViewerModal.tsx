import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Package,
  X,
} from 'lucide-react';

export interface ViewableResourceItem {
  id: string;
  title: string;
  category: string;
  description: string;
  resource_type: string;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  external_url: string | null;
  storage_bucket: string | null;
}

interface ResourceViewerModalProps {
  resource: ViewableResourceItem | null;
  resolvedUrl: string | null;
  isLoadingUrl?: boolean;
  urlError?: string | null;
  onClose: () => void;
}

type ViewerKind =
  | 'external'
  | 'pdf'
  | 'image'
  | 'video'
  | 'audio'
  | 'text'
  | 'csv'
  | 'office'
  | 'binary';

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'xml',
  'yaml',
  'yml',
  'log',
  'ini',
  'cfg',
  'conf',
  'mq4',
  'mq5',
  'mqh',
  'pine',
  'set',
  'tpl',
  'js',
  'ts',
  'tsx',
  'jsx',
  'css',
  'html',
  'htm',
  'sql',
  'py',
  'sh',
  'bat',
]);

const OFFICE_EXTENSIONS = new Set([
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'odt',
  'ods',
  'odp',
  'rtf',
]);

function getExtension(fileName: string | null, url: string | null): string {
  const source = fileName || url?.split('?')[0] || '';
  const lastDot = source.lastIndexOf('.');
  if (lastDot === -1) return '';
  return source.slice(lastDot + 1).toLowerCase();
}

function detectViewerKind(
  resource: ViewableResourceItem,
  url: string | null
): ViewerKind {
  if (resource.external_url) return 'external';

  const mime = (resource.mime_type || '').toLowerCase();
  const ext = getExtension(resource.file_name, url);

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'avif', 'ico'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'webm', 'mov', 'm4v', 'ogv', 'mkv'].includes(ext)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)
  ) {
    return 'audio';
  }
  if (mime === 'text/csv' || ext === 'csv' || ext === 'tsv') {
    return 'csv';
  }
  if (
    OFFICE_EXTENSIONS.has(ext) ||
    mime.includes('officedocument') ||
    mime === 'application/msword' ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'application/vnd.ms-powerpoint'
  ) {
    return 'office';
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    return 'text';
  }
  return 'binary';
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes < 0) return 'Unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseCsvRows(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines.slice(0, 200).map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if ((ch === ',' || ch === '\t') && !inQuotes) {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  });
}

export const ResourceViewerModal: React.FC<ResourceViewerModalProps> = ({
  resource,
  resolvedUrl,
  isLoadingUrl = false,
  urlError = null,
  onClose,
}) => {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [csvRawMode, setCsvRawMode] = useState(false);

  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const viewerKind = useMemo(
    () => (resource ? detectViewerKind(resource, resolvedUrl) : 'binary'),
    [resource, resolvedUrl]
  );

  useEffect(() => {
    if (!resource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resource, onClose]);

  useEffect(() => {
    setTextContent(null);
    setTextError(null);
    setTextLoading(false);
    setCsvRawMode(false);

    if (!resource || !resolvedUrl) return;
    if (viewerKind !== 'text' && viewerKind !== 'csv') return;

    const controller = new AbortController();
    setTextLoading(true);
    fetch(resolvedUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Unable to load file preview (${res.status}).`);
        }
        return res.text();
      })
      .then((content) => {
        setTextContent(content);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setTextError(
          err instanceof Error ? err.message : 'Could not load text content.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setTextLoading(false);
      });

    return () => controller.abort();
  }, [resource, resolvedUrl, viewerKind]);

  // Wrap PDFs into a typed application/pdf Blob URL so browsers always render inline
  // instead of prompting download when Storage served generic octet-stream metadata.
  useEffect(() => {
    let createdObjectUrl: string | null = null;
    setPdfBlobUrl(null);
    setPdfLoading(false);

    if (!resource || !resolvedUrl || viewerKind !== 'pdf') return;

    const controller = new AbortController();
    setPdfLoading(true);
    fetch(resolvedUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Unable to load PDF (${res.status}).`);
        }
        const buffer = await res.arrayBuffer();
        const blob = new Blob([buffer], { type: 'application/pdf' });
        createdObjectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdObjectUrl);
      })
      .catch(() => {
        // Fallback to direct signed URL in iframe if CORS/fetch fails
        if (!controller.signal.aborted) setPdfBlobUrl(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPdfLoading(false);
      });

    return () => {
      controller.abort();
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [resource, resolvedUrl, viewerKind]);

  const parsedCsv = useMemo(() => {
    if (viewerKind !== 'csv' || !textContent) return [];
    return parseCsvRows(textContent);
  }, [viewerKind, textContent]);

  if (!resource) return null;

  const HeaderIcon =
    viewerKind === 'image'
      ? ImageIcon
      : viewerKind === 'video'
        ? Film
        : viewerKind === 'audio'
          ? Music
          : viewerKind === 'csv' || viewerKind === 'office'
            ? FileSpreadsheet
            : viewerKind === 'text'
              ? FileCode2
              : viewerKind === 'binary'
                ? Package
                : FileText;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030B1C]/85 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resource-viewer-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#07152B] text-white shadow-[0_24px_64px_-12px_rgba(0,0,0,0.9)]"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#061124] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
              <HeaderIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="resource-viewer-title"
                className="truncate text-base font-bold text-white sm:text-lg"
              >
                {resource.title}
              </h2>
              <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                <span>{resource.category}</span>
                {resource.file_name && <span> · {resource.file_name}</span>}
                {resource.file_size_bytes !== null && (
                  <span> · {formatBytes(resource.file_size_bytes)}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewerKind === 'csv' && textContent && (
              <button
                type="button"
                onClick={() => setCsvRawMode((prev) => !prev)}
                className="inline-flex h-9 items-center rounded-lg border border-white/15 bg-[#030B1C] px-3 text-xs font-semibold text-[#CBD5E1] hover:border-[#F4BE2C] hover:text-[#F4BE2C] cursor-pointer"
              >
                {csvRawMode ? 'Table View' : 'Raw View'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close resource viewer"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#030B1C] text-[#94A3B8] hover:border-[#F4BE2C] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Description Strip */}
        {resource.description && (
          <div className="border-b border-white/10 bg-[#07152B] px-5 py-2.5 text-xs leading-relaxed text-[#CBD5E1]">
            {resource.description}
          </div>
        )}

        {/* In-Site Resource Viewport */}
        <div className="flex-1 overflow-auto bg-[#030B1C] p-4 sm:p-5">
          {isLoadingUrl ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 text-xs text-[#94A3B8]">
              <Loader2 className="h-7 w-7 animate-spin text-[#F4BE2C]" aria-hidden="true" />
              <span>Opening resource inside DWAYZ Academy...</span>
            </div>
          ) : urlError ? (
            <div
              role="alert"
              className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-xl border border-red-400/35 bg-red-950/35 p-6 text-center"
            >
              <AlertCircle className="h-8 w-8 text-red-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-bold text-white">
                Unable to Open Resource
              </p>
              <p className="mt-1 text-xs text-red-200">{urlError}</p>
            </div>
          ) : !resolvedUrl ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center text-center text-xs text-[#94A3B8]">
              <AlertCircle className="h-7 w-7 text-[#F4BE2C]" aria-hidden="true" />
              <p className="mt-2 font-semibold text-white">
                No attached file or URL was found for this resource.
              </p>
            </div>
          ) : viewerKind === 'pdf' ? (
            pdfLoading && !pdfBlobUrl ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-xs text-[#94A3B8]">
                <Loader2 className="h-7 w-7 animate-spin text-[#F4BE2C]" aria-hidden="true" />
                <span>Preparing PDF document preview...</span>
              </div>
            ) : (
              <iframe
                src={`${pdfBlobUrl || resolvedUrl}#toolbar=1&navpanes=0`}
                title={resource.title}
                className="h-[68vh] w-full rounded-xl border border-white/10 bg-white"
              />
            )
          ) : viewerKind === 'image' ? (
            <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-white/10 bg-[#061124] p-3">
              <img
                src={resolvedUrl}
                alt={resource.title}
                className="max-h-[68vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          ) : viewerKind === 'video' ? (
            <div className="flex items-center justify-center rounded-xl border border-white/10 bg-black p-2">
              <video
                src={resolvedUrl}
                controls
                playsInline
                controlsList="nodownload"
                className="max-h-[68vh] w-full rounded-lg"
              >
                Your browser does not support inline video playback.
              </video>
            </div>
          ) : viewerKind === 'audio' ? (
            <div className="mx-auto flex min-h-[240px] max-w-lg flex-col items-center justify-center gap-4 rounded-xl border border-white/10 bg-[#07152B] p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                <Music className="h-7 w-7" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">
                  {resource.file_name ?? resource.title}
                </p>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Playing audio inside DWAYZ Academy
                </p>
              </div>
              <audio
                src={resolvedUrl}
                controls
                controlsList="nodownload"
                className="w-full"
              >
                Your browser does not support inline audio playback.
              </audio>
            </div>
          ) : viewerKind === 'text' || viewerKind === 'csv' ? (
            textLoading ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-xs text-[#94A3B8]">
                <Loader2 className="h-7 w-7 animate-spin text-[#F4BE2C]" aria-hidden="true" />
                <span>Loading file contents...</span>
              </div>
            ) : textError ? (
              <div className="rounded-xl border border-red-400/35 bg-red-950/35 p-5 text-center text-xs text-red-200">
                {textError}
              </div>
            ) : viewerKind === 'csv' && !csvRawMode && parsedCsv.length > 0 ? (
              <div className="max-h-[66vh] overflow-auto rounded-xl border border-white/10 bg-[#07152B]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 bg-[#061124] text-[#F4BE2C]">
                    <tr>
                      {parsedCsv[0].map((header, idx) => (
                        <th
                          key={idx}
                          className="border-b border-white/10 px-3.5 py-2.5 font-semibold whitespace-nowrap"
                        >
                          {header || `Column ${idx + 1}`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-[#E2E8F0]">
                    {parsedCsv.slice(1).map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-white/[0.03]">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={cellIdx}
                            className="px-3.5 py-2 font-mono-tabular whitespace-nowrap"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <pre className="max-h-[66vh] overflow-auto rounded-xl border border-white/10 bg-[#061124] p-4 font-mono-tabular text-xs leading-relaxed whitespace-pre-wrap break-words text-[#E2E8F0]">
                {textContent ?? ''}
              </pre>
            )
          ) : viewerKind === 'office' ? (
            <div className="space-y-3">
              <iframe
                src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(
                  resolvedUrl
                )}`}
                title={resource.title}
                className="h-[64vh] w-full rounded-xl border border-white/10 bg-white"
              />
              <p className="text-center text-[11px] text-[#94A3B8]">
                Displaying {resource.file_name ?? 'Office document'} inline via document viewer.
              </p>
            </div>
          ) : viewerKind === 'external' ? (
            <div className="space-y-3">
              <iframe
                src={resolvedUrl}
                title={resource.title}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                className="h-[62vh] w-full rounded-xl border border-white/10 bg-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#07152B] px-4 py-2.5 text-xs text-[#94A3B8]">
                <span className="truncate">
                  Embedded preview of external resource ({resolvedUrl}). Some external sites block framing.
                </span>
                <a
                  href={resolvedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#F4BE2C] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Visit Source</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex min-h-[300px] max-w-lg flex-col items-center justify-center rounded-xl border border-white/10 bg-[#07152B] p-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F4BE2C]/35 bg-[#030B1C] text-[#F4BE2C]">
                <Package className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">
                {resource.file_name ?? resource.title}
              </h3>
              <p className="mt-1.5 text-xs text-[#94A3B8]">
                Type: <span className="font-mono-tabular text-[#CBD5E1]">{resource.mime_type || 'Binary file'}</span> · Size:{' '}
                <span className="font-mono-tabular text-[#CBD5E1]">{formatBytes(resource.file_size_bytes)}</span>
              </p>
              <p className="mt-3 max-w-md text-xs leading-relaxed text-[#CBD5E1]">
                This file format ({getExtension(resource.file_name, resolvedUrl) || 'custom binary'}) does not support direct browser rendering. Its record and description remain stored inside DWAYZ Academy without triggering automatic downloads.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
