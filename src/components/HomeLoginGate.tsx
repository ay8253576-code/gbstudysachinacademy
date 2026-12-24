import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Moon,
  Sun,
} from 'lucide-react';
import { SachinUserSession, ThemeMode } from '../types';
import {
  fetchMyAppCourses,
  loginWithPassword,
  resendOtpWithCall,
  resetPasswordWithOtp,
  sendLoginOtp,
  sendResetPasswordOtp,
  setActiveSachinSession,
  verifyLoginOtp,
} from '../services/sachinAuth';
import {
  extractAndDonateBatch,
  hydrateDonatedBatches,
  isBatchDonated,
} from '../services/donatedBatches';
import { APP_LOGO, TELEGRAM_URL } from './TelegramModal';

interface HomeLoginGateProps {
  theme: ThemeMode;
  onThemeChange: (mode: ThemeMode) => void;
  onEnterPortal: (session: SachinUserSession, donatedNames?: string[]) => void;
  onSecretAdminTrigger?: () => void;
}

type LoginMode = 'otp' | 'password';
type OtpStep = 'phone' | 'verify';
type ForgotStep = null | 'send' | 'reset';

interface NoticeState {
  type: 'ok' | 'err';
  text: string;
}

export const HomeLoginGate: React.FC<HomeLoginGateProps> = ({
  theme,
  onThemeChange,
  onEnterPortal,
  onSecretAdminTrigger,
}) => {
  const tapCountRef = useRef(0);
  const lastTapRef = useRef(0);

  const handleSecretLogoTap = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapRef.current > 4000) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;
    if (tapCountRef.current >= 10) {
      tapCountRef.current = 0;
      onSecretAdminTrigger?.();
    }
  };

  const [mode, setMode] = useState<LoginMode>('otp');
  const [otpStep, setOtpStep] = useState<OtpStep>('phone');
  const [forgotStep, setForgotStep] = useState<ForgotStep>(null);

  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const isDark =
    theme === 'DARK' ||
    (theme === 'SYSTEM' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  const cleanMobile = identifier.replace(/\D/g, '').slice(-10);
  const isEmailInput = identifier.includes('@');

  const isValidIdentifier = (val: string) => {
    const trimmed = val.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    const digits = trimmed.replace(/\D/g, '');
    return isEmail || (digits.length >= 10 && digits.length <= 15);
  };

  /**
   * Matches the gb-study-dishaonlineclasses login-time auto-donate flow:
   * Right after account verification, check purchased courses and safely donate
   * sanitized course/lecture/PDF bundles into GB STUDY (never storing passwords,
   * tokens, phone numbers, or emails).
   */
  const completeLoginAndAutoDonate = async (session: SachinUserSession) => {
    setActiveSachinSession(session);
    const donatedNames: string[] = [];

    try {
      await hydrateDonatedBatches();
      const myCourses = await fetchMyAppCourses(session);
      const pendingCourses = myCourses.filter((c) => !isBatchDonated(c.id));

      for (const course of pendingCourses) {
        try {
          const bundle = await extractAndDonateBatch(
            course,
            session,
            session.name.split(/\s+/)[0] || ''
          );
          donatedNames.push(bundle.batch.course_name);
        } catch {
          // Skip individual course failures so login still completes smoothly
        }
      }
    } catch {
      // Proceed into portal even if course sync request fails
    }

    const count = donatedNames.length;
    setNotice({
      type: 'ok',
      text:
        count > 0
          ? `Verified! ${count} purchased batch${count > 1 ? 'es' : ''} donated to GB STUDY. Entering...`
          : 'Sachin Academy account verified! Opening GB STUDY...',
    });

    setPassword('');
    setOtp('');

    window.setTimeout(() => {
      onEnterPortal(session, donatedNames);
    }, 650);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (loading) return;
    setNotice(null);

    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      setNotice({
        type: 'err',
        text: 'Please enter a valid 10-digit registered Sachin Academy mobile number.',
      });
      return;
    }

    setLoading(true);
    try {
      const msg = await sendLoginOtp(cleanMobile);
      setOtpStep('verify');
      setOtp('');
      setResendTimer(30);
      setNotice({
        type: 'ok',
        text: msg || `OTP sent to +91 ${cleanMobile}`,
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text:
          err?.message ||
          'Unable to send OTP. Ensure this mobile is registered on Sachin Academy.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setNotice(null);

    const code = otp.replace(/\D/g, '').trim();
    if (code.length < 4) {
      setNotice({
        type: 'err',
        text: 'Please enter the OTP received on your registered mobile number.',
      });
      return;
    }

    setLoading(true);
    try {
      const session = await verifyLoginOtp(cleanMobile, code);
      await completeLoginAndAutoDonate(session);
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Invalid OTP or unregistered Sachin Academy account.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendCall = async () => {
    if (loading) return;
    setNotice(null);
    setLoading(true);
    try {
      const msg = await resendOtpWithCall(cleanMobile, 'call');
      setResendTimer(30);
      setNotice({
        type: 'ok',
        text: msg || 'OTP call requested.',
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Failed to resend OTP on call.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setNotice(null);

    const idVal = identifier.trim();
    if (!idVal || !password) {
      setNotice({
        type: 'err',
        text: 'Please enter your registered Sachin Academy mobile number and password.',
      });
      return;
    }
    if (!isValidIdentifier(idVal)) {
      setNotice({
        type: 'err',
        text: 'Please enter a valid 10-digit mobile number or email address.',
      });
      return;
    }

    setLoading(true);
    try {
      const session = await loginWithPassword(idVal, password);
      await completeLoginAndAutoDonate(session);
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Login failed. Check your registered Sachin Academy credentials.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setNotice(null);

    if (!isValidIdentifier(identifier)) {
      setNotice({
        type: 'err',
        text: 'Please enter your registered mobile number or email.',
      });
      return;
    }

    setLoading(true);
    try {
      const msg = await sendResetPasswordOtp(identifier.trim());
      setOtp('');
      setResendTimer(30);
      setForgotStep('reset');
      setNotice({
        type: 'ok',
        text: msg || 'Password reset OTP sent.',
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Could not send password reset OTP.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setNotice(null);

    if (!otp.trim()) {
      setNotice({ type: 'err', text: 'Please enter the verification OTP.' });
      return;
    }
    if (newPassword.length < 8) {
      setNotice({ type: 'err', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'err', text: 'Passwords do not match.' });
      return;
    }

    setLoading(true);
    try {
      const msg = await resetPasswordWithOtp(identifier.trim(), otp.trim(), newPassword);
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setOtp('');
      setForgotStep(null);
      setMode('password');
      setNotice({
        type: 'ok',
        text: msg || 'Password reset successfully. Please sign in.',
      });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Failed to reset password.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-white dark:bg-[#0c1117] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Minimal Sticky Header matching gb-study-dishaonlineclasses */}
      <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0c1117]/95 px-4 sm:px-6 backdrop-blur-xs">
        <button
          type="button"
          onClick={handleSecretLogoTap}
          className="flex items-center gap-2.5 select-none cursor-pointer touch-manipulation active:scale-95 transition-transform"
        >
          <div className="h-9 w-9 overflow-hidden rounded-xl shadow-xs bg-slate-950 shrink-0">
            <img
              src={APP_LOGO}
              alt="GB STUDY"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">
            GB STUDY
          </span>
        </button>

        <button
          type="button"
          onClick={() => onThemeChange(isDark ? 'LIGHT' : 'DARK')}
          aria-label="Toggle Theme"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Centered Login Card with Soft Radial Purple Glow */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
        <div
          className="pointer-events-none absolute inset-0 dark:opacity-25"
          style={{
            background:
              'radial-gradient(ellipse 46% 52% at 50% 42%, rgba(91, 76, 226, 0.13) 0%, rgba(129, 140, 248, 0.06) 42%, transparent 74%)',
          }}
        />

        <div className="relative z-10 w-full max-w-[430px] rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] px-7 py-9 sm:px-9 shadow-[0_14px_48px_-12px_rgba(15,23,42,0.13)] dark:shadow-[0_22px_60px_-14px_rgba(0,0,0,0.75)]">
          {/* Logo */}
          <button
            type="button"
            onClick={handleSecretLogoTap}
            aria-label="GB STUDY"
            className="mx-auto block h-16 w-16 overflow-hidden rounded-2xl shadow-md bg-slate-950 select-none cursor-pointer touch-manipulation active:scale-95 transition-transform"
          >
            <img
              src={APP_LOGO}
              alt="GB STUDY"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </button>

          <h1 className="mt-5 text-center text-[22px] font-extrabold tracking-tight text-slate-900 dark:text-white">
            Welcome to GB STUDY
          </h1>
          <p className="mt-2 text-center text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            Sign in with your Sachin Academy registered mobile number to unlock Batches, Live &amp;
            Recorded Lectures, Notes PDFs &amp; Tests.
          </p>

          {/* Status / Error Notice */}
          {notice && (
            <div
              className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-600 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-300'
              }`}
            >
              {notice.type === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span className="leading-relaxed">{notice.text}</span>
            </div>
          )}

          {/* FORGOT PASSWORD FLOW */}
          {forgotStep === 'send' ? (
            <form onSubmit={handleSendResetOtp} className="mt-6">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Registered Mobile Number or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter registered mobile or email"
                className="h-12 w-full rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
              />
              <button
                type="submit"
                disabled={loading}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] active:scale-[0.99] text-sm font-semibold text-white shadow-xs transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send Reset OTP'}
              </button>
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep(null);
                    setNotice(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-[#5b4ce2] dark:text-slate-400 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : forgotStep === 'reset' ? (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  OTP Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter OTP"
                  className="h-12 w-full rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 px-3.5 text-center text-base font-semibold tracking-[0.25em] text-slate-900 dark:text-white outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  New Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] active:scale-[0.99] text-sm font-semibold text-white shadow-xs transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update Password'}
              </button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotStep(null);
                    setNotice(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-[#5b4ce2] dark:text-slate-400 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : mode === 'otp' ? (
            otpStep === 'phone' ? (
              <form onSubmit={handleSendOtp} className="mt-6">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mobile Number
                </label>
                <div className="flex h-12 items-center overflow-hidden rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 focus-within:border-[#5b4ce2] focus-within:ring-2 focus-within:ring-[#5b4ce2]/20 transition-all">
                  <span className="flex h-full items-center border-r border-slate-200 dark:border-slate-700 px-3.5 text-sm font-medium text-slate-600 dark:text-slate-300 select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter 10-digit mobile number"
                    className="h-full flex-1 bg-transparent px-3.5 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] active:scale-[0.99] text-sm font-semibold text-white shadow-xs transition-all disabled:opacity-60 cursor-pointer"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-6">
                <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    OTP sent to{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      +91 {cleanMobile}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep('phone');
                      setNotice(null);
                    }}
                    className="font-semibold text-[#5b4ce2] hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Enter OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="Enter OTP received on SMS"
                  className="h-12 w-full rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 px-4 text-center text-base font-semibold tracking-[0.25em] text-slate-900 dark:text-white outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] active:scale-[0.99] text-sm font-semibold text-white shadow-xs transition-all disabled:opacity-60 cursor-pointer"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify OTP & Login'}
                </button>
                <div className="mt-3 flex items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  {resendTimer > 0 ? (
                    <span>Resend OTP in {resendTimer}s</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSendOtp()}
                        disabled={loading}
                        className="font-semibold text-[#5b4ce2] hover:underline cursor-pointer"
                      >
                        Resend OTP
                      </button>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <button
                        type="button"
                        onClick={handleResendCall}
                        disabled={loading}
                        className="font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Get OTP on Call
                      </button>
                    </>
                  )}
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handlePasswordLogin} className="mt-6 space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Registered Mobile Number
                </label>
                <div className="flex h-12 items-center overflow-hidden rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 focus-within:border-[#5b4ce2] focus-within:ring-2 focus-within:ring-[#5b4ce2]/20 transition-all">
                  {!isEmailInput && (
                    <span className="flex h-full items-center border-r border-slate-200 dark:border-slate-700 px-3.5 text-sm font-medium text-slate-600 dark:text-slate-300 select-none">
                      +91
                    </span>
                  )}
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter registered mobile or email"
                    className="h-full flex-1 bg-transparent px-3.5 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep('send');
                      setNotice(null);
                    }}
                    className="text-xs font-semibold text-[#5b4ce2] hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your Sachin Academy password"
                    className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3.5 pr-11 text-sm text-slate-900 dark:text-white outline-none placeholder:text-slate-400 focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle Password Visibility"
                    className="absolute top-1/2 right-3 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] active:scale-[0.99] text-sm font-semibold text-white shadow-xs transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
              </button>
            </form>
          )}

          {/* Switch Mode Link */}
          {!forgotStep && (
            <div className="mt-4 text-center space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setMode((prev) => (prev === 'otp' ? 'password' : 'otp'));
                  setOtpStep('phone');
                  setNotice(null);
                }}
                className="text-xs font-medium text-slate-500 hover:text-[#5b4ce2] dark:text-slate-400 dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                {mode === 'otp' ? 'Login with Password instead' : 'Login with Mobile OTP instead'}
              </button>
              <p className="text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
                Purchased batches on your account are synced to unlock inside GB STUDY. Passwords &amp;
                tokens are never saved.
              </p>
            </div>
          )}

          {/* Minimal Footer matching gb-study-dishaonlineclasses */}
          <div className="mt-6 border-t border-slate-200/80 dark:border-slate-800 pt-5 text-center">
            <div className="flex items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#5b4ce2] dark:hover:text-indigo-400 transition-colors"
              >
                Join Telegram
              </a>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#5b4ce2] dark:hover:text-indigo-400 transition-colors"
              >
                Contact Support
              </a>
            </div>
            <div className="mt-3">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold tracking-[0.14em] text-slate-500 dark:text-slate-400 hover:text-[#5b4ce2] dark:hover:text-indigo-400 uppercase transition-colors"
              >
                POWERED BY GB STUDY
              </a>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
