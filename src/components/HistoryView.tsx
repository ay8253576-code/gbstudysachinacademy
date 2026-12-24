import React, { useMemo } from 'react';
import { History, Play, FileText, Trash2 } from 'lucide-react';
import { HistoryItem } from '../types';
import { APP_LOGO } from './TelegramModal';

interface HistoryViewProps {
  items: HistoryItem[];
  onResume: (item: HistoryItem) => void;
  onOpenPdf: (title: string, url: string, item?: HistoryItem) => void;
  onClearHistory: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  onResume,
  onOpenPdf,
  onClearHistory,
}) => {
  const grouped = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    items.forEach((item) => {
      const label = new Date(item.watchedAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      map.set(label, [...(map.get(label) || []), item]);
    });
    return Array.from(map.entries());
  }, [items]);

  return (
    <div className="mx-auto w-full max-w-5xl px-3 py-5 sm:px-4">
      <div className="mb-6 flex items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-lg font-semibold sm:text-xl">History</h1>
          <p className="text-xs text-muted-foreground">Your recent study activity</p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-destructive transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="grid min-h-[50vh] place-items-center text-center">
          <div>
            <History className="mx-auto h-12 w-12 text-muted-foreground/60" />
            <h2 className="mt-4 text-lg font-semibold">No history yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Watched lectures and opened PDF notes will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([dateLabel, dateItems]) => (
            <section key={dateLabel}>
              <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{dateLabel}</h2>
              <div className="grid grid-cols-1 gap-4">
                {dateItems.map((item) =>
                  item.type === 'lecture' ? (
                    <article
                      key={item.id}
                      className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md sm:p-4"
                    >
                      <div className="flex items-start gap-3">
                        <img
                          src={item.thumbnail || APP_LOGO}
                          alt={item.title}
                          className="h-14 w-16 shrink-0 rounded-xl object-cover bg-muted"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = APP_LOGO;
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>Lecture</span>
                            <span>•</span>
                            <span>
                              {new Date(item.watchedAt).toLocaleTimeString('en-IN', {
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          </div>
                          <h3 className="truncate text-sm font-semibold sm:text-base" title={item.title}>
                            {item.title}
                          </h3>
                          <p className="truncate text-xs text-muted-foreground mt-0.5">
                            {item.batchName}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2 sm:max-w-md sm:pl-[76px]">
                        <button
                          type="button"
                          onClick={() => onResume(item)}
                          className="flex items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white cursor-pointer"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Resume</span>
                        </button>
                        {item.pdfUrl ? (
                          <button
                            type="button"
                            onClick={() => onOpenPdf(item.title, item.pdfUrl!, item)}
                            className="rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-muted/70 cursor-pointer"
                          >
                            Notes &amp; more
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onResume(item)}
                            className="rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-muted/70 cursor-pointer"
                          >
                            Open Class
                          </button>
                        )}
                      </div>
                    </article>
                  ) : (
                    <article
                      key={item.id}
                      className="rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md sm:p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-sky-100 text-[#5a4bda] dark:bg-sky-900/40 dark:text-[#29ff94]">
                          <FileText className="h-7 w-7" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center gap-2 text-xs uppercase text-muted-foreground">
                            <span>Notes</span>
                            <span>•</span>
                            <span>
                              {new Date(item.watchedAt).toLocaleTimeString('en-IN', {
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </span>
                          </div>
                          <h3 className="truncate text-sm font-semibold sm:text-base" title={item.title}>
                            {item.title}
                          </h3>
                          <p className="truncate text-xs text-muted-foreground">{item.batchName}</p>
                        </div>
                      </div>

                      {item.pdfUrl && (
                        <button
                          type="button"
                          onClick={() => onOpenPdf(item.title, item.pdfUrl!, item)}
                          className="mt-3 flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium transition hover:bg-[#7567ee] hover:text-white cursor-pointer"
                        >
                          <FileText className="h-4 w-4" />
                          <span>View Note</span>
                        </button>
                      )}
                    </article>
                  )
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
