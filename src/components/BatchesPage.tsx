import { useState } from 'react';
import { Search } from 'lucide-react';
import type { Batch } from '../types/portal';
import { BRAND_NAME, TELEGRAM_URL } from '../utils/portal';
import { BatchCard } from './BatchCard';

interface BatchesPageProps {
  batches: Batch[];
  loading: boolean;
  error: string | null;
  enrolledIds: Set<string>;
  onRetry: () => void;
  onOpenCourse: (batch: Batch) => void;
  onEnroll: (batch: Batch) => void;
  onUnenroll: (batch: Batch) => void;
}

export function BatchesPage({
  batches,
  loading,
  error,
  enrolledIds,
  onRetry,
  onOpenCourse,
  onEnroll,
  onUnenroll,
}: BatchesPageProps) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const filtered = query
    ? batches.filter(
        (b) =>
          b.title.toLowerCase().includes(query) ||
          b.course_id.toLowerCase().includes(query)
      )
    : batches;

  return (
    <div className="container mx-auto px-4 py-6">
      <form
        onSubmit={(e) => e.preventDefault()}
        className="divshadow mb-6 flex flex-wrap items-center gap-3 sm:gap-5"
      >
        <div className="relative w-full">
          <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
            <Search strokeWidth={3} className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="divshadow block w-full rounded-md border bg-foreground/10 p-4 ps-10 text-sm outline-none focus:outline-none"
            placeholder="Search Your Batch"
          />
          <button
            type="submit"
            className="absolute bottom-2.5 end-2.5 rounded-lg bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-500 dark:bg-green-500 dark:hover:bg-green-600 transition-colors cursor-pointer"
          >
            Search
          </button>
        </div>
      </form>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <BatchCard key={idx} isPlaceholder />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border bg-background p-8 text-center divshadow">
          <p className="text-base font-semibold">Unable to Load Batches</p>
          <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((batch, idx) => {
            const isOld = /\bold\b/i.test(batch.title);
            const isNew = !isOld && Number(batch.course_id) >= 350;
            return (
              <BatchCard
                key={`${batch.course_id}-${idx}`}
                batch={batch}
                isNew={isNew}
                enrolled={enrolledIds.has(batch.course_id)}
                onOpen={() => onOpenCourse(batch)}
                onEnroll={() => onEnroll(batch)}
                onUnenroll={() => onUnenroll(batch)}
              />
            );
          })}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No batches found.
        </p>
      )}

      <div
        id="gb-powered-by"
        className="w-full text-center py-6 mt-4 mb-8 flex justify-center items-center text-sm text-slate-400 font-medium tracking-wide"
      >
        Powered by&nbsp;
        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline underline-offset-4 transition-colors text-red-500 hover:text-red-400"
        >
          {BRAND_NAME}
        </a>
      </div>
    </div>
  );
}
