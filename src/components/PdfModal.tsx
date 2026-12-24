import React, { useEffect, useState } from 'react';
import { X, ExternalLink, Download, FileText, Loader2 } from 'lucide-react';
import { getPdfViewerUrl, extractPdfUrl, getProxiedStreamUrl } from '../services/api';
import { fetchPlayablePdfBlobUrl } from '../utils/crypto';
import { TELEGRAM_URL } from './TelegramModal';

interface PdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  pdfUrl: string;
  isEncrypted?: boolean | string | number;
  encryptionKey?: string;
}

export const PdfModal: React.FC<PdfModalProps> = ({
  isOpen,
  onClose,
  title,
  pdfUrl,
  isEncrypted,
  encryptionKey,
}) => {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loadingPdf, setLoadingPdf] = useState<boolean>(false);
  const [fallbackMode, setFallbackMode] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen || !pdfUrl) {
      setBlobUrl('');
      setLoadingPdf(false);
      setFallbackMode(false);
      return;
    }

    let cancelled = false;
    let createdObjectUrl = '';
    setLoadingPdf(true);
    setFallbackMode(false);
    setBlobUrl('');

    const effectiveKey =
      Number(isEncrypted) === 1 || encryptionKey ? encryptionKey : undefined;

    fetchPlayablePdfBlobUrl(pdfUrl, effectiveKey)
      .then((objectUrl) => {
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdObjectUrl = objectUrl;
        setBlobUrl(objectUrl);
        setLoadingPdf(false);
      })
      .catch(() => {
        if (!cancelled) {
          setFallbackMode(true);
          setLoadingPdf(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [isOpen, pdfUrl, isEncrypted, encryptionKey]);

  if (!isOpen || !pdfUrl) return null;

  const directPdfUrl = extractPdfUrl(pdfUrl);
  const proxiedPdfUrl = getProxiedStreamUrl(directPdfUrl);
  const viewerUrl = getPdfViewerUrl(pdfUrl);
  const activeFrameSrc = blobUrl || (fallbackMode ? viewerUrl : '');
  const activeDownloadHref = blobUrl || proxiedPdfUrl || directPdfUrl;
  const safeFileName = `${(title || 'GB_STUDY_Notes')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .slice(0, 60) || 'GB_STUDY_Notes'}.pdf`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter relative flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-background px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5 pr-4">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold" title={title}>
                {title || 'Lecture PDF Handout'}
              </h3>
              <p className="truncate text-[11px] text-muted-foreground">
                GB STUDY Official Lecture Notes
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={activeDownloadHref}
              download={safeFileName}
              target={blobUrl ? undefined : '_blank'}
              rel={blobUrl ? undefined : 'noopener noreferrer'}
              className="inline-flex items-center gap-1.5 rounded-md bg-green-400 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-green-600"
              title="Download PDF"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
            <a
              href={blobUrl || viewerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              title="Open full viewer in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Tab</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
              aria-label="Close PDF viewer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* PDF Frame */}
        <div className="relative flex-1 w-full bg-muted">
          {loadingPdf && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/90 text-sm text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-[#5a4bda] dark:text-[#29ff94]" />
              <span>Loading &amp; preparing PDF notes...</span>
            </div>
          )}
          {activeFrameSrc && (
            <iframe
              src={activeFrameSrc}
              title={title}
              className="h-full w-full border-0"
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          <span className="truncate">Provided free by GB STUDY for student preparation</span>
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-2 shrink-0 font-semibold text-[#5a4bda] hover:underline dark:text-[#29ff94]"
          >
            Join Telegram for more notes →
          </a>
        </div>
      </div>
    </div>
  );
};
