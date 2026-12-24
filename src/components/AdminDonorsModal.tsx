import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cloud,
  FileText,
  HardDrive,
  HeartHandshake,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  checkIsAdminUser,
  formatFirebaseAuthError,
  getFirebaseAuthErrorCode,
  signInCloudSyncWithGoogle,
  signInCloudSyncWithRedirect,
  signOutCloudSync,
} from '../services/firebase';
import {
  getDonatedBatchBundles,
  hydrateDonatedBatches,
  refreshCloudDonatedMetadata,
  removeDonatedBatch,
} from '../services/donatedBatches';
import { APP_LOGO } from './TelegramModal';

interface AdminDonorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudUser: User | null;
  onDataChanged: () => void;
}

interface DonorEntry {
  batchId: string;
  courseName: string;
  thumbnail: string;
  category: string;
  donorLabel: string;
  ownerUid: string;
  lectureCount: number;
  noteCount: number;
  subjectCount: number;
  donatedAt: number;
  storage: 'cloud' | 'local' | 'both';
}

function formatDate(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export const AdminDonorsModal: React.FC<AdminDonorsModalProps> = ({
  isOpen,
  onClose,
  cloudUser,
  onDataChanged,
}) => {
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [entries, setEntries] = useState<DonorEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);
  const [viewMode, setViewMode] = useState<'byDonor' | 'allBatches'>('byDonor');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);

  const loadDonorRecords = async () => {
    setLoadingEntries(true);
    setError(null);
    try {
      await hydrateDonatedBatches();
      const [cloudMetas, localBundles] = await Promise.all([
        refreshCloudDonatedMetadata(),
        Promise.resolve(getDonatedBatchBundles()),
      ]);

      const map = new Map<string, DonorEntry>();

      for (const local of localBundles) {
        const id = String(local.batch.id);
        map.set(id, {
          batchId: id,
          courseName: local.batch.course_name,
          thumbnail: local.batch.course_thumbnail || '',
          category: local.batch.category || 'General',
          donorLabel: local.donorLabel || local.batch.donatedBy || 'Anonymous Donor',
          ownerUid: '',
          lectureCount: local.lectureCount || 0,
          noteCount: local.noteCount || 0,
          subjectCount: local.subjects?.length || 0,
          donatedAt: Number(local.donatedAt) || 0,
          storage: 'local',
        });
      }

      for (const cm of cloudMetas) {
        const id = String(cm.batch.id);
        const existing = map.get(id);
        map.set(id, {
          batchId: id,
          courseName: cm.batch.course_name,
          thumbnail: cm.batch.course_thumbnail || existing?.thumbnail || '',
          category: cm.batch.category || existing?.category || 'General',
          donorLabel: cm.donorLabel || existing?.donorLabel || 'Anonymous Donor',
          ownerUid: cm.ownerUid || '',
          lectureCount: cm.lectureCount || existing?.lectureCount || 0,
          noteCount: cm.noteCount || existing?.noteCount || 0,
          subjectCount: cm.subjectCount || existing?.subjectCount || 0,
          donatedAt: Number(cm.donatedAt) || existing?.donatedAt || 0,
          storage: existing ? 'both' : 'cloud',
        });
      }

      const list = Array.from(map.values()).sort((a, b) => b.donatedAt - a.donatedAt);
      setEntries(list);
    } catch (err: any) {
      setError(err?.message || 'Failed to load donated batch records.');
    } finally {
      setLoadingEntries(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setNotice(null);
      setShowRedirectFallback(false);
      return;
    }

    let cancelled = false;
    setCheckingAdmin(true);

    if (!cloudUser) {
      setIsAdmin(false);
      setCheckingAdmin(false);
      return;
    }

    checkIsAdminUser(cloudUser)
      .then((ok) => {
        if (cancelled) return;
        setIsAdmin(ok);
        if (ok) {
          void loadDonorRecords();
        } else {
          setError(`Signed in as ${cloudUser.email || 'user'}, which does not have admin access.`);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, cloudUser]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.donorLabel.toLowerCase().includes(q) ||
        e.courseName.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.batchId.toLowerCase().includes(q)
    );
  }, [entries, search]);

  const groupedByDonor = useMemo(() => {
    const groups = new Map<
      string,
      { donorLabel: string; ownerUid: string; items: DonorEntry[]; totalLectures: number; totalNotes: number }
    >();
    for (const item of filteredEntries) {
      const key = `${item.donorLabel.toLowerCase()}::${item.ownerUid || 'local'}`;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalLectures += item.lectureCount;
        existing.totalNotes += item.noteCount;
      } else {
        groups.set(key, {
          donorLabel: item.donorLabel,
          ownerUid: item.ownerUid,
          items: [item],
          totalLectures: item.lectureCount,
          totalNotes: item.noteCount,
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => b.items.length - a.items.length);
  }, [filteredEntries]);

  const totalUniqueDonors = useMemo(() => {
    const set = new Set(entries.map((e) => `${e.donorLabel.toLowerCase()}::${e.ownerUid || 'local'}`));
    return set.size;
  }, [entries]);

  const totalLectures = useMemo(
    () => entries.reduce((sum, e) => sum + e.lectureCount, 0),
    [entries]
  );

  const totalNotes = useMemo(
    () => entries.reduce((sum, e) => sum + e.noteCount, 0),
    [entries]
  );

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setShowRedirectFallback(false);
    setAuthLoading(true);
    try {
      const user = await signInCloudSyncWithGoogle();
      const ok = await checkIsAdminUser(user);
      if (!ok) {
        setIsAdmin(false);
        setError(`Account ${user.email || ''} is not authorized as admin.`);
        return;
      }
      setIsAdmin(true);
      await loadDonorRecords();
    } catch (err: unknown) {
      const code = getFirebaseAuthErrorCode(err);
      if (
        code === 'auth/network-request-failed' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setShowRedirectFallback(true);
      }
      setError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRedirectLogin = async () => {
    setError(null);
    setNotice('Redirecting to Google Sign-In...');
    setAuthLoading(true);
    try {
      await signInCloudSyncWithRedirect();
    } catch (err: unknown) {
      setNotice(null);
      setError(formatFirebaseAuthError(err));
      setAuthLoading(false);
    }
  };

  const handleAdminSignOut = async () => {
    await signOutCloudSync();
    setIsAdmin(false);
    setEntries([]);
    setNotice('Signed out of admin panel.');
  };

  const handleDeleteEntry = (entry: DonorEntry) => {
    removeDonatedBatch(entry.batchId);
    setEntries((prev) => prev.filter((item) => item.batchId !== entry.batchId));
    onDataChanged();
    setNotice(`Removed "${entry.courseName}".`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b bg-[#7363FC] bg-[url('/assets/img/descriptionHeader.svg')] bg-cover bg-center px-5 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 overflow-hidden rounded-xl bg-slate-950 ring-2 ring-white/25 shrink-0">
              <img src={APP_LOGO} alt="GB STUDY" className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 text-base font-bold truncate sm:text-lg">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>GB STUDY Admin — Donor Records</span>
              </h2>
              <p className="text-[11px] text-white/85 truncate">
                {isAdmin
                  ? `Verified Admin: ${cloudUser?.email}`
                  : 'Restricted panel — admin sign-in required'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
            aria-label="Close admin panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs font-medium text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2.5 text-xs font-medium text-green-700 dark:text-green-400">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {checkingAdmin ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-[#5a4bda]" />
              <span>Verifying admin access...</span>
            </div>
          ) : !isAdmin ? (
            <div className="mx-auto max-w-sm space-y-5 py-4 text-center">
              <div className="space-y-1.5">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5a4bda]/10 text-[#5a4bda]">
                  <Lock className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold">Admin Login</h3>
                <p className="text-xs text-muted-foreground">
                  Sign in with your Google admin account (<strong className="text-foreground">gbstudy55@gmail.com</strong>) to see who donated which batch.
                </p>
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleLogin}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#5a4bda] px-4 text-sm font-semibold text-white hover:bg-[#493bc8] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>Continue with Google</span>
              </button>

              {showRedirectFallback && (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleRedirectLogin}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#5a4bda]/40 bg-[#5a4bda]/5 px-4 text-xs font-semibold text-[#5a4bda] hover:bg-[#5a4bda]/10 disabled:opacity-60 transition-colors cursor-pointer dark:text-[#b4abff]"
                >
                  <span>Try Redirect Login (Mobile Browser)</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <HeartHandshake className="h-3.5 w-3.5 text-amber-500" />
                    <span>Donated Batches</span>
                  </div>
                  <p className="mt-1 text-xl font-extrabold text-foreground">{entries.length}</p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <Users className="h-3.5 w-3.5 text-[#5a4bda]" />
                    <span>Unique Donors</span>
                  </div>
                  <p className="mt-1 text-xl font-extrabold text-foreground">{totalUniqueDonors}</p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <BookOpen className="h-3.5 w-3.5 text-green-600" />
                    <span>Total Lectures</span>
                  </div>
                  <p className="mt-1 text-xl font-extrabold text-foreground">{totalLectures}</p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <FileText className="h-3.5 w-3.5 text-blue-600" />
                    <span>Total PDFs</span>
                  </div>
                  <p className="mt-1 text-xl font-extrabold text-foreground">{totalNotes}</p>
                </div>
              </div>

              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search donor name or batch..."
                    className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-xs outline-none focus:border-[#5a4bda]"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('byDonor')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                        viewMode === 'byDonor'
                          ? 'bg-background text-[#5a4bda] shadow-xs dark:text-[#29ff94]'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      By Donor
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('allBatches')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                        viewMode === 'allBatches'
                          ? 'bg-background text-[#5a4bda] shadow-xs dark:text-[#29ff94]'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      All Batches
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadDonorRecords()}
                    disabled={loadingEntries}
                    title="Refresh records"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border bg-background hover:bg-muted cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingEntries ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={handleAdminSignOut}
                    title="Sign out admin"
                    className="flex h-9 items-center gap-1 rounded-lg border border-red-500/30 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Records */}
              {loadingEntries ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-[#5a4bda]" />
                  <span>Loading donor records...</span>
                </div>
              ) : filteredEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-muted/20 p-10 text-center text-xs text-muted-foreground">
                  No donated batch records found yet.
                </div>
              ) : viewMode === 'byDonor' ? (
                <div className="space-y-3">
                  {groupedByDonor.map((group) => (
                    <div
                      key={`${group.donorLabel}-${group.ownerUid}`}
                      className="overflow-hidden rounded-xl border bg-background"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground truncate">
                            {group.donorLabel}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {group.ownerUid
                              ? `UID: ${group.ownerUid.slice(0, 12)}...`
                              : 'Local browser donation'}
                          </p>
                        </div>
                        <span className="rounded-md bg-[#5a4bda]/10 px-2 py-1 text-[11px] font-semibold text-[#5a4bda] dark:bg-[#29ff94]/10 dark:text-[#29ff94]">
                          {group.items.length} batch{group.items.length > 1 ? 'es' : ''} •{' '}
                          {group.totalLectures} lectures • {group.totalNotes} PDFs
                        </span>
                      </div>
                      <div className="divide-y">
                        {group.items.map((item) => (
                          <div
                            key={item.batchId}
                            className="flex items-center gap-3 px-4 py-2.5"
                          >
                            <img
                              src={item.thumbnail || APP_LOGO}
                              alt={item.courseName}
                              className="h-10 w-16 shrink-0 rounded object-cover bg-muted"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = APP_LOGO;
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold sm:text-sm">
                                {item.courseName}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                ID {item.batchId} • {item.lectureCount} lectures • {item.noteCount}{' '}
                                PDFs • {formatDate(item.donatedAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  item.storage === 'local'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-green-500/15 text-green-700 dark:text-green-400'
                                }`}
                              >
                                {item.storage === 'local' ? (
                                  <HardDrive className="h-3 w-3" />
                                ) : (
                                  <Cloud className="h-3 w-3" />
                                )}
                                {item.storage === 'local' ? 'Local' : 'Cloud'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(item)}
                                title="Delete donated batch"
                                className="rounded border p-1 text-red-600 hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border bg-background divide-y">
                  {filteredEntries.map((item) => (
                    <div
                      key={item.batchId}
                      className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
                    >
                      <img
                        src={item.thumbnail || APP_LOGO}
                        alt={item.courseName}
                        className="h-11 w-20 shrink-0 rounded-md object-cover bg-muted"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = APP_LOGO;
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold sm:text-sm">{item.courseName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Donor: <strong className="text-foreground">{item.donorLabel}</strong> •{' '}
                          {item.lectureCount} lectures • {item.noteCount} PDFs
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          ID {item.batchId} • {formatDate(item.donatedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.storage === 'local'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-green-500/15 text-green-700 dark:text-green-400'
                          }`}
                        >
                          {item.storage === 'local' ? (
                            <HardDrive className="h-3 w-3" />
                          ) : (
                            <Cloud className="h-3 w-3" />
                          )}
                          {item.storage === 'local' ? 'Local' : 'Cloud'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(item)}
                          title="Delete donated batch"
                          className="rounded border p-1.5 text-red-600 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
