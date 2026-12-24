import React, { useState, useRef, useEffect } from 'react';
import { Menu, ArrowLeft, Sun, Moon, Monitor, Search } from 'lucide-react';
import { AppView, SachinUserSession, ThemeMode } from '../types';

interface TopHeaderProps {
  currentView: AppView;
  isMobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onNavigateBack: () => void;
  onOpenSearch: () => void;
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  sachinUser: SachinUserSession | null;
  onOpenLogin: () => void;
  onOpenDonate: () => void;
  onLogout: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentView,
  onToggleMobileMenu,
  onNavigateBack,
  onOpenSearch,
  theme,
  onThemeChange,
}) => {
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  const showBackButton = currentView !== 'batches' && currentView !== 'study';

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/80 p-2 backdrop-blur divshadow sm:p-4">
      <div className="flex items-center gap-2 rounded-lg bg-background/50 py-1 sm:px-2">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-foreground hover:bg-accent hover:text-accent-foreground transition-colors xl:hidden"
          aria-label="Toggle menu"
        >
          <Menu className="h-6 w-6" />
        </button>

        {showBackButton && (
          <button
            type="button"
            onClick={onNavigateBack}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Global Search quick trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex items-center gap-2 rounded-md border bg-background/60 px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          aria-label="Quick search"
        >
          <Search className="h-4 w-4" />
          <span className="hidden sm:inline">Search</span>
          <kbd className="hidden md:inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            Ctrl+K
          </kbd>
        </button>

        {/* Reference Theme Switcher Dropdown */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsThemeMenuOpen((prev) => !prev)}
            className="rounded-md p-2 text-foreground hover:bg-muted transition-colors"
            aria-label="Theme"
          >
            {theme === 'LIGHT' ? (
              <Sun className="h-5 w-5" />
            ) : theme === 'DARK' ? (
              <Moon className="h-5 w-5" />
            ) : (
              <Monitor className="h-5 w-5" />
            )}
          </button>

          {isThemeMenuOpen && (
            <div
              role="menu"
              className="nt-popover-enter absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
            >
              <button
                type="button"
                onClick={() => {
                  onThemeChange('LIGHT');
                  setIsThemeMenuOpen(false);
                }}
                className={`relative flex w-full cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                  theme === 'LIGHT' ? 'bg-accent font-medium text-accent-foreground' : ''
                }`}
              >
                <Sun className="mr-2 h-4 w-4" />
                <span>Light</span>
              </button>

              <div className="-mx-1 my-1 h-px bg-muted" />

              <button
                type="button"
                onClick={() => {
                  onThemeChange('DARK');
                  setIsThemeMenuOpen(false);
                }}
                className={`relative flex w-full cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                  theme === 'DARK' ? 'bg-accent font-medium text-accent-foreground' : ''
                }`}
              >
                <Moon className="mr-2 h-4 w-4" />
                <span>Dark</span>
              </button>

              <div className="-mx-1 my-1 h-px bg-muted" />

              <button
                type="button"
                onClick={() => {
                  onThemeChange('SYSTEM');
                  setIsThemeMenuOpen(false);
                }}
                className={`relative flex w-full cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                  theme === 'SYSTEM' ? 'bg-accent font-medium text-accent-foreground' : ''
                }`}
              >
                <Monitor className="mr-2 h-4 w-4" />
                <span>System</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
