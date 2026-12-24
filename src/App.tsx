import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { BatchSearchHeader } from './components/BatchSearchHeader';
import { BatchCard } from './components/BatchCard';
import { CourseView } from './components/CourseView';
import { LecturePlayer } from './components/LecturePlayer';
import { StudyDashboard } from './components/StudyDashboard';
import { HistoryView } from './components/HistoryView';
import { ContactSettingsView } from './components/ContactSettingsView';
import { PdfModal } from './components/PdfModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SachinLoginModal } from './components/SachinLoginModal';
import { HomeLoginGate } from './components/HomeLoginGate';
import { DonateBatchModal } from './components/DonateBatchModal';
import { AdminDonorsModal } from './components/AdminDonorsModal';
import { AppView, Batch, HistoryItem, Lecture, SachinUserSession, ThemeMode } from './types';
import { User } from 'firebase/auth';
import { fetchBatches } from './services/api';
import {
  clearActiveSachinSession,
  getActiveSachinSession,
  setActiveSachinSession,
} from './services/sachinAuth';
import {
  autoSyncPendingBundlesToCloud,
  hydrateDonatedBatches,
} from './services/donatedBatches';
import { subscribeFirebaseAuth } from './services/firebase';
import {
  fetchUserPreferencesFromCloud,
  saveUserPreferencesToCloud,
} from './services/donatedCloud';
import { FALLBACK_BATCHES } from './data/fallbackBatches';
import {
  applyTheme,
  clearStudyHistory,
  getDefaultPlayerSpeed,
  getEnrolledBatchIds,
  getSelectedBatchId,
  getStoredTheme,
  getStudyHistory,
  recordLectureHistory,
  recordNoteHistory,
  saveEnrolledBatchIds,
  saveSelectedBatchId,
  setDefaultPlayerSpeed,
} from './utils/storage';
import { BookOpen, CheckCircle2 } from 'lucide-react';

