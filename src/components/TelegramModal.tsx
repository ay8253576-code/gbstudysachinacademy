import React from 'react';
import { Send, X, CheckCircle2 } from 'lucide-react';

interface TelegramModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TELEGRAM_URL = 'https://t.me/GBFreestudy';
export const APP_LOGO = '/assets/aistudio/IMG_20261214_094755_954_98719f2c.jpg';

export const TelegramModal: React.FC<TelegramModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter relative w-full max-w-md overflow-hidden rounded-2xl border bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner matching reference course purple SVG header */}
        <div className="relative bg-[#7363FC] bg-[url('/assets/img/descriptionHeader.svg')] bg-cover bg-center px-6 pb-6 pt-8 text-center text-white">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Telegram popup"
            className="absolute right-4 top-4 rounded-full bg-black/20 p-1.5 text-white transition-colors hover:bg-black/35 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="mb-3 inline-block rounded-2xl bg-white p-1 shadow-lg ring-4 ring-white/25">
            <img
              src={APP_LOGO}
              alt="GB STUDY"
              className="h-16 w-16 rounded-xl object-cover"
              referrerPolicy="no-referrer"
            />
          </div>

          <h2 className="mb-1 text-xl font-bold tracking-tight text-white">
            Join GB STUDY Telegram Channel
          </h2>
          <p className="text-xs font-medium text-white/80">
            Official Community for Teaching &amp; Competitive Exams
          </p>
        </div>

        {/* Content body */}
        <div className="space-y-4 p-6">
          <div className="space-y-2.5 rounded-xl border bg-muted/40 p-4">
            <div className="flex items-center gap-2.5 text-xs font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
              <span>Instant alerts for new lectures &amp; live classes</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
              <span>Free Chapter-wise PDF Notes &amp; Test Handouts</span>
            </div>
            <div className="flex items-center gap-2.5 text-xs font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
              <span>CTET, KVS, BPSC TRE, UP SuperTET updates</span>
            </div>
          </div>

          <div className="text-center text-xs text-muted-foreground">
            Click below to join{' '}
            <span className="font-semibold text-[#5a4bda] dark:text-[#29ff94]">@GBFreestudy</span> on
            Telegram directly.
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-green-400 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-green-600"
            >
              <Send className="h-4 w-4" />
              <span>Join Telegram</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-input bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
