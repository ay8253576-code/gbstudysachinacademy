import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Batch, HistoryItem, UserSession } from './types/portal';
import {
  BATCHES_ENDPOINT,
  BRAND_NAME,
  clearHistory,
  emitToast,
  loadFavIds,
  loadHistory,
  loadUserSession,
  saveFavIds,
  saveUserSession,
} from './utils/portal';
import { LayoutShell } from './components/LayoutShell';
import { BatchesPage } from './components/BatchesPage';
import { MyBatchesPage } from './components/MyBatchesPage';
import { HistoryPage } from './components/HistoryPage';
import { ContactPage } from './components/ContactPage';
import { CourseDetailPage } from './components/CourseDetailPage';
import { AuthModal } from './components/AuthModal';
import { LoginPage } from './components/LoginPage';
import { ImageLightboxModal, PdfViewerModal } from './components/MediaModals';

function parseRoute(): { path: string; courseId: string | null } {
  const pathname = window.location.pathname || '/';
  const params = new URLSearchParams(window.location.search);
  const queryCourse = params.get('course_id');
  if (queryCourse && /^\d+$/.test(queryCourse)) {
    return { path: `/content.html?course_id=${queryCourse}`, courseId: queryCourse };
  }
  const match = pathname.match(/^\/batch\/(\d+)\/?$/);
  if (match) {
    return { path: `/batch/${match[1]}`, courseId: match[1] };
  }
  if (pathname === '/mybatches') return { path: '/mybatches', courseId: null };
  if (pathname === '/history') return { path: '/history', courseId: null };
  if (pathname === '/contact') return { path: '/contact', courseId: null };
  return { path: '/', courseId: null };
}

function sortBatchesNewestFirst(list: Batch[]): Batch[] {
  return [...list].sort((a, b) => {
    const aOld = /\bold\b/i.test(a.title) ? 1 : 0;
    const bOld = /\bold\b/i.test(b.title) ? 1 : 0;
    if (aOld !== bOld) return aOld - bOld;

    const aYearMatch = a.title.match(/\b(20\d{2})\b/);
    const bYearMatch = b.title.match(/\b(20\d{2})\b/);
    const aYear = aYearMatch ? Number(aYearMatch[1]) : 0;
    const bYear = bYearMatch ? Number(bYearMatch[1]) : 0;
    if (aYear !== bYear) return bYear - aYear;

    const aId = Number(a.course_id) || 0;
    const bId = Number(b.course_id) || 0;
    return bId - aId;
  });
}

