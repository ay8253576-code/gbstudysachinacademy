import { CirclePlay, FileText, History, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../types/portal';
import {
  BRAND_ICON_URL,
  buildPlayerUrl,
  formatWatchedAt,
} from '../utils/portal';

interface HistoryPageProps {
  items: HistoryItem[];
  onClear: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenPdf: (pdf: { url: string; title: string }) => void;
}

export function HistoryPage({
  items,
  onClear,
  onOpenCourse,
  onOpenPdf,
}: HistoryPageProps) {
  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Recently watched lectures and opened study notes.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border bg-background p-10 text-center divshadow">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-muted text-muted-foreground">
            <History className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold">No History Yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Lectures and study notes you open will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const isNote = item.type === 'notes';
            const when = formatWatchedAt(item.watchedAt);
            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-t-[6px] border-t-muted bg-background p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start gap-3">
                  <div className="relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-lg bg-muted/40">
                    <img
                      src={item.thumbnail || BRAND_ICON_URL}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = BRAND_ICON_URL;
                      }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{isNote ? 'Notes / PDF' : 'Lecture'}</span>
                      {when && <span>• {when}</span>}
                    </div>
                    <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
                      {item.title}
                    </h3>
                    {item.batchTitle && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {item.batchTitle}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  {isNote && item.pdfUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPdf({ url: item.pdfUrl || '', title: item.title })
                      }
                      className="flex items-center justify-center gap-2 rounded-md bg-muted px-3 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white cursor-pointer"
                    >
                      <FileText className="h-4 w-4" />
                      Open PDF
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        window.location.href = buildPlayerUrl(
                          item.courseId,
                          item.contentId
                        );
                      }}
                      className="flex items-center justify-center gap-2 rounded-md bg-muted px-3 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white cursor-pointer"
                    >
                      <CirclePlay className="h-4 w-4" />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenCourse(item.courseId)}
                    className="rounded-md bg-muted px-3 py-2 text-sm font-medium transition hover:bg-muted/70 cursor-pointer"
                  >
                    Open Batch
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
