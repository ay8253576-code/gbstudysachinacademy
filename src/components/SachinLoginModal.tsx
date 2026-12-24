import React, { useState, useEffect } from 'react';
import {
  X,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { SachinUserSession } from '../types';
import {
  fetchMyAppCourses,
  loginWithPassword,
  sendLoginOtp,
  verifyLoginOtp,
  resendOtpWithCall,
  sendResetPasswordOtp,
  resetPasswordWithOtp,
  setActiveSachinSession,
} from '../services/sachinAuth';
import { extractAndDonateBatch, isBatchDonated } from '../services/donatedBatches';
import { APP_LOGO, TELEGRAM_URL } from './TelegramModal';

interface SachinLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: SachinUserSession) => void;
}

type LoginMode = 'otp' | 'password';
type OtpStep = 'phone' | 'verify';
type ForgotStep = null | 'send' | 'reset';

interface NoticeState {
  type: 'ok' | 'err';
  text: string;
}

export const SachinLoginModal: React.FC<SachinLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<LoginMode>('otp');
  const [otpStep, setOtpStep] = useState<OtpStep>('phone');
  const [forgotStep, setForgotStep] = useState<ForgotStep>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setNotice(null);
      setPassword('');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setForgotStep(null);
      setOtpStep('phone');
    }
  }, [isOpen]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setInterval(() => setResendTimer((prev) => (prev > 1 ? prev - 1 : 0)), 1000);
    return () => window.clearInterval(t);
  }, [resendTimer]);

  if (!isOpen) return null;

  const cleanMobile = identifier.replace(/\D/g, '').slice(-10);
  const isEmailInput = identifier.includes('@');

  const isValidIdentifier = (val: string) => {
    const trimmed = val.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    const digits = trimmed.replace(/\D/g, '');
    return isEmail || (digits.length >= 10 && digits.length <= 15);
  };

  const completeAndAutoDonate = async (session: SachinUserSession) => {
    setActiveSachinSession(session);
    let donatedCount = 0;

    try {
      const myCourses = await fetchMyAppCourses(session);
      const pending = myCourses.filter((c) => !isBatchDonated(c.id));
      for (const course of pending) {
        try {
          await extractAndDonateBatch(
            course,
            session,
            session.name.split(/\s+/)[0] || ''
          );
          donatedCount += 1;
        } catch {
          // ignore individual batch error
        }
      }
    } catch {
      // ignore sync error
    }

    setNotice({
      type: 'ok',
      text:
        donatedCount > 0
          ? `Verified! ${donatedCount} purchased batch${donatedCount > 1 ? 'es' : ''} donated to GB STUDY. Entering...`
          : 'Sachin Academy account verified! Opening GB STUDY...',
    });

    window.setTimeout(() => {
      onSuccess(session);
      onClose();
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
      setOtp('');
      setResendTimer(30);
      setOtpStep('verify');
      setNotice({ type: 'ok', text: msg || `OTP sent to +91 ${cleanMobile}` });
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Unable to send OTP. Ensure this mobile is registered on Sachin Academy.',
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
      await completeAndAutoDonate(session);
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
      setNotice({ type: 'ok', text: msg || 'OTP call requested.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to resend OTP.' });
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
      await completeAndAutoDonate(session);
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
      setNotice({ type: 'err', text: 'Please enter your registered mobile number or email.' });
      return;
    }

    setLoading(true);
    try {
      const msg = await sendResetPasswordOtp(identifier.trim());
      setOtp('');
      setResendTimer(30);
      setForgotStep('reset');
      setNotice({ type: 'ok', text: msg || 'Password reset OTP sent.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not send reset OTP.' });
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
      setNotice({ type: 'ok', text: msg || 'Password reset successfully. Please sign in.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to reset password.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter relative max-h-[92dvh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] border border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] px-7 py-8 text-slate-900 dark:text-slate-100 shadow-[0_14px_48px_-12px_rgba(15,23,42,0.2)] sm:rounded-2xl sm:px-9"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close login modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto h-14 w-14 overflow-hidden rounded-2xl shadow-md bg-slate-950">
          <img
            src={APP_LOGO}
            alt="GB STUDY"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>

        <h2 className="mt-4 text-center text-[20px] font-extrabold tracking-tight text-slate-900 dark:text-white">
          Welcome to GB STUDY
        </h2>
        <p className="mt-1.5 text-center text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
          Sign in with your Sachin Academy registered mobile number to unlock &amp; sync your batches.
        </p>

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

        {forgotStep === 'send' ? (
          <form onSubmit={handleSendResetOtp} className="mt-5">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Registered Mobile Number or Email
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter registered mobile or email"
              className="h-12 w-full rounded-xl border border-[#7c6ef0] dark:border-indigo-500/80 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none focus:border-[#5b4ce2] focus:ring-2 focus:ring-[#5b4ce2]/20"
            />
            <button
              type="submit"
              disabled={loading}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] text-sm font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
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
                className="text-xs font-medium text-slate-500 hover:text-[#5b4ce2] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          </form>
        ) : forgotStep === 'reset' ? (
          <form onSubmit={handleResetPassword} className="mt-5 space-y-3">
            <input
              type="text"
              inputMode="numeric"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter OTP"
              className="h-12 w-full rounded-xl border border-[#7c6ef0] bg-white dark:bg-slate-900 px-3.5 text-center text-base font-semibold tracking-[0.25em] outline-none"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (min 8 chars)"
              className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none"
            />
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm Password"
              className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] text-sm font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Update Password'}
            </button>
          </form>
        ) : mode === 'otp' ? (
          otpStep === 'phone' ? (
            <form onSubmit={handleSendOtp} className="mt-5">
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
                  className="h-full flex-1 bg-transparent px-3.5 text-sm outline-none placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] text-sm font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5">
              <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  OTP sent to <strong className="text-slate-800 dark:text-slate-200">+91 {cleanMobile}</strong>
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
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                required
                autoFocus
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                placeholder="Enter OTP received on SMS"
                className="h-12 w-full rounded-xl border border-[#7c6ef0] bg-white dark:bg-slate-900 px-4 text-center text-base font-semibold tracking-[0.25em] outline-none placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={loading}
                className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] text-sm font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify OTP & Login'}
              </button>
              <div className="mt-3 flex items-center justify-center gap-3 text-xs text-slate-500">
                {resendTimer > 0 ? (
                  <span>Resend OTP in {resendTimer}s</span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      className="font-semibold text-[#5b4ce2] hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={handleResendCall}
                      className="font-semibold hover:text-slate-700 cursor-pointer"
                    >
                      Get OTP on Call
                    </button>
                  </>
                )}
              </div>
            </form>
          )
        ) : (
          <form onSubmit={handlePasswordLogin} className="mt-5 space-y-3.5">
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
                  className="h-full flex-1 bg-transparent px-3.5 text-sm outline-none placeholder:text-slate-400"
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
                  className="text-xs font-semibold text-[#5b4ce2] hover:underline cursor-pointer"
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
                  className="h-12 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3.5 pr-11 text-sm outline-none focus:border-[#5b4ce2]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle Password Visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-[#5b4ce2] hover:bg-[#4e3fd3] text-sm font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
            </button>
          </form>
        )}

        {!forgotStep && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setMode((prev) => (prev === 'otp' ? 'password' : 'otp'));
                setOtpStep('phone');
                setNotice(null);
              }}
              className="text-xs font-medium text-slate-500 hover:text-[#5b4ce2] dark:text-slate-400 transition-colors cursor-pointer"
            >
              {mode === 'otp' ? 'Login with Password instead' : 'Login with Mobile OTP instead'}
            </button>
          </div>
        )}

        <div className="mt-5 border-t border-slate-200/80 dark:border-slate-800 pt-4 text-center">
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-bold tracking-[0.14em] text-slate-500 dark:text-slate-400 hover:text-[#5b4ce2] uppercase transition-colors"
          >
            POWERED BY GB STUDY
          </a>
        </div>
      </div>
    </div>
  );
};
