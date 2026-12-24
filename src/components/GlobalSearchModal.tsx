import React, { useState, useMemo } from 'react';
import { Search, X, ChevronRight, Layers } from 'lucide-react';
import { Batch } from '../types';
import { APP_LOGO } from './TelegramModal';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  batches: Batch[];
  onSelectBatch: (batch: Batch) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  batches,
  onSelectBatch,
}) => {
  const [query, setQuery] = useState('');

  const filteredBatches = useMemo(() => {
    if (!query.trim()) return batches.slice(0, 10);
    const q = query.toLowerCase();
    return batches.filter(
      (b) =>
        b.course_name.toLowerCase().includes(q) ||
        (b.category && b.category.toLowerCase().includes(q)) ||
        (b.description && b.description.toLowerCase().includes(q))
    );
  }, [query, batches]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input bar */}
        <div className="relative flex items-center border-b bg-muted/30 px-4 py-3.5">
          <Search className="mr-3 h-5 w-5 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Your Batch (CTET, KVS, BPSC, SuperTET...)"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            autoFocus
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mr-2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted cursor-pointer"
          >
            Esc
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 divide-y divide-border overflow-y-auto p-3">
          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>{query ? `Matching Batches (${filteredBatches.length})` : 'Available Batches'}</span>
            <span className="font-semibold text-[#5a4bda] dark:text-[#29ff94]">GB STUDY</span>
          </div>

          {filteredBatches.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Layers className="mx-auto mb-2 h-8 w-8 opacity-50" />
              <p>No batches found matching &ldquo;{query}&rdquo;</p>
              <p className="mt-1 text-xs">Try searching for CTET, KVS, BPSC, or SuperTET</p>
            </div>
          ) : (
            filteredBatches.map((batch) => (
              <button
                key={batch.id}
                type="button"
                onClick={() => {
                  onSelectBatch(batch);
                  onClose();
                }}
                className="group flex w-full items-center gap-3.5 rounded-lg p-2.5 text-left transition-colors hover:bg-muted/60 cursor-pointer"
              >
                <div className="h-11 w-16 shrink-0 overflow-hidden rounded-md border bg-muted">
                  <img
                    src={batch.course_thumbnail}
                    alt={batch.course_name}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = APP_LOGO;
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#7567ee]/10 px-2 py-0.5 text-[11px] font-medium text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                      {batch.category || 'Batch'}
                    </span>
                  </div>
                  <h4 className="mt-0.5 truncate text-sm font-semibold group-hover:text-[#5a4bda] dark:group-hover:text-[#29ff94]">
                    {batch.course_name}
                  </h4>
                </div>
                <div className="flex shrink-0 items-center text-xs font-medium text-[#5a4bda] dark:text-[#29ff94]">
                  <span>Study</span>
                  <ChevronRight className="ml-0.5 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span>Search batches &amp; study materials</span>
          <span className="font-medium text-green-600 dark:text-green-400">
            100% Free · No Login Required
          </span>
        </div>
      </div>
    </div>
  );
};
