import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  BookOpen,
  Layers3,
  Sparkles,
  History,
  Play,
  Send,
  X,
} from 'lucide-react';
import { Batch, HistoryItem, AppView } from '../types';
import { APP_LOGO, TELEGRAM_URL } from './TelegramModal';

interface StudyDashboardProps {
  batches: Batch[];
  selectedBatch: Batch | null;
  enrolledBatches: Batch[];
  recentHistory: HistoryItem[];
  onSelectBatch: (batch: Batch) => void;
  onSetActiveBatch: (batch: Batch) => void;
  onNavigate: (view: AppView) => void;
  onResumeHistory: (item: HistoryItem) => void;
}

export const StudyDashboard: React.FC<StudyDashboardProps> = ({
  batches,
  selectedBatch,
  enrolledBatches,
  recentHistory,
  onSelectBatch,
  onSetActiveBatch,
  onNavigate,
  onResumeHistory,
}) => {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  const activeBatch = selectedBatch || enrolledBatches[0] || batches[0] || null;

  return (
    <div className="min-h-screen overflow-x-hidden bg-muted/20 pb-12">
      <div className="container mx-auto w-full max-w-[1180px] space-y-5 px-3 py-4 sm:space-y-6 sm:px-6 sm:py-7">
        {/* Top Hero Batch Card matching /study */}
        <section className="relative isolate overflow-hidden rounded-xl border border-white/10 bg-[#7363FC] bg-[url('/assets/img/descriptionHeader.svg')] bg-cover bg-center px-5 py-6 text-white shadow-[0_14px_42px_rgba(15,23,42,0.18)] sm:px-8 sm:py-7">
          <div className="relative flex min-h-[72px] items-center justify-between gap-5">
            <div className="min-w-0">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
                Your batch
              </p>
              {activeBatch ? (
                <button
                  type="button"
                  onClick={() => setIsSwitcherOpen(true)}
                  className="group flex max-w-full items-center gap-2 text-left text-xl font-bold sm:text-2xl cursor-pointer"
                >
                  <span className="max-w-[235px] truncate sm:max-w-[560px]">
                    {activeBatch.course_name}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-hover:translate-y-0.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('batches')}
                  className="text-xl font-bold hover:underline sm:text-2xl cursor-pointer"
                >
                  Explore a batch
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsSwitcherOpen(true)}
              aria-label="Open batch selector"
              className="hidden h-10 w-10 place-items-center rounded-full text-white/85 hover:bg-white/10 sm:grid cursor-pointer"
            >
              <ChevronDown className="h-6 w-6" />
            </button>
          </div>
        </section>

        {/* Batch Offerings matching /study */}
        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#7567ee]">
              Start learning
            </p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">Batch Offerings</h1>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => activeBatch && onSelectBatch(activeBatch)}
              disabled={!activeBatch}
              className="flex items-center gap-4 rounded-2xl border bg-background p-4 text-left transition hover:shadow-md disabled:opacity-50 cursor-pointer"
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                <BookOpen className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold">All Classes</h2>
                <p className="text-xs text-muted-foreground">
                  Subjects, chapters, lectures &amp; notes
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('batches')}
              className="flex items-center gap-4 rounded-2xl border bg-background p-4 text-left transition hover:shadow-md cursor-pointer"
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-green-500/10 text-green-600 dark:text-green-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-bold">Explore All Batches</h2>
                <p className="text-xs text-muted-foreground">
                  {batches.length} Free Batches Available
                </p>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </button>
          </div>
        </section>

        {/* Recent Study Activity */}
        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold sm:text-2xl">Continue Watching</h2>
              {recentHistory.length > 0 && (
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#7567ee]/10 px-1.5 text-xs font-bold text-[#7567ee]">
                  {recentHistory.length}
                </span>
              )}
            </div>
            {recentHistory.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-[#5a4bda] hover:underline dark:text-[#29ff94] cursor-pointer"
              >
                View All History
              </button>
            )}
          </div>

          {recentHistory.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-muted/20 p-9 text-center">
              <History className="mx-auto h-6 w-6 text-[#7567ee]" />
              <p className="mt-3 font-semibold">No recent lectures yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Open a batch and start watching any lecture to resume right from here.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {recentHistory.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border bg-background p-3 shadow-sm transition hover:shadow-md"
                >
                  <img
                    src={item.thumbnail || APP_LOGO}
                    alt={item.title}
                    className="h-14 w-20 shrink-0 rounded-xl object-cover bg-muted"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = APP_LOGO;
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] text-muted-foreground truncate">{item.batchName}</p>
                    <h3 className="truncate text-sm font-semibold">{item.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onResumeHistory(item)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#7567ee]/10 px-3 text-xs font-semibold text-[#5a4bda] hover:bg-[#7567ee] hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Resume</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* My Study Zone matching /study */}
        <section className="rounded-[24px] border border-border/70 bg-background/90 p-4 shadow-sm sm:p-6">
          <div className="mb-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#7567ee]">
              Quick access
            </p>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">My Study Zone</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate('mybatches')}
              className="flex items-start gap-3.5 rounded-2xl border bg-background p-4 text-left transition hover:shadow-md cursor-pointer"
            >
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda]">
                <Layers3 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm">My Batches</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  View all the batches you enrolled in ({enrolledBatches.length})
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('batches')}
              className="flex items-start gap-3.5 rounded-2xl border bg-background p-4 text-left transition hover:shadow-md cursor-pointer"
            >
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-green-500/10 text-green-600 dark:text-green-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm">Explore Batches</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Browse classes and discover more batches
                </p>
              </div>
            </button>

            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-3.5 rounded-2xl border bg-background p-4 text-left transition hover:shadow-md cursor-pointer"
            >
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm">Official Telegram</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Instant alerts for live classes &amp; PDFs
                </p>
              </div>
            </a>
          </div>
        </section>
      </div>

      {/* Batch Switcher Modal */}
      {isSwitcherOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setIsSwitcherOpen(false)}
        >
          <div
            className="nt-popover-enter w-full max-w-lg rounded-2xl border bg-background p-5 shadow-2xl max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3 mb-3">
              <h3 className="text-base font-bold">Select Active Batch</h3>
              <button
                type="button"
                onClick={() => setIsSwitcherOpen(false)}
                className="rounded-md p-1.5 hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {batches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSetActiveBatch(b);
                    setIsSwitcherOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition hover:bg-muted/60 cursor-pointer ${
                    activeBatch?.id === b.id ? 'border-[#5a4bda] bg-[#5a4bda]/5' : ''
                  }`}
                >
                  <img
                    src={b.course_thumbnail}
                    alt={b.course_name}
                    className="h-11 w-16 rounded-lg object-cover bg-muted shrink-0"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = APP_LOGO;
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{b.course_name}</p>
                    <p className="text-xs text-muted-foreground">{b.category || 'Batch'}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
