import React from 'react';
import {
  Send,
  Sun,
  Moon,
  Monitor,
  Sliders,
  Link2,
  Shield,
  GraduationCap,
} from 'lucide-react';
import { AppView, SachinUserSession, ThemeMode } from '../types';
import { TELEGRAM_URL } from './TelegramModal';

interface ContactSettingsViewProps {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  defaultSpeed: number;
  onSpeedChange: (speed: number) => void;
  onNavigate: (view: AppView) => void;
  onClearHistory: () => void;
  sachinUser: SachinUserSession | null;
  onOpenLogin: () => void;
  onOpenDonate: () => void;
  onLogout: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export const ContactSettingsView: React.FC<ContactSettingsViewProps> = ({
  theme,
  onThemeChange,
  defaultSpeed,
  onSpeedChange,
  onNavigate,
  onClearHistory,
}) => {
  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl">
      {/* Header Banner Card */}
      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#5a4bda]" />
            <h1 className="text-lg font-semibold">GB STUDY Settings &amp; Community</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Customize appearance, video player defaults, and connect with official channels.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-2 py-1 rounded-md border bg-background/60">100% Free</span>
          <span className="px-2 py-1 rounded-md border bg-background/60">App Sync</span>
          <span className="px-2 py-1 rounded-md border bg-background/60">Responsive</span>
        </div>
      </div>

      {/* Appearance & Player Settings */}
      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border p-4 bg-background/50 space-y-3">
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-[#5a4bda]" />
              <h3 className="font-medium">Appearance Theme</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Switch between Light, Dark, or follow your device system theme.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'LIGHT', label: 'Light', icon: <Sun className="h-4 w-4" /> },
                  { id: 'DARK', label: 'Dark', icon: <Moon className="h-4 w-4" /> },
                  { id: 'SYSTEM', label: 'System', icon: <Monitor className="h-4 w-4" /> },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onThemeChange(opt.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    theme === opt.id
                      ? 'border-[#5a4bda] bg-[#5a4bda] text-white'
                      : 'bg-background hover:bg-muted'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border p-4 bg-background/50 space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#5a4bda]" />
              <h3 className="font-medium">Default Playback Speed</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Select the default speed applied across all video lectures.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSpeedChange(spd)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    defaultSpeed === spd
                      ? 'border-[#5a4bda] bg-[#5a4bda] text-white'
                      : 'bg-background hover:bg-muted'
                  }`}
                >
                  {spd === 1 ? 'Normal' : `${spd}x`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Telegram & Community Card matching /contact */}
      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <Send className="w-4 h-4 text-[#5a4bda]" />
              <h3 className="font-medium">Official Telegram Channel</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Get the latest lecture alerts, PDF notes, and exam announcements on @GBFreestudy.
            </p>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 w-full md:w-auto items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Join Channel
            </a>
          </div>

          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-4 h-4 text-[#5a4bda]" />
              <h3 className="font-medium">Storage &amp; Data</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Your enrolled batches, watch history, and timed notes are stored locally on your device.
            </p>
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex h-10 w-full md:w-auto items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
            >
              Clear Watch History
            </button>
          </div>
        </div>
      </div>

      {/* Resources & Links matching /contact */}
      <div className="bg-background border rounded-lg p-4 sm:p-6 divshadow">
        <div className="flex items-center gap-2 mb-3">
          <Link2 className="w-4 h-4 text-[#5a4bda]" />
          <h3 className="text-md font-medium">Resources &amp; Links</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('study')}
            className="h-9 rounded-md px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
          >
            Study Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('batches')}
            className="h-9 rounded-md px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
          >
            Batches
          </button>
          <button
            type="button"
            onClick={() => onNavigate('mybatches')}
            className="h-9 rounded-md px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
          >
            My Batches
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="h-9 rounded-md px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
          >
            History
          </button>
        </div>
      </div>
    </div>
  );
};
