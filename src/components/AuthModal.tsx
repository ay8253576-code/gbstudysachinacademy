import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, LogOut, Phone, ShieldCheck, X } from 'lucide-react';
import type { UserSession } from '../types/portal';
import { AUTH_ENDPOINT, BRAND_ICON_URL, BRAND_NAME } from '../utils/portal';

interface AuthModalProps {
  open: boolean;
  fromStudyGate: boolean;
  session: UserSession | null;
  onClose: () => void;
  onLoginSuccess: (session: UserSession) => void;
  onLogout: () => void;
}

export function AuthModal({
  open,
  fromStudyGate,
  session,
  onClose,
  onLoginSuccess,
  onLogout,
}: AuthModalProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resendSec, setResendSec] = useState(0);

  useEffect(() => {
    if (!open) {
      setErrorMsg('');
      setSuccessMsg('');
      setBusy(false);
      return;
    }
    if (!session) {
      setStep('phone');
      setOtp('');
    }
  }, [open, session]);

  useEffect(() => {
    if (resendSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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
      setErrorMsg('Unable to reach auth server.');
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
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="theme-menu-pop w-full max-w-md rounded-2xl border bg-background p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b pb-4">
          <div className="flex items-center gap-3">
            <img
              src={BRAND_ICON_URL}
              alt={BRAND_NAME}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-xl border object-cover"
            />
            <div>
              <h2 className="text-lg font-bold leading-tight">
                {session
                  ? 'Your Account'
                  : step === 'phone'
                    ? 'OTP Login'
                    : 'Verify OTP'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {session
                  ? `Active ${BRAND_NAME} session`
                  : fromStudyGate
                    ? 'Login once to unlock batches & lectures'
                    : `Sign in to ${BRAND_NAME}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 hover:bg-muted cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          {errorMsg && (
            <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="mb-3 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-xs font-medium text-green-600 dark:text-green-400">
              {successMsg}
            </div>
          )}

          {session ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-4">
                <ShieldCheck className="h-5 w-5 text-green-600 dark:text-green-400" />
                <div>
                  <p className="text-xs text-muted-foreground">Logged in mobile</p>
                  <p className="text-sm font-semibold">+91 {session.phone}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-md border px-4 py-2.5 text-sm font-medium hover:bg-accent cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : step === 'phone' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendOtp(phone, false);
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="gb-phone-input"
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Mobile Number
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    +91
                  </span>
                  <input
                    id="gb-phone-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    autoFocus
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    placeholder="Enter 10-digit number"
                    className="w-full rounded-md border bg-foreground/5 py-2.5 pl-16 pr-3 text-sm outline-none focus:ring-2 focus:ring-[#5a4bda]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || phone.length !== 10}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-600 disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={verifyOtp} className="space-y-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Sent to <strong className="text-foreground">+91 {phone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setOtp('');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="inline-flex items-center gap-1 text-[#5a4bda] dark:text-[#29ff94] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Change
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter OTP"
                className="w-full rounded-md border bg-foreground/5 px-4 py-2.5 text-center text-base font-semibold tracking-[0.3em] outline-none focus:ring-2 focus:ring-[#5a4bda]"
              />
              <button
                type="submit"
                disabled={busy || otp.trim().length < 4}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-600 disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? 'Verifying...' : 'Verify & Login'}
              </button>
              <div className="text-center text-xs text-muted-foreground">
                {resendSec > 0 ? (
                  <span>Resend OTP in {resendSec}s</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendOtp(phone, true)}
                    className="font-medium text-[#5a4bda] dark:text-[#29ff94] hover:underline cursor-pointer"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
