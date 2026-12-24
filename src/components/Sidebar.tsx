import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Sparkles,
  Layers3,
  History,
  Send,
  Settings,
  GraduationCap,
  Search,
  X,
} from 'lucide-react';
import { AppView, SachinUserSession } from '../types';
import { APP_LOGO, TELEGRAM_URL } from './TelegramModal';

interface SidebarProps {
  currentView: AppView;
  isMobileMenuOpen: boolean;
  onCloseMobileMenu: () => void;
  onNavigate: (view: AppView) => void;
  onOpenSearch: () => void;
  enrolledCount: number;
  sachinUser?: SachinUserSession | null;
  onOpenLogin?: () => void;
  onOpenDonate?: () => void;
  onLogout?: () => void;
  onSecretAdminTrigger?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  isMobileMenuOpen,
  onCloseMobileMenu,
  onNavigate,
  onOpenSearch,
  enrolledCount,
  onSecretAdminTrigger,
}) => {
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const handleLogoClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapRef.current > 4000) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;

    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }

    if (tapCountRef.current >= 10) {
      tapCountRef.current = 0;
      onCloseMobileMenu();
      onSecretAdminTrigger?.();
      return;
    }

    // Never close the mobile sidebar on logo taps 1-9 so 10 rapid taps always work.
    // Only navigate on an isolated single tap after a short pause.
    if (tapCountRef.current === 1) {
      navTimerRef.current = window.setTimeout(() => {
        navTimerRef.current = null;
        if (tapCountRef.current === 1) {
          onNavigate('batches');
        }
      }, 900);
    }
  };

  const isBatchesActive = currentView === 'batches' || currentView === 'course' || currentView === 'player';

  const navItems: {
    id: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    badge?: number;
    onClick: () => void;
  }[] = [
    {
      id: 'study',
      label: 'Study',
      icon: <BookOpen className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: currentView === 'study',
      onClick: () => {
        onNavigate('study');
        onCloseMobileMenu();
      },
    },
    {
      id: 'batches',
      label: 'Batches',
      icon: <Sparkles className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: isBatchesActive,
      onClick: () => {
        onNavigate('batches');
        onCloseMobileMenu();
      },
    },
    {
      id: 'mybatches',
      label: 'My Batches',
      icon: <Layers3 className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: currentView === 'mybatches',
      badge: enrolledCount > 0 ? enrolledCount : undefined,
      onClick: () => {
        onNavigate('mybatches');
        onCloseMobileMenu();
      },
    },
    {
      id: 'history',
      label: 'History',
      icon: <History className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: currentView === 'history',
      onClick: () => {
        onNavigate('history');
        onCloseMobileMenu();
      },
    },
    {
      id: 'search',
      label: 'Quick Search',
      icon: <Search className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: false,
      onClick: () => {
        onOpenSearch();
        onCloseMobileMenu();
      },
    },
    {
      id: 'contact',
      label: 'Settings & Info',
      icon: <Settings className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />,
      active: currentView === 'contact',
      onClick: () => {
        onNavigate('contact');
        onCloseMobileMenu();
      },
    },
  ];

  return (
    <>
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 xl:hidden animate-in fade-in duration-150"
          onClick={onCloseMobileMenu}
        />
      )}

      <aside
        className={`z-50 w-64 bg-background border-r shadow-md transform transition-transform duration-200 ease-in-out fixed top-0 left-0 h-full xl:fixed xl:top-0 xl:left-0 xl:translate-x-0 xl:h-screen xl:z-40 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Logo Row matching reference */}
        <div className="p-4 border-b sticky top-0 bg-background z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex items-center gap-3 text-left min-w-0 select-none cursor-pointer touch-manipulation active:scale-95 transition-transform"
          >
            <div className="w-10 h-10 rounded-full dark:bg-foreground overflow-hidden shrink-0 border border-border">
              <img
                src={APP_LOGO}
                alt="GB STUDY logo"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="font-semibold text-foreground truncate">GB STUDY</span>
            <GraduationCap className="w-5 h-5 text-[#5a4bda] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onCloseMobileMenu}
            className="xl:hidden p-1.5 rounded-md hover:bg-muted text-muted-foreground"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links matching reference */}
        <nav className="p-2 space-y-1.5 overflow-y-auto h-[calc(100vh-5rem)]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 text-left ${
                item.active
                  ? 'bg-foreground/90 text-background font-medium'
                  : 'text-foreground hover:bg-foreground/15'
              }`}
            >
              <span className={item.active ? '[&>svg]:!text-background' : ''}>{item.icon}</span>
              <span className="flex-1 truncate">{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                    item.active
                      ? 'bg-background/20 text-background'
                      : 'bg-[#5a4bda]/15 text-[#5a4bda] dark:bg-[#3dc280]/15 dark:text-[#29ff94]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}

          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onCloseMobileMenu}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 text-left text-foreground hover:bg-foreground/15"
          >
            <Send className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />
            <span className="flex-1 truncate">Join Telegram</span>
          </a>

          <div className="pt-4 mt-4 border-t border-border px-2">
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
            >
              <span className="font-medium text-foreground truncate">@GBFreestudy</span>
              <span className="text-[#5a4bda] dark:text-[#29ff94] font-semibold shrink-0">Live Alerts</span>
            </a>
          </div>
        </nav>
      </aside>
    </>
  );
};
