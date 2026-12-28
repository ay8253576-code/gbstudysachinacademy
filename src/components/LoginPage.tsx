import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Moon, Sun } from 'lucide-react';
import type { ThemeMode, UserSession } from '../types/portal';
import {
  AUTH_ENDPOINT,
  BRAND_ICON_URL,
  BRAND_NAME,
  getStoredTheme,
  setStoredTheme,
} from '../utils/portal';

interface LoginPageProps {
  onLoginSuccess: (session: UserSession) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false
  );

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resendSec, setResendSec] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === 'DARK' ||
        (theme === 'SYSTEM' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
      setIsDark(dark);
    };
    apply();
    setStoredTheme(theme);
    if (theme === 'SYSTEM') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  useEffect(() => {
    if (resendSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSec]);

  const toggleTheme = () => {
    setTheme(isDark ? 'LIGHT' : 'DARK');
  };

  async function sendOtp(targetPhone: string, isResend = false) {
    const cleanPhone = targetPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await fetch(
        `${AUTH_ENDPOINT}?action=sendotp&phone=${encodeURIComponent(cleanPhone)}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      const failed =
        !res.ok ||
        data.status === 'error' ||
        data.success === false ||
        Boolean(data.error);
      if (failed) {
        setErrorMsg(data.message || data.error || 'Failed to send OTP.');
        return;
      }
      setPhone(cleanPhone);
      setStep('otp');
      setSuccessMsg(
        data.message ||
          (isResend ? 'OTP resent successfully.' : 'OTP sent to your mobile number.')
      );
      setResendSec(30);
    } catch {
      setErrorMsg('Unable to reach auth server right now.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanOtp = otp.trim();
    if (!phone || cleanOtp.length < 4) {
      setErrorMsg('Please enter a valid OTP.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await fetch(
        `${AUTH_ENDPOINT}?action=verifyotp&phone=${encodeURIComponent(phone)}&otp=${encodeURIComponent(cleanOtp)}`,
        { cache: 'no-store' }
      );
      const data = await res.json().catch(() => ({}));
      const failed =
        !res.ok ||
        data.status === 'error' ||
        data.success === false ||
        Boolean(data.error);
      if (failed) {
        setErrorMsg(data.message || data.error || 'Invalid or expired OTP.');
        return;
      }
      onLoginSuccess({
        phone,
        user: String(data.name || data.user || phone),
        token: String(data.token || (data.data && data.data.token) || ''),
        loggedInAt: Date.now(),
      });
    } catch {
      setErrorMsg('Unable to verify OTP right now.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-background text-foreground transition-colors duration-200">
      {/* Top Bar matching screenshot */}
      <header className="w-full h-16 px-4 sm:px-6 flex items-center justify-between bg-white dark:bg-background border-b border-slate-200/80 dark:border-border">
        <div className="flex items-center gap-3">
          <img
            src={BRAND_ICON_URL}
            alt={BRAND_NAME}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover bg-slate-900"
          />
          <span className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            {BRAND_NAME}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-border bg-white dark:bg-card flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-muted transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Centered Login Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="theme-menu-pop w-full max-w-[440px] rounded-2xl bg-white dark:bg-card border border-slate-100 dark:border-border shadow-[0_14px_45px_rgba(15,23,42,0.06)] dark:shadow-[0_14px_45px_rgba(0,0,0,0.45)] px-7 py-9 sm:px-9 sm:py-10">
          {/* App Icon */}
          <div className="flex justify-center mb-5">
            <img
              src={BRAND_ICON_URL}
              alt={`${BRAND_NAME} Icon`}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover shadow-md bg-slate-950"
            />
          </div>

          {/* Title & Subtitle */}
          <h1 className="text-center text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900 dark:text-white">
            {step === 'phone' ? `Welcome to ${BRAND_NAME}` : 'Verify OTP'}
          </h1>
          <p className="mt-2.5 text-center text-sm leading-relaxed text-slate-500 dark:text-muted-foreground max-w-xs mx-auto">
            {step === 'phone'
              ? 'Sign in with your mobile number to unlock Batches, Live & Recorded Lectures, Notes PDFs & Tests.'
              : `Enter the verification code sent to +91 ${phone}.`}
          </p>

          {/* Status Messages */}
          {errorMsg && (
            <div className="mt-5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400 text-center">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="mt-5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 text-center">
              {successMsg}
            </div>
          )}

          {/* Step 1: Mobile Number Form */}
          {step === 'phone' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendOtp(phone, false);
              }}
              className="mt-7 space-y-5"
            >
              <div>
                <label
                  htmlFor="login-phone-input"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2"
                >
                  Mobile Number
                </label>
                <div className="flex items-stretch h-12 rounded-xl overflow-hidden border border-[#8E82EE] dark:border-[#7567ee] bg-white dark:bg-background focus-within:ring-2 focus-within:ring-[#7567ee]/25 transition-all">
                  <span className="px-4 flex items-center justify-center text-sm font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-border bg-white dark:bg-background shrink-0">
                    +91
                  </span>
                  <input
                    id="login-phone-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    autoFocus
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="Enter 10-digit mobile number"
                    className="flex-1 min-w-0 px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-transparent outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || phone.length !== 10}
                className={`w-full h-12 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  phone.length === 10 && !busy
                    ? 'bg-[#6F61E8] hover:bg-[#5a4bda] shadow-md shadow-[#5a4bda]/20 active:scale-[0.99]'
                    : 'bg-[#9488E8] opacity-90 cursor-not-allowed'
                }`}
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            /* Step 2: OTP Verification Form */
            <form onSubmit={verifyOtp} className="mt-7 space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-muted-foreground">
                <span>
                  Mobile: <strong className="text-slate-900 dark:text-white">+91 {phone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setOtp('');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#5a4bda] dark:text-[#29ff94] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change
                </button>
              </div>

              <div>
                <label
                  htmlFor="login-otp-input"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2"
                >
                  OTP Code
                </label>
                <input
                  id="login-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter OTP"
                  className="w-full h-12 rounded-xl border border-[#8E82EE] dark:border-[#7567ee] bg-white dark:bg-background px-4 text-center text-base font-bold tracking-[0.3em] text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:tracking-normal outline-none focus:ring-2 focus:ring-[#7567ee]/25 transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={busy || otp.trim().length < 4}
                className={`w-full h-12 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  otp.trim().length >= 4 && !busy
                    ? 'bg-[#6F61E8] hover:bg-[#5a4bda] shadow-md shadow-[#5a4bda]/20 active:scale-[0.99]'
                    : 'bg-[#9488E8] opacity-90 cursor-not-allowed'
                }`}
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <div className="text-center text-xs text-slate-500 dark:text-muted-foreground">
                {resendSec > 0 ? (
                  <span>Resend OTP in {resendSec}s</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendOtp(phone, true)}
                    className="font-semibold text-[#5a4bda] dark:text-[#29ff94] hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Card Footer matching screenshot */}
          <div className="mt-7 pt-5 border-t border-slate-100 dark:border-border text-center space-y-2.5">
            <p className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
              All Batches <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span> Live Classes{' '}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span> PDF Notes
            </p>
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-slate-400 dark:text-slate-500">
              Powered by{' '}
              <span className="font-extrabold text-slate-900 dark:text-white tracking-wide">
                {BRAND_NAME}
              </span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