export default function App() {
  const [batches, setBatches] = useState<Batch[]>(FALLBACK_BATCHES);
  const [loadingBatches, setLoadingBatches] = useState<boolean>(true);

  // Sachin Academy Real App Auth State (persisted across page refresh until explicit logout)
  const [sachinUser, setSachinUser] = useState<SachinUserSession | null>(() =>
    getActiveSachinSession()
  );
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isDonateModalOpen, setIsDonateModalOpen] = useState<boolean>(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [donatePreselectId, setDonatePreselectId] = useState<string | null>(null);

  // Navigation State — default view matches /study/nexttoppers Batches grid!
  const [currentView, setCurrentView] = useState<AppView>('batches');
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [selectedLecture, setSelectedLecture] = useState<Lecture | null>(null);
  const [currentPlaylist, setCurrentPlaylist] = useState<Lecture[]>([]);

  // Sidebar & Search State
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchModalOpen, setIsSearchModalOpen] = useState<boolean>(false);

  // Theme & Player Settings
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [defaultSpeed, setDefaultSpeed] = useState<number>(() => getDefaultPlayerSpeed());

  // Enrollments & History
  const [enrolledIds, setEnrolledIds] = useState<string[]>(() => getEnrolledBatchIds());
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>(() => getStudyHistory());
  const [activeDashboardBatchId, setActiveDashboardBatchId] = useState<string | null>(() =>
    getSelectedBatchId()
  );

  // Modals & Toast
  const [pdfModal, setPdfModal] = useState<{
    isOpen: boolean;
    title: string;
    url: string;
    isEncrypted?: boolean | string | number;
    encryptionKey?: string;
  }>({
    isOpen: false,
    title: '',
    url: '',
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Apply theme & subscribe to OS scheme changes when SYSTEM is active
  useEffect(() => {
    applyTheme(theme);
    if (theme === 'SYSTEM') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => applyTheme('SYSTEM');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
  }, [theme]);

  const loadBatches = useCallback(() => {
    let isMounted = true;
    setLoadingBatches(true);
    fetchBatches()
      .then((data) => {
        if (isMounted) {
          setBatches(data);
          setLoadingBatches(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoadingBatches(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Hydrate local IndexedDB + permanent Firestore donated batch metadata on startup
  useEffect(() => {
    void hydrateDonatedBatches().then(() => {
      if (getActiveSachinSession()) {
        loadBatches();
      }
    });
    const unsubscribe = subscribeFirebaseAuth((fbUser) => {
      setCloudUser(fbUser);
      if (fbUser && fbUser.emailVerified) {
        // Automatically push any locally donated batches not yet saved in Cloud
        void autoSyncPendingBundlesToCloud()
          .then((count) => {
            if (count > 0 && getActiveSachinSession()) {
              loadBatches();
            }
          })
          .catch(() => {
            // Retry silently on next online/launch event
          });

        fetchUserPreferencesFromCloud()
          .then((prefs) => {
            if (!prefs) return;
            if (prefs.enrolledBatchIds.length > 0) {
              setEnrolledIds((prev) => {
                const merged = Array.from(new Set([...prev, ...prefs.enrolledBatchIds]));
                saveEnrolledBatchIds(merged);
                return merged;
              });
            }
            if (prefs.theme) {
              setTheme(prefs.theme);
            }
            if (prefs.defaultSpeed) {
              setDefaultSpeed(prefs.defaultSpeed);
              setDefaultPlayerSpeed(prefs.defaultSpeed);
            }
          })
          .catch(() => {
            // Ignore offline read errors on preference sync
          });
      }
    });

    const handleOnline = () => {
      void autoSyncPendingBundlesToCloud()
        .then((count) => {
          if (count > 0 && getActiveSachinSession()) {
            loadBatches();
          }
        })
        .catch(() => {});
    };
    window.addEventListener('online', handleOnline);

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, [loadBatches]);

  // Initial Fetch & refresh whenever Sachin Academy login changes
  useEffect(() => {
    if (!sachinUser) return;
    return loadBatches();
  }, [loadBatches, sachinUser?.userid]);

  // Keyboard shortcuts (only active once authenticated inside portal)
  useEffect(() => {
    if (!sachinUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchModalOpen(false);
        setIsLoginModalOpen(false);
        setIsDonateModalOpen(false);
        setIsAdminModalOpen(false);
        setPdfModal((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sachinUser]);

  const handleEnterFromHomeGate = (session: SachinUserSession, donatedNames?: string[]) => {
    setActiveSachinSession(session);
    setSachinUser(session);
    setCurrentView('batches');
    if (donatedNames && donatedNames.length > 0) {
      void autoSyncPendingBundlesToCloud().catch(() => {});
      showToast(`Welcome, ${session.name}! All batches are unlocked.`);
    } else {
      showToast(`Welcome, ${session.name}! All batches are unlocked.`);
    }
  };

  const handleLoginSuccess = (session: SachinUserSession) => {
    setActiveSachinSession(session);
    setSachinUser(session);
    showToast(`Welcome, ${session.name}! Syncing your Sachin Academy batches...`);
  };

  const handleOpenDonate = (batchId?: string) => {
    setDonatePreselectId(batchId || null);
    setIsDonateModalOpen(true);
  };

  const handleLogout = () => {
    clearActiveSachinSession();
    setSachinUser(null);
    setSelectedBatch(null);
    setSelectedLecture(null);
    setIsSearchModalOpen(false);
    setIsDonateModalOpen(false);
    setCurrentView('batches');
  };

  const enrolledSet = useMemo(() => new Set(enrolledIds), [enrolledIds]);
  const enrolledBatches = useMemo(
    () => batches.filter((b) => enrolledSet.has(b.id)),
    [batches, enrolledSet]
  );

  const dashboardBatch = useMemo(
    () =>
      batches.find((b) => b.id === activeDashboardBatchId) ||
      selectedBatch ||
      enrolledBatches[0] ||
      batches[0] ||
      null,
    [batches, activeDashboardBatchId, selectedBatch, enrolledBatches]
  );

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.course_name.toLowerCase().includes(q) ||
        (b.category && b.category.toLowerCase().includes(q)) ||
        (b.description && b.description.toLowerCase().includes(q))
    );
  }, [batches, searchQuery]);

  // Enrollment actions matching reference
  const persistPrefsToCloudIfConnected = (nextEnrolled: string[], nextSpeed = defaultSpeed, nextTheme = theme) => {
    if (!cloudUser || !cloudUser.emailVerified) return;
    void saveUserPreferencesToCloud({
      enrolledBatchIds: nextEnrolled,
      defaultSpeed: nextSpeed,
      theme: nextTheme,
    }).catch(() => {
      // Keep local state even when offline
    });
  };

  const handleEnroll = (batch: Batch) => {
    if (enrolledSet.has(batch.id)) {
      showToast(`Already enrolled in "${batch.course_name}".`);
      return;
    }
    const next = [...enrolledIds, batch.id];
    setEnrolledIds(next);
    saveEnrolledBatchIds(next);
    persistPrefsToCloudIfConnected(next);
    setActiveDashboardBatchId(batch.id);
    saveSelectedBatchId(batch.id);
    showToast(`Enrolled in "${batch.course_name}".`);
  };

  const handleUnenroll = (batch: Batch) => {
    const next = enrolledIds.filter((id) => id !== batch.id);
    setEnrolledIds(next);
    saveEnrolledBatchIds(next);
    persistPrefsToCloudIfConnected(next);
    showToast(`Unenrolled from "${batch.course_name}".`);
  };

  const handleToggleEnroll = (batch: Batch) => {
    if (enrolledSet.has(batch.id)) handleUnenroll(batch);
    else handleEnroll(batch);
  };

  // Navigation actions
  const handleSelectBatch = (batch: Batch) => {
    setSelectedBatch(batch);
    setActiveDashboardBatchId(batch.id);
    saveSelectedBatchId(batch.id);
    setCurrentView('course');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectLecture = (lecture: Lecture, playlist: Lecture[] = []) => {
    if (!selectedBatch) return;
    setSelectedLecture(lecture);
    if (playlist.length > 0) {
      setCurrentPlaylist(playlist);
    }
    const updatedHistory = recordLectureHistory(
      selectedBatch,
      lecture,
      playlist.length > 0 ? playlist : currentPlaylist
    );
    setHistoryItems(updatedHistory);
    setCurrentView('player');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeHistory = (item: HistoryItem) => {
    const batch = batches.find((b) => b.id === item.batchId) || batches[0];
    if (!batch) return;
    if (item.type === 'lecture' && item.lecture) {
      setSelectedBatch(batch);
      setSelectedLecture(item.lecture);
      setCurrentPlaylist(item.playlist || [item.lecture]);
      setCurrentView('player');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (item.pdfUrl) {
      setPdfModal({
        isOpen: true,
        title: item.title,
        url: item.pdfUrl,
        isEncrypted: item.isPdfEncrypted,
        encryptionKey: item.pdfEncryptionKey,
      });
    } else {
      handleSelectBatch(batch);
    }
  };

  const handleOpenPdf = (title: string, url: string, lecture?: Lecture) => {
    let isEncrypted = lecture?.is_pdf_encrypted;
    let encryptionKey = lecture?.pdf_encryption_key;
    if (lecture && !lecture.pdf_link && lecture.pdf_link2) {
      isEncrypted = lecture.is_pdf2_encrypted;
      encryptionKey = lecture.pdf2_encryption_key;
    }

    if (selectedBatch) {
      const updated = recordNoteHistory(
        selectedBatch,
        title,
        url,
        isEncrypted,
        encryptionKey
      );
      setHistoryItems(updated);
    }
    setPdfModal({
      isOpen: true,
      title,
      url,
      isEncrypted,
      encryptionKey,
    });
  };

  const handleNavigateView = (view: AppView) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateBack = () => {
    if (currentView === 'player' && selectedBatch) {
      setCurrentView('course');
    } else {
      setCurrentView('batches');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Strict Home Page Login Gate: until logged in, user cannot enter inside the portal
  if (!sachinUser) {
    return (
      <>
        <HomeLoginGate
          theme={theme}
          onThemeChange={setTheme}
          onEnterPortal={handleEnterFromHomeGate}
          onSecretAdminTrigger={() => setIsAdminModalOpen(true)}
        />
        <AdminDonorsModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          cloudUser={cloudUser}
          onDataChanged={() => {
            void loadBatches();
          }}
        />
      </>
    );
  }

  // Fullscreen distraction-free Player mode matching reference layout rule!
  if (currentView === 'player' && selectedBatch && selectedLecture) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-background text-foreground">
        <LecturePlayer
          batch={selectedBatch}
          lecture={selectedLecture}
          playlist={currentPlaylist}
          onBack={handleNavigateBack}
          onSelectLecture={(lec) => handleSelectLecture(lec, currentPlaylist)}
          onOpenPdf={handleOpenPdf}
        />
        <PdfModal
          isOpen={pdfModal.isOpen}
          onClose={() => setPdfModal((p) => ({ ...p, isOpen: false }))}
          title={pdfModal.title}
          pdfUrl={pdfModal.url}
          isEncrypted={pdfModal.isEncrypted}
          encryptionKey={pdfModal.encryptionKey}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background text-foreground">
      {/* Persistent Left Sidebar matching reference */}
      <Sidebar
        currentView={currentView}
        isMobileMenuOpen={isMobileMenuOpen}
        onCloseMobileMenu={() => setIsMobileMenuOpen(false)}
        onNavigate={handleNavigateView}
        onOpenSearch={() => setIsSearchModalOpen(true)}
        enrolledCount={enrolledBatches.length}
        sachinUser={sachinUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenDonate={() => handleOpenDonate()}
        onLogout={handleLogout}
        onSecretAdminTrigger={() => setIsAdminModalOpen(true)}
      />

      {/* Right Content Area shifted xl:ml-64 */}
      <div className="flex min-w-0 w-full max-w-full flex-1 flex-col xl:ml-64">
        <TopHeader
          currentView={currentView}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen((v) => !v)}
          onNavigateBack={handleNavigateBack}
          onOpenSearch={() => setIsSearchModalOpen(true)}
          theme={theme}
          onThemeChange={setTheme}
          sachinUser={sachinUser}
          onOpenLogin={() => setIsLoginModalOpen(true)}
          onOpenDonate={() => handleOpenDonate()}
          onLogout={handleLogout}
        />

        <main className="min-w-0 w-full max-w-full flex-1 overflow-x-hidden">
          {/* VIEW 1: BATCHES GRID (matching /study/nexttoppers) */}
          {currentView === 'batches' && (
            <div className="container mx-auto px-4 py-6">
              <BatchSearchHeader
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onSearchSubmit={() => {}}
              />

              {loadingBatches && batches.length === 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <article key={i} className="overflow-hidden rounded-xl border bg-background p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="skeleton-shimmer h-5 w-3/5 rounded" />
                        <div className="skeleton-shimmer h-6 w-12 rounded" />
                      </div>
                      <div className="skeleton-shimmer mt-4 aspect-video w-full rounded-lg" />
                      <div className="mt-4 space-y-3">
                        <div className="skeleton-shimmer h-4 w-2/5 rounded" />
                        <div className="skeleton-shimmer h-4 w-4/5 rounded" />
                        <div className="flex gap-2 pt-1">
                          <div className="skeleton-shimmer h-10 flex-1 rounded-md" />
                          <div className="skeleton-shimmer h-10 flex-1 rounded-md" />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : filteredBatches.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredBatches.map((batch) => (
                    <BatchCard
                      key={batch.id}
                      batch={batch}
                      enrolled={enrolledSet.has(batch.id)}
                      onSelect={handleSelectBatch}
                      onEnroll={handleEnroll}
                      onUnenroll={handleUnenroll}
                      onDonate={(b) => handleOpenDonate(b.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center">
                  <BookOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground/60" />
                  <p className="text-sm text-muted-foreground">No batches found.</p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-3 rounded-md bg-green-400 px-4 py-2 text-xs font-medium text-white hover:bg-green-600 cursor-pointer"
                    >
                      Show All Batches
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: MY BATCHES (matching /study/mybatches) */}
          {currentView === 'mybatches' && (
            <div className="container mx-auto px-4 py-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div>
                  <h1 className="text-lg font-semibold sm:text-xl">My Batches</h1>
                  <p className="text-xs text-muted-foreground">
                    Your enrolled and unlocked batches
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleNavigateView('batches')}
                    className="rounded-md bg-green-400 px-3.5 py-2 text-xs font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                  >
                    Explore More
                  </button>
                </div>
              </div>

              {enrolledBatches.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {enrolledBatches.map((batch) => (
                    <BatchCard
                      key={batch.id}
                      batch={batch}
                      enrolled={true}
                      onSelect={handleSelectBatch}
                      onEnroll={handleEnroll}
                      onUnenroll={handleUnenroll}
                      onDonate={(b) => handleOpenDonate(b.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">
                    You are not enrolled in any batches yet.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleNavigateView('batches')}
                      className="rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                    >
                      Browse Batches
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: STUDY DASHBOARD (matching /study) */}
          {currentView === 'study' && (
            <StudyDashboard
              batches={batches}
              selectedBatch={dashboardBatch}
              enrolledBatches={enrolledBatches}
              recentHistory={historyItems}
              onSelectBatch={handleSelectBatch}
              onSetActiveBatch={(b) => {
                setActiveDashboardBatchId(b.id);
                saveSelectedBatchId(b.id);
                showToast(`Active batch set to "${b.course_name}".`);
              }}
              onNavigate={handleNavigateView}
              onResumeHistory={handleResumeHistory}
            />
          )}

          {/* VIEW 4: HISTORY (matching /history) */}
          {currentView === 'history' && (
            <HistoryView
              items={historyItems}
              onResume={handleResumeHistory}
              onOpenPdf={(t, u, item) =>
                setPdfModal({
                  isOpen: true,
                  title: t,
                  url: u,
                  isEncrypted: item?.isPdfEncrypted ?? item?.lecture?.is_pdf_encrypted,
                  encryptionKey: item?.pdfEncryptionKey ?? item?.lecture?.pdf_encryption_key,
                })
              }
              onClearHistory={() => {
                clearStudyHistory();
                setHistoryItems([]);
                showToast('Watch history cleared.');
              }}
            />
          )}

          {/* VIEW 5: CONTACT & SETTINGS (matching /contact) */}
          {currentView === 'contact' && (
            <ContactSettingsView
              theme={theme}
              onThemeChange={setTheme}
              defaultSpeed={defaultSpeed}
              onSpeedChange={(spd) => {
                setDefaultSpeed(spd);
                setDefaultPlayerSpeed(spd);
                showToast(`Default playback speed set to ${spd === 1 ? 'Normal' : `${spd}x`}.`);
              }}
              onNavigate={handleNavigateView}
              onClearHistory={() => {
                clearStudyHistory();
                setHistoryItems([]);
                showToast('Watch history cleared.');
              }}
              sachinUser={sachinUser}
              onOpenLogin={() => setIsLoginModalOpen(true)}
              onOpenDonate={() => handleOpenDonate()}
              onLogout={handleLogout}
            />
          )}

          {/* VIEW 6: COURSE DETAIL (matching /study/nexttoppers/[courseId]) */}
          {currentView === 'course' && selectedBatch && (
            <CourseView
              batch={selectedBatch}
              enrolled={enrolledSet.has(selectedBatch.id)}
              onToggleEnroll={handleToggleEnroll}
              onSelectLecture={handleSelectLecture}
              onOpenPdf={handleOpenPdf}
              onNotify={showToast}
              onBackToBatches={() => handleNavigateView('batches')}
              sachinUser={sachinUser}
              onOpenLogin={() => setIsLoginModalOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Toast Notification matching sonner */}
      {toastMsg && (
        <div className="nt-popover-enter fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Modals */}
      <PdfModal
        isOpen={pdfModal.isOpen}
        onClose={() => setPdfModal((prev) => ({ ...prev, isOpen: false }))}
        title={pdfModal.title}
        pdfUrl={pdfModal.url}
        isEncrypted={pdfModal.isEncrypted}
        encryptionKey={pdfModal.encryptionKey}
      />

      <GlobalSearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        batches={batches}
        onSelectBatch={handleSelectBatch}
      />

      <SachinLoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={handleLoginSuccess}
      />

      <DonateBatchModal
        isOpen={isDonateModalOpen}
        onClose={() => setIsDonateModalOpen(false)}
        sachinUser={sachinUser}
        cloudUser={cloudUser}
        preselectedBatchId={donatePreselectId}
        onDonatedUpdated={(msg) => {
          loadBatches();
          showToast(msg);
        }}
      />

      <AdminDonorsModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        cloudUser={cloudUser}
        onDataChanged={() => {
          void loadBatches();
        }}
      />
    </div>
  );
}
