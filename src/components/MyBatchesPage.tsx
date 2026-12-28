import { Layers } from 'lucide-react';
import type { Batch } from '../types/portal';
import { BatchCard } from './BatchCard';

interface MyBatchesPageProps {
  batches: Batch[];
  enrolledIds: Set<string>;
  onExploreBatches: () => void;
  onOpenCourse: (batch: Batch) => void;
  onUnenroll: (batch: Batch) => void;
}

export function MyBatchesPage({
  batches,
  enrolledIds,
  onExploreBatches,
  onOpenCourse,
  onUnenroll,
}: MyBatchesPageProps) {
  const enrolledBatches = batches.filter((b) => enrolledIds.has(b.course_id));

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">My Batches</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your enrolled batches saved on this device.
          </p>
        </div>
        <span className="rounded-md border bg-background px-3 py-1 text-xs font-semibold divshadow">
          {enrolledBatches.length} Enrolled
        </span>
      </div>

      {enrolledBatches.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {enrolledBatches.map((batch, idx) => (
            <BatchCard
              key={`${batch.course_id}-${idx}`}
              batch={batch}
              enrolled
              onOpen={() => onOpenCourse(batch)}
              onUnenroll={() => onUnenroll(batch)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border bg-background p-10 text-center divshadow">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
            <Layers className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold">No Enrolled Batches Yet</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Enroll in a batch to quickly access its lectures and study notes here.
          </p>
          <button
            type="button"
            onClick={onExploreBatches}
            className="mt-5 rounded-lg bg-green-400 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
          >
            Explore Batches
          </button>
        </div>
      )}
    </div>
  );
}
