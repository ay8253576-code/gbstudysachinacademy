import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ChevronLeft,
  GraduationCap,
  History,
  Layers,
  Menu,
  Monitor,
  Moon,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { ThemeMode, ToastItem, UserSession } from '../types/portal';
import {
  BRAND_ICON_URL,
  BRAND_NAME,
  TELEGRAM_URL,
  getStoredTheme,
  setStoredTheme,
} from '../utils/portal';

interface LayoutShellProps {
  currentPath: string;
  showBack?: boolean;
  session: UserSession | null;
  onNavigate: (path: string) => void;
  onBack?: () => void;
  onOpenAuth: () => void;
  children: ReactNode;
}

export function LayoutShell({
  currentPath,
  showBack = true,
  session,
  onNavigate,
  onBack,
  onOpenAuth,
  children,
}: LayoutShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      if (theme === 'DARK') root.classList.add('dark');
      else if (theme === 'LIGHT') root.classList.remove('dark');
      else {
        root.classList.toggle(
          'dark',
          window.matchMedia('(prefers-color-scheme: dark)').matches
        );
      }
    };
    applyTheme();
    setStoredTheme(theme);

    if (theme === 'SYSTEM') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyTheme();
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [theme]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(e.target as Node)
      ) {
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const onToast = (e: Event) => {
      const detail = (e as CustomEvent<ToastItem>).detail;
      if (!detail) return;
      setToasts((prev) => [...prev.slice(-2), detail]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== detail.id));
      }, 3000);
    };
    const onOnline = () => {
      window.dispatchEvent(
        new CustomEvent<ToastItem>('gb-toast', {
          detail: { id: Date.now(), text: 'You are back online', tone: 'success' },
        })
      );
    };
    const onOffline = () => {
      window.dispatchEvent(
        new CustomEvent<ToastItem>('gb-toast', {
          detail: { id: Date.now(), text: 'You are offline', tone: 'error' },
        })
      );
    };
    window.addEventListener('gb-toast', onToast);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('gb-toast', onToast);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const navItems: Array<{
    key: string;
    label: string;
    href: string;
    external?: boolean;
    isActive: boolean;
    icon: ReactNode;
  }> = [
    {
      key: 'batches',
      label: 'Batches',
      href: '/',
      isActive:
        currentPath === '/' ||
        currentPath.startsWith('/batch/') ||
        currentPath.startsWith('/content.html'),
      icon: <Sparkles className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: 'mybatches',
      label: 'My Batches',
      href: '/mybatches',
      isActive: currentPath === '/mybatches',
      icon: <Layers className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: 'history',
      label: 'History',
      href: '/history',
      isActive: currentPath === '/history',
      icon: <History className="w-5 h-5 flex-shrink-0" />,
    },
    {
      key: 'telegram',
      label: 'Join Telegram',
      href: TELEGRAM_URL,
      external: true,
      isActive: false,
      icon: (
        <svg
          viewBox="0 0 20 20"
          fill="none"
          className="w-5 h-5 flex-shrink-0"
          aria-hidden="true"
        >
          <path
            d="M16.9 3.25 14.55 16c-.18.9-.68 1.12-1.38.7l-3.58-2.64-1.73 1.66c-.19.19-.35.35-.72.35l.26-3.65 6.64-6c.29-.26-.06-.4-.45-.14l-8.2 5.16-3.53-1.1c-.77-.24-.78-.77.16-1.14L15.82 3.9c.64-.24 1.2.15 1.08-.65Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
    {
      key: 'contact',
      label: 'Contact Us',
      href: '/contact',
      isActive: currentPath === '/contact',
      icon: (
        <svg
          viewBox="0 0 20 20"
          fill="none"
          className="w-5 h-5 flex-shrink-0"
          aria-hidden="true"
        >
          <path
            d="M10 10.25a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Z"
            stroke="currentColor"
            strokeWidth="1.35"
          />
          <path
            d="M4.3 16.2c.55-2.6 2.55-4.15 5.7-4.15s5.15 1.55 5.7 4.15"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <path
            d="M3.15 3.6h2.1M14.75 3.6h2.1"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
  ];

  const handleLinkClick = (
    item: (typeof navItems)[number],
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (item.external) {
      setMobileMenuOpen(false);
      return;
    }
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(item.href);
  };

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background text-foreground">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 transition-opacity xl:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Fixed Left Sidebar */}
      <aside
        className={`z-50 w-64 bg-background border-r shadow-md transform transition-transform duration-200 ease-in-out fixed top-0 left-0 h-full xl:fixed xl:top-0 xl:left-0 xl:translate-x-0 xl:h-screen xl:z-40 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b sticky top-0 bg-background z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('/');
            }}
            className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-border bg-card">
              <img
                src={BRAND_ICON_URL}
                alt={`${BRAND_NAME} logo`}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="font-semibold truncate">{BRAND_NAME}</span>
            <GraduationCap className="w-5 h-5 text-[#5a4bda] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
            className="xl:hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-2 space-y-2 overflow-y-auto h-[calc(100vh-5rem)]">
          {navItems.map((item) => (
            <a
              key={item.key}
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              onClick={(e) => handleLinkClick(item, e)}
              className="block"
            >
              <div
                className={`flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 ${
                  item.isActive
                    ? 'bg-foreground/90 text-background font-medium'
                    : 'text-foreground hover:bg-foreground/10'
                }`}
              >
                <span className={item.isActive ? 'text-background' : 'text-[#5a4bda]'}>
                  {item.icon}
                </span>
                <span className="whitespace-nowrap">{item.label}</span>
              </div>
            </a>
          ))}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 w-full max-w-full flex-1 flex-col xl:ml-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/50 p-2 backdrop-blur divshadow sm:p-4">
          <div className="flex items-center gap-2 rounded-lg bg-background/50 py-1 sm:px-2 md:ml-0">
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground h-10 w-10 xl:hidden cursor-pointer"
            >
              <Menu className="h-6 w-6" />
            </button>

            {showBack && (
              <button
                type="button"
                onClick={() => (onBack ? onBack() : window.history.back())}
                className="flex items-center gap-2 text-sm font-medium hover:text-foreground/80 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="h-5 w-5" />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Account / OTP Login Button */}
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs sm:text-sm font-medium hover:bg-muted transition-colors cursor-pointer whitespace-nowrap"
            >
              <User className="h-4 w-4 text-[#5a4bda] dark:text-[#29ff94]" />
              <span>
                {session ? `+91 ••••${session.phone.slice(-4)}` : 'Login'}
              </span>
            </button>

            {/* Theme Dropdown Menu (Light / Dark / System) */}
            <div ref={themeMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((v) => !v)}
                aria-label="Theme"
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                className="rounded-md p-2 hover:bg-muted transition-colors cursor-pointer"
              >
                {theme === 'LIGHT' ? (
                  <Sun className="h-5 w-5" />
                ) : (
                  <Moon className="h-5 w-5" />
                )}
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  className="theme-menu-pop absolute right-0 mt-2 w-56 z-50 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTheme('LIGHT');
                      setThemeMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                      theme === 'LIGHT' ? 'bg-accent/60 font-medium' : ''
                    }`}
                  >
                    <Sun className="mr-2 h-4 w-4" /> Light
                  </button>
                  <div className="-mx-1 my-1 h-px bg-muted" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTheme('DARK');
                      setThemeMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                      theme === 'DARK' ? 'bg-accent/60 font-medium' : ''
                    }`}
                  >
                    <Moon className="mr-2 h-4 w-4" /> Dark
                  </button>
                  <div className="-mx-1 my-1 h-px bg-muted" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTheme('SYSTEM');
                      setThemeMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                      theme === 'SYSTEM' ? 'bg-accent/60 font-medium' : ''
                    }`}
                  >
                    <Monitor className="mr-2 h-4 w-4" /> System
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 w-full max-w-full flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Floating Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-xs w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`theme-menu-pop pointer-events-auto rounded-lg border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur ${
                t.tone === 'error'
                  ? 'bg-destructive text-destructive-foreground border-destructive/40'
                  : t.tone === 'success'
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-popover text-popover-foreground border-border'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
