import type {
  ContentItem,
  ContentType,
  HistoryItem,
  ThemeMode,
  UserSession,
} from '../types/portal';

export const BRAND_NAME = 'GB STUDY';
export const BRAND_ICON_URL =
  'https://www.gbstudys.cc.cd/assets/aistudio/gb-study-icon_5c58945d.png';
export const TELEGRAM_URL = 'https://t.me/GBFreestudy';

export const DEFAULT_SUBJECT_SVG = '/assets/img/defaultSubject.svg';
export const VIDEO_PLACEHOLDER_SVG = '/assets/img/video-placeholder.svg';
export const PDF_PLACEHOLDER_SVG = '/assets/img/pdf-placeholder.svg';

// Preserve existing localStorage keys so saved batches and login sessions keep working.
export const FAV_STORAGE_KEY = 'studybee_my_fav_batches_v1';
export const SESSION_STORAGE_KEY = 'studybee_user_session_v1';
export const THEME_STORAGE_KEY = 'gb_study_theme_mode_v1';
export const HISTORY_STORAGE_KEY = 'gb_study_history_v1';

export const BATCHES_ENDPOINT = '/batches.php';
export const API_ENDPOINT = '/api.php';
export const AUTH_ENDPOINT = '/auth.php';
export const PDF_ENDPOINT = '/pdf.php';
export const PLAYER_PAGE = '/player.html';

export function emitToast(
  text: string,
  tone: 'info' | 'success' | 'error' = 'info'
): void {
  window.dispatchEvent(
    new CustomEvent('gb-toast', {
      detail: { id: Date.now() + Math.floor(Math.random() * 1000), text, tone },
    })
  );
}

export function isSafeHttpUrl(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'LIGHT' || val === 'DARK' || val === 'SYSTEM') return val;
  } catch {
    // Ignore storage errors
  }
  return 'SYSTEM';
}

export function setStoredTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function loadFavIds(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

export function saveFavIds(ids: string[]): void {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(ids));
    window.dispatchEvent(new Event('batchesUpdated'));
  } catch {
    // Ignore storage errors
  }
}

export function loadUserSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.phone) return null;
    return {
      phone: String(parsed.phone),
      user: String(parsed.user || parsed.phone),
      token: String(parsed.token || ''),
      loggedInAt: Number(parsed.loggedInAt || Date.now()),
    };
  } catch {
    return null;
  }
}

export function saveUserSession(session: UserSession | null): void {
  try {
    if (!session) localStorage.removeItem(SESSION_STORAGE_KEY);
    else localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordHistory(entry: Omit<HistoryItem, 'id' | 'watchedAt'>): void {
  try {
    const id = `${entry.type}-${entry.courseId}-${entry.contentId}`;
    const existing = loadHistory().filter((item) => item.id !== id);
    const next: HistoryItem[] = [
      { ...entry, id, watchedAt: Date.now() },
      ...existing,
    ].slice(0, 60);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event('historyUpdated'));
  } catch {
    // Ignore storage errors
  }
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    window.dispatchEvent(new Event('historyUpdated'));
  } catch {
    // Ignore storage errors
  }
}

export function formatWatchedAt(ts: number): string {
  if (!ts) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function detectType(item: ContentItem, nodeView: string): ContentType {
  const t = String(item.material_type || '').toUpperCase().trim();
  if (t.includes('LIVE')) return 'LIVE';
  if (
    t === 'SUBJECT' ||
    (nodeView === 'subjects' && !t) ||
    (item.subjectid !== undefined && String(item.subjectid).trim() !== '' && !t)
  ) {
    return 'SUBJECT';
  }
  if (
    t === 'TOPIC' ||
    (nodeView === 'topics' && !t) ||
    (item.topicid !== undefined && String(item.topicid).trim() !== '' && !t)
  ) {
    return 'TOPIC';
  }
  if (t.includes('FOLDER') || t === 'DIR' || t === 'CONCEPT' || t === 'SECTION') {
    return 'FOLDER';
  }
  if (t.includes('PDF') || t.includes('DOCUMENT') || t.includes('NOTE')) {
    return 'PDF';
  }
  if (t.includes('VIDEO') || t.includes('CLASS') || t.includes('LECTURE')) {
    return 'VIDEO';
  }
  if (
    t.includes('IMAGE') ||
    t.includes('IMG') ||
    t.includes('PHOTO') ||
    t.includes('BANNER') ||
    t.includes('NOTICE')
  ) {
    return 'IMAGE';
  }

  const directUrl = String(item.url || item.file_link || '').trim();
  if (/\.pdf(\?|$)/i.test(directUrl) || item.pdf_link || item.pdf_link2) {
    return 'PDF';
  }
  if (
    /\.(m3u8|mpd|mp4|mkv|webm)(\?|$)/i.test(directUrl) ||
    (Array.isArray(item.download_links) && item.download_links.length > 0)
  ) {
    return 'VIDEO';
  }
  if (/\.(jpe?g|png|webp|gif|bmp)(\?|$)/i.test(directUrl)) {
    return 'IMAGE';
  }
  return 'FOLDER';
}

export function extractPdfUrl(item: ContentItem): string {
  const candidates = [
    item.pdf_link,
    item.pdf_link2,
    item.pdf_summary_link,
    item.url,
    item.file_link,
    item.download_link,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim() !== '') return c.trim();
  }
  return '';
}

export function extractVideoAttachmentPdf(item: ContentItem): string {
  const candidates = [item.pdf_link, item.pdf_link2, item.pdf_summary_link];
  for (const c of candidates) {
    const s = typeof c === 'string' ? c.trim() : '';
    if (
      s &&
      s !== String(item.url || '').trim() &&
      s !== String(item.file_link || '').trim()
    ) {
      return s;
    }
  }
  return '';
}

export function extractThumbUrl(item: ContentItem): string {
  const candidates = [
    item.thumbnail,
    item.subject_logo,
    item.topic_logo,
    item.image,
    item.cover,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && isSafeHttpUrl(c)) return c.trim();
  }
  return '';
}

export function formatShortDuration(durStr?: string | number): string {
  if (!durStr) return '';
  const s = String(durStr).trim();
  if (/^\d+$/.test(s)) {
    const total = Number(s);
    const hh = Math.floor(total / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;
    if (hh > 0) {
      return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    }
    return `${mm}:${String(ss).padStart(2, '0')}`;
  }
  return s;
}

export function buildPdfProxyUrl(rawPdfUrl: string): string {
  return `${PDF_ENDPOINT}?url=${encodeURIComponent(rawPdfUrl)}`;
}

export function buildPlayerUrl(courseId: string, videoId: string): string {
  return `${PLAYER_PAGE}?course_id=${encodeURIComponent(courseId)}&video_id=${encodeURIComponent(videoId)}`;
}

export function getItemTitle(
  item: ContentItem,
  fallbackType: ContentType,
  id: string
): string {
  return String(
    item.title ||
      item.Title ||
      item.subject_name ||
      item.topic_name ||
      `${fallbackType} ${id}`
  );
}
