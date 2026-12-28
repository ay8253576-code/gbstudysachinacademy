import { useEffect } from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { isSafeHttpUrl } from '../utils/portal';

interface PdfModalProps {
  pdf: { url: string; title: string } | null;
  onClose: () => void;
}

export function PdfViewerModal({ pdf, onClose }: PdfModalProps) {
  useEffect(() => {
    if (!pdf) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [pdf, onClose]);

  const safeUrl = pdf && isSafeHttpUrl(pdf.url) ? pdf.url : '';
  if (!pdf || !safeUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-menu-pop flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b px-4 py-3 shrink-0">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
            <h3 className="truncate text-sm font-semibold sm:text-base">
              {pdf.title || 'Study Notes'}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border bg-muted px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open Tab</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-md p-1.5 hover:bg-muted cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <iframe
          src={safeUrl}
          title={pdf.title || 'PDF Preview'}
          className="w-full flex-1 bg-muted/20"
        />
      </div>
    </div>
  );
}

interface ImageModalProps {
  image: { url: string; title: string; date?: string } | null;
  onClose: () => void;
}

export function ImageLightboxModal({ image, onClose }: ImageModalProps) {
  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [image, onClose]);

  const safeUrl = image && isSafeHttpUrl(image.url) ? image.url : '';
  if (!image || !safeUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-menu-pop flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold sm:text-base">
              {image.title || 'Image Preview'}
            </h3>
            {image.date && (
              <p className="text-xs text-muted-foreground">{image.date}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border bg-muted px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-md p-1.5 hover:bg-muted cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center overflow-auto bg-muted/20 p-4">
          <img
            src={safeUrl}
            alt={image.title}
            referrerPolicy="no-referrer"
            className="max-h-[75vh] max-w-full rounded-lg object-contain"
          />
        </div>
      </div>
    </div>
  );
}