export default function App() {
  const [route, setRoute] = useState<{ path: string; courseId: string | null }>(
    () => parseRoute()
  );

  const [batches, setBatches] = useState<Batch[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);

  const [favIds, setFavIds] = useState<string[]>(() => loadFavIds());
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>(() => loadHistory());
  const [session, setSession] = useState<UserSession | null>(() => loadUserSession());

  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const [pdfPreview, setPdfPreview] = useState<{ url: string; title: string } | null>(
    null
  );
  const [imagePreview, setImagePreview] = useState<{
    url: string;
    title: string;
    date?: string;
  } | null>(null);

  const enrolledIds = useMemo(() => new Set(favIds), [favIds]);

  const navigate = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    const parsed = parseRoute();
    setRoute(parsed);
    if (!parsed.courseId) {
      document.title = BRAND_NAME;
    }
    window.scrollTo({ top: 0 });
  }, []);

  const fetchBatches = useCallback(async () => {
    setLoadingBatches(true);
    setBatchesError(null);
    try {
      const res = await fetch(BATCHES_ENDPOINT, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || data.status === false) {
        throw new Error(data.message || `HTTP ${res.status}`);
      }
      const list = Array.isArray(data.batches)
        ? data.batches
        : Array.isArray(data.data)
          ? data.data
          : [];
      const normalized: Batch[] = list.map((item: Record<string, unknown>) => ({
        course_id: String(item.course_id ?? item.id ?? ''),
        title: String(item.title ?? item.course_name ?? 'Untitled Batch'),
        thumbnail: String(item.thumbnail ?? ''),
      }));
      setBatches(sortBatchesNewestFirst(normalized));
    } catch (err) {
      setBatchesError(
        err instanceof Error ? err.message : 'Unable to load batches.'
      );
    } finally {
      setLoadingBatches(false);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    void fetchBatches();
  }, [fetchBatches, session]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoute();
      setRoute(parsed);
      if (!parsed.courseId) document.title = BRAND_NAME;
    };
    const onBatchesSync = () => setFavIds(loadFavIds());
    const onHistorySync = () => setHistoryItems(loadHistory());

    window.addEventListener('popstate', onPopState);
    window.addEventListener('batchesUpdated', onBatchesSync);
    window.addEventListener('historyUpdated', onHistorySync);
    window.addEventListener('storage', onBatchesSync);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('batchesUpdated', onBatchesSync);
      window.removeEventListener('historyUpdated', onHistorySync);
      window.removeEventListener('storage', onBatchesSync);
    };
  }, []);

  const handleEnroll = useCallback((batch: Batch) => {
    setFavIds((prev) => {
      if (prev.includes(batch.course_id)) return prev;
      const next = [...prev, batch.course_id];
      saveFavIds(next);
      return next;
    });
    emitToast(`You've successfully enrolled in "${batch.title}".`, 'success');
  }, []);

  const handleUnenroll = useCallback((batch: Batch) => {
    setFavIds((prev) => {
      const next = prev.filter((id) => id !== batch.course_id);
      saveFavIds(next);
      return next;
    });
    emitToast(`You have been unenrolled from "${batch.title}".`, 'info');
  }, []);

  const openCourseById = useCallback(
    (courseId: string) => {
      navigate(`/content.html?course_id=${encodeURIComponent(courseId)}`);
    },
    [navigate]
  );

  const handleLoginSuccess = useCallback((newSession: UserSession) => {
    setSession(newSession);
    saveUserSession(newSession);
    emitToast('OTP Verified! Welcome to GB STUDY', 'success');
  }, []);

  const handleLogout = useCallback(() => {
    setSession(null);
    saveUserSession(null);
    setAccountModalOpen(false);
    setPdfPreview(null);
    setImagePreview(null);
    if (window.location.pathname !== '/' || window.location.search !== '') {
      window.history.pushState({}, '', '/');
    }
    setRoute({ path: '/', courseId: null });
    document.title = BRAND_NAME;
  }, []);

  // Hard login gate: user cannot enter any section until OTP login succeeds.
  if (!session) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  const activeBatchObj = route.courseId
    ? batches.find((b) => b.course_id === route.courseId) || null
    : null;

  return (
    <LayoutShell
      currentPath={route.path}
      showBack={route.path !== '/'}
      session={session}
      onNavigate={navigate}
      onBack={() => navigate('/')}
      onOpenAuth={() => setAccountModalOpen(true)}
    >
      {route.courseId ? (
        <CourseDetailPage
          courseId={route.courseId}
          initialBatch={activeBatchObj}
          onOpenPdf={setPdfPreview}
          onOpenImage={setImagePreview}
        />
      ) : route.path === '/mybatches' ? (
        <MyBatchesPage
          batches={batches}
          enrolledIds={enrolledIds}
          onExploreBatches={() => navigate('/')}
          onOpenCourse={(b) => openCourseById(b.course_id)}
          onUnenroll={handleUnenroll}
        />
      ) : route.path === '/history' ? (
        <HistoryPage
          items={historyItems}
          onClear={() => {
            clearHistory();
            emitToast('History cleared', 'info');
          }}
          onOpenCourse={openCourseById}
          onOpenPdf={setPdfPreview}
        />
      ) : route.path === '/contact' ? (
        <ContactPage onNavigate={navigate} />
      ) : (
        <BatchesPage
          batches={batches}
          loading={loadingBatches}
          error={batchesError}
          enrolledIds={enrolledIds}
          onRetry={() => void fetchBatches()}
          onOpenCourse={(b) => openCourseById(b.course_id)}
          onEnroll={handleEnroll}
          onUnenroll={handleUnenroll}
        />
      )}

      <AuthModal
        open={accountModalOpen}
        fromStudyGate={false}
        session={session}
        onClose={() => setAccountModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        onLogout={handleLogout}
      />

      <PdfViewerModal pdf={pdfPreview} onClose={() => setPdfPreview(null)} />
      <ImageLightboxModal
        image={imagePreview}
        onClose={() => setImagePreview(null)}
      />
    </LayoutShell>
  );
}
