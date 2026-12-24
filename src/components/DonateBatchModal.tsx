import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  FileUp,
  HeartHandshake,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { Batch, DonatedBatchBundle, SachinUserSession } from '../types';
import { fetchMyAppCourses } from '../services/sachinAuth';
import {
  DonateProgressInfo,
  exportDonatedPackJson,
  extractAndDonateBatch,
  getCloudDonatedBatchesMeta,
  getDonatedBatchBundles,
  hydrateDonatedBatches,
  importDonatedPackJson,
  isBatchDonated,
  isBatchSavedInCloud,
  removeDonatedBatch,
  syncLocalBundleToCloud,
} from '../services/donatedBatches';
import {
  formatFirebaseAuthError,
  signInCloudSyncWithGoogle,
  signOutCloudSync,
} from '../services/firebase';
import { APP_LOGO } from './TelegramModal';

interface DonateBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  sachinUser: SachinUserSession | null;
  cloudUser?: User | null;
  preselectedBatchId?: string | null;
  onDonatedUpdated: (msg: string) => void;
}

export const DonateBatchModal: React.FC<DonateBatchModalProps> = ({
  isOpen,
  onClose,
  sachinUser,
  cloudUser,
  preselectedBatchId,
  onDonatedUpdated,
}) => {
  const [tab, setTab] = useState<'donate' | 'manage'>('donate');
  const [purchasedCourses, setPurchasedCourses] = useState<Batch[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [donorAlias, setDonorAlias] = useState('');
  const [donating, setDonating] = useState(false);
  const [syncingBatchId, setSyncingBatchId] = useState<string | null>(null);
  const [connectingCloud, setConnectingCloud] = useState(false);
  const [progress, setProgress] = useState<DonateProgressInfo | null>(null);
  const [donatedBundles, setDonatedBundles] = useState<DonatedBatchBundle[]>([]);
  const [cloudCount, setCloudCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setInfoMsg(null);
      setProgress(null);
      return;
    }

    void hydrateDonatedBatches().then(() => {
      setDonatedBundles(getDonatedBatchBundles());
      setCloudCount(getCloudDonatedBatchesMeta().length);
    });
    setDonatedBundles(getDonatedBatchBundles());
    setCloudCount(getCloudDonatedBatchesMeta().length);
    if (sachinUser) {
      setDonorAlias(sachinUser.name.split(/\s+/)[0] || '');
      setLoadingCourses(true);
      fetchMyAppCourses(sachinUser)
        .then((courses) => {
          setPurchasedCourses(courses);
          if (preselectedBatchId) {
            setSelectedIds([String(preselectedBatchId)]);
          } else {
            setSelectedIds(
              courses.filter((c) => !isBatchDonated(c.id)).map((c) => String(c.id))
            );
          }
        })
        .catch(() => setPurchasedCourses([]))
        .finally(() => setLoadingCourses(false));
    }
  }, [isOpen, sachinUser, preselectedBatchId]);

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    if (donating) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDonateSelected = async () => {
    if (!sachinUser) return;
    const targets = purchasedCourses.filter((c) => selectedIds.includes(String(c.id)));
    if (targets.length === 0) {
      setError('Please select at least one purchased batch to donate.');
      return;
    }

    setError(null);
    setInfoMsg(null);
    setDonating(true);
    try {
      const names: string[] = [];
      for (let i = 0; i < targets.length; i++) {
        const course = targets[i];
        const bundle = await extractAndDonateBatch(course, sachinUser, donorAlias, (info) => {
          const pct = Math.min(
            100,
            Math.round(((i + info.percent / 100) / targets.length) * 100)
          );
          setProgress({
            stage: `[${i + 1}/${targets.length}] ${info.stage}`,
            percent: pct,
          });
        });
        names.push(bundle.batch.course_name);
      }

      setDonatedBundles(getDonatedBatchBundles());
      setSelectedIds([]);
      const msg = `Donated ${names.length} batch${names.length > 1 ? 'es' : ''}: ${names.join(', ')}`;
      setInfoMsg(msg);
      onDonatedUpdated(msg);
    } catch (err: any) {
      setError(err?.message || 'Failed to donate batch. Please try again.');
    } finally {
      setDonating(false);
      setProgress(null);
    }
  };

  const handleDownloadPack = (courseId?: string, fileNameSlug = 'gbstudy-donated-batches') => {
    const json = exportDonatedPackJson(courseId);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileNameSlug.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setInfoMsg(null);
    try {
      const text = await file.text();
      const res = importDonatedPackJson(text);
      setDonatedBundles(getDonatedBatchBundles());
      const msg = `Imported ${res.imported} donated batch${res.imported > 1 ? 'es' : ''}!`;
      setInfoMsg(msg);
      onDonatedUpdated(msg);
    } catch (err: any) {
      setError(err?.message || 'Failed to import donated batch pack.');
    }
  };

  const handleRemoveDonated = (courseId: string, name: string) => {
    const updated = removeDonatedBatch(courseId);
    setDonatedBundles(updated);
    onDonatedUpdated(`Removed donated copy of "${name}".`);
  };

  const handleConnectCloud = async () => {
    setError(null);
    setConnectingCloud(true);
    try {
      await signInCloudSyncWithGoogle();
      setInfoMsg('Google Cloud Sync connected! Donated batches now save permanently.');
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setConnectingCloud(false);
    }
  };

  const handleSyncOneToCloud = async (bundle: DonatedBatchBundle) => {
    setError(null);
    setInfoMsg(null);
    setSyncingBatchId(bundle.batch.id);
    try {
      if (!cloudUser) {
        await signInCloudSyncWithGoogle();
      }
      const res = await syncLocalBundleToCloud(bundle.batch.id, (stage) => {
        setProgress({ stage, percent: 90 });
      });
      setCloudCount(getCloudDonatedBatchesMeta().length);
      if (res.saved) {
        const msg = `"${bundle.batch.course_name}" permanently saved to Cloud!`;
        setInfoMsg(msg);
        onDonatedUpdated(msg);
      } else {
        setError(res.error || 'Could not save batch to Cloud.');
      }
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setSyncingBatchId(null);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="nt-popover-enter relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] border bg-background text-foreground shadow-2xl sm:max-w-[520px] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
          aria-label="Close donate batch modal"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Purple Header */}
        <div className="bg-[#7363FC] bg-[url('/assets/img/descriptionHeader.svg')] bg-cover bg-center px-6 py-6 text-white">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/85">
            <HeartHandshake className="h-4 w-4" />
            <span>Community Batch Sharing</span>
          </div>
          <h2 className="mt-1 text-xl font-bold">Donate Batch &amp; Share Packs</h2>
          <p className="mt-1 text-xs text-white/85">
            Contribute your purchased Sachin Academy courses safely — personal details and tokens are never included.
          </p>
        </div>

        {/* Tab Strip */}
        <div className="grid grid-cols-2 border-b bg-muted/30 p-1.5">
          <button
            type="button"
            onClick={() => setTab('donate')}
            className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === 'donate'
                ? 'bg-background text-[#5a4bda] shadow-sm dark:text-[#29ff94]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Donate My Batches
          </button>
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === 'manage'
                ? 'bg-background text-[#5a4bda] shadow-sm dark:text-[#29ff94]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Donated Pool ({donatedBundles.length})
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Permanent Cloud Backup Banner */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 dark:border-indigo-500/30 dark:bg-indigo-500/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud className="h-4 w-4 shrink-0 text-[#5a4bda] dark:text-[#29ff94]" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-foreground truncate">
                  {cloudUser
                    ? `Cloud Backup Active (${cloudCount} saved)`
                    : 'Permanent Cloud Backup'}
                </p>
                <p className="text-[10px] text-muted-foreground truncate">
                  {cloudUser
                    ? `Synced as ${cloudUser.email || 'Google User'}`
                    : 'Saved locally (IndexedDB) • Connect Google for permanent cloud sync'}
                </p>
              </div>
            </div>
            {cloudUser ? (
              <button
                type="button"
                onClick={() => void signOutCloudSync()}
                className="shrink-0 rounded-md border bg-background px-2.5 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                disabled={connectingCloud}
                onClick={handleConnectCloud}
                className="shrink-0 rounded-md bg-[#5a4bda] px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-[#493bc8] disabled:opacity-60 cursor-pointer"
              >
                {connectingCloud ? 'Connecting...' : 'Connect Google'}
              </button>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2.5 text-xs font-medium text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-green-500/25 bg-green-500/10 px-3 py-2.5 text-xs font-medium text-green-700 dark:text-green-400">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {tab === 'donate' && (
            <div className="space-y-4">
              {loadingCourses ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-[#5a4bda]" />
                  <span>Loading your purchased Sachin Academy batches...</span>
                </div>
              ) : purchasedCourses.length > 0 ? (
                <>
                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {purchasedCourses.map((course) => {
                      const alreadyDonated = isBatchDonated(course.id);
                      const isSelected = selectedIds.includes(String(course.id));
                      return (
                        <button
                          key={course.id}
                          type="button"
                          disabled={donating}
                          onClick={() => toggleSelect(String(course.id))}
                          className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#5a4bda] bg-[#5a4bda]/5 ring-1 ring-[#5a4bda]/20'
                              : 'bg-background hover:bg-muted/40'
                          }`}
                        >
                          <img
                            src={course.course_thumbnail || APP_LOGO}
                            alt={course.course_name}
                            className="h-12 w-20 shrink-0 rounded-md object-cover bg-muted"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = APP_LOGO;
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-bold text-foreground sm:text-sm">
                              {course.course_name}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="rounded bg-green-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-green-700 dark:text-green-400">
                                Purchased
                              </span>
                              {alreadyDonated && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                  Donated ✓
                                </span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${
                              isSelected
                                ? 'border-[#5a4bda] bg-[#5a4bda] text-white'
                                : 'border-input bg-background'
                            }`}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="modal-donor-alias"
                      className="block text-[11px] font-semibold text-muted-foreground"
                    >
                      Donor Alias (Shown publicly as Donated by)
                    </label>
                    <input
                      id="modal-donor-alias"
                      type="text"
                      value={donorAlias}
                      disabled={donating}
                      onChange={(e) => setDonorAlias(e.target.value)}
                      maxLength={40}
                      placeholder="Anonymous Student"
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs outline-none focus:border-[#5a4bda]"
                    />
                  </div>

                  {progress && (
                    <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="truncate pr-2">{progress.stage}</span>
                        <span className="font-bold text-[#5a4bda] dark:text-[#29ff94]">
                          {progress.percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-[#5a4bda] transition-all duration-300 dark:bg-[#29ff94]"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={donating || selectedIds.length === 0}
                    onClick={handleDonateSelected}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-green-500 px-4 text-sm font-semibold text-white hover:bg-green-600 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {donating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Syncing Lectures &amp; PDFs...</span>
                      </>
                    ) : (
                      <>
                        <HeartHandshake className="h-4 w-4" />
                        <span>Donate Selected ({selectedIds.length})</span>
                      </>
                    )}
                  </button>
                </>
              ) : (
                <div className="rounded-xl border border-dashed bg-muted/30 p-6 text-center space-y-2">
                  <p className="text-sm font-semibold">No Purchased Batches Found</p>
                  <p className="text-xs text-muted-foreground">
                    This Sachin Academy account does not have paid courses to donate yet. You can still import a donated batch pack in the next tab.
                  </p>
                </div>
              )}
            </div>
          )}

          {tab === 'manage' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportPack}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-2 text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5 text-[#5a4bda]" />
                  <span>Import Pack (.json)</span>
                </button>

                {donatedBundles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDownloadPack()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5a4bda] px-3 py-2 text-xs font-semibold text-white hover:bg-[#493bc8] transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export All ({donatedBundles.length})</span>
                  </button>
                )}
              </div>

              {donatedBundles.length === 0 ? (
                <div className="rounded-xl border border-dashed bg-muted/30 p-6 text-center text-xs text-muted-foreground">
                  No donated batches stored yet.
                </div>
              ) : (
                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {donatedBundles.map((bundle) => (
                    <div
                      key={bundle.batch.id}
                      className="flex items-center gap-3 rounded-xl border bg-background p-3"
                    >
                      <img
                        src={bundle.batch.course_thumbnail || APP_LOGO}
                        alt={bundle.batch.course_name}
                        className="h-12 w-20 shrink-0 rounded-md object-cover bg-muted"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = APP_LOGO;
                        }}
                      />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold sm:text-sm">
                            {bundle.batch.course_name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {bundle.lectureCount} lectures • {bundle.noteCount} notes • By {bundle.donorLabel}
                          </p>
                          {isBatchSavedInCloud(bundle.batch.id) ? (
                            <span className="mt-1 inline-flex items-center gap-1 rounded bg-green-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-green-700 dark:text-green-400">
                              <Cloud className="h-3 w-3" />
                              Saved Permanently in Cloud
                            </span>
                          ) : (
                            <span className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              Saved Locally (IndexedDB)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {!isBatchSavedInCloud(bundle.batch.id) && (
                            <button
                              type="button"
                              disabled={syncingBatchId === bundle.batch.id}
                              onClick={() => handleSyncOneToCloud(bundle)}
                              title="Save permanently to Cloud"
                              className="rounded-md border border-[#5a4bda]/40 bg-[#5a4bda]/10 p-1.5 text-[#5a4bda] hover:bg-[#5a4bda]/20 disabled:opacity-50 cursor-pointer"
                            >
                              {syncingBatchId === bundle.batch.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CloudUpload className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadPack(bundle.batch.id, bundle.batch.course_name)
                            }
                            title="Export JSON pack"
                            className="rounded-md border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveDonated(bundle.batch.id, bundle.batch.course_name)
                            }
                            title="Remove donated batch"
                            className="rounded-md border p-1.5 text-red-600 hover:bg-red-500/10 cursor-pointer"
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
