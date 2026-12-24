import React from 'react';
import {
  UserCheck,
  CalendarCheck2,
  GraduationCap,
  BookmarkPlus,
  PinOff,
} from 'lucide-react';
import { Batch } from '../types';
import { APP_LOGO } from './TelegramModal';

interface BatchCardProps {
  batch: Batch;
  enrolled: boolean;
  onSelect: (batch: Batch) => void;
  onEnroll: (batch: Batch) => void;
  onUnenroll: (batch: Batch) => void;
  onDonate?: (batch: Batch) => void;
}

export const BatchCard: React.FC<BatchCardProps> = ({
  batch,
  enrolled,
  onSelect,
  onEnroll,
  onUnenroll,
}) => {
  const targetAudience =
    batch.targetAudience ||
    (batch.category === 'CTET'
      ? 'For CTET Aspirants'
      : batch.category === 'KVS/NVS'
      ? 'For KVS/NVS Aspirants'
      : batch.category === 'BPSC TRE'
      ? 'For BPSC TRE Aspirants'
      : batch.category === 'UP SuperTET'
      ? 'For UP SuperTET Aspirants'
      : 'Free learning batch');

  const startDate = batch.startDate || '15 Apr 2026';
  const endDate = batch.endDate || '01 Jul 2027';
  const originalPrice = batch.originalPrice || '';
  const badgeText = batch.language || batch.category || 'GB STUDY';

  return (
    <article className="flex flex-wrap overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-lg dark:border-gray-700 dark:bg-gray-900">
      {/* Header row: Title + Status badge */}
      <div className="relative flex w-full items-center justify-between gap-4 p-4 pb-0">
        <h3
          onClick={() => onSelect(batch)}
          className="line-clamp-2 text-lg font-bold text-foreground cursor-pointer hover:text-[#5a4bda] dark:hover:text-[#29ff94] transition-colors"
          title={batch.course_name}
        >
          {batch.course_name}
        </h3>
        <span className="!m-0 shrink-0 rounded bg-yellow-400 px-2 py-1 text-xs font-medium text-black">
          Batch
        </span>
      </div>

      {/* Body row */}
      <div className="flex w-full flex-wrap justify-between p-4">
        {/* Thumbnail */}
        <div
          onClick={() => onSelect(batch)}
          className="relative w-full overflow-hidden rounded-lg bg-muted/30 cursor-pointer group"
        >
          <img
            src={batch.course_thumbnail}
            alt={batch.course_name}
            className="aspect-video w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = APP_LOGO;
            }}
          />
          <div className="absolute bottom-2 left-2 z-10">
            <span className="rounded-md bg-pink-500/70 px-2 py-1 text-xs font-medium text-white ring-1 ring-pink-700/10 ring-inset dark:bg-green-500/80">
              {badgeText}
            </span>
          </div>
        </div>

        {/* Details & Buttons */}
        <div className="w-full space-y-3 pt-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <UserCheck className="h-4 w-4 shrink-0" />
            <span className="text-xs font-semibold text-foreground truncate">
              {targetAudience}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
            <CalendarCheck2 className="h-4 w-4 shrink-0" />
            <span>Starts on</span>
            <span className="font-semibold text-foreground">{startDate}</span>
            <span>| Valid till</span>
            <span className="font-semibold text-foreground">{endDate}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold text-green-600 sm:text-lg dark:text-green-400">
                ₹ FREE
              </span>
              {originalPrice && (
                <span className="text-xs text-muted-foreground line-through">
                  {originalPrice}
                </span>
              )}
            </div>
            <span className="rounded bg-green-50 px-2 py-1 text-xs text-green-600 dark:bg-green-500 dark:text-white">
              100% Free For Students
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelect(batch)}
              className="inline-flex min-w-[110px] flex-1 h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
            >
              <GraduationCap className="h-4 w-4" />
              <span>Study</span>
            </button>

            {enrolled ? (
              <button
                type="button"
                onClick={() => onUnenroll(batch)}
                className="inline-flex min-w-[120px] flex-1 h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-red-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-red-700 sm:text-sm cursor-pointer"
              >
                <PinOff className="h-4 w-4" />
                <span>Unenroll</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEnroll(batch)}
                className="inline-flex min-w-[120px] flex-1 h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-green-400 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-green-600 sm:text-sm cursor-pointer"
              >
                <span>Enroll Now</span>
                <BookmarkPlus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
