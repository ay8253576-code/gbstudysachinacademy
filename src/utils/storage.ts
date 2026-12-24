import { Batch, HistoryItem, Lecture, ThemeMode } from '../types';

const ENROLLED_KEY = 'gb_enrolled_batches';
const HISTORY_KEY = 'gb_study_history';
const SELECTED_BATCH_KEY = 'gb_selected_batch';
const THEME_KEY = 'USER_THEME';
const DEFAULT_SPEED_KEY = 'gb_player_speed';

export function getStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'LIGHT' || val === 'DARK' || val === 'SYSTEM') return val;
  } catch {
    // ignore storage errors
  }
  return 'SYSTEM';
}

export function applyTheme(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
    const root = document.documentElement;
    if (mode === 'DARK') {
      root.classList.add('dark');
    } else if (mode === 'LIGHT') {
      root.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    }
  } catch {
    // ignore
  }
}

export function getEnrolledBatchIds(): string[] {
  try {
    const raw = localStorage.getItem(ENROLLED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveEnrolledBatchIds(ids: string[]): void {
  try {
    localStorage.setItem(ENROLLED_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getSelectedBatchId(): string | null {
  try {
    return localStorage.getItem(SELECTED_BATCH_KEY);
  } catch {
    return null;
  }
}

export function saveSelectedBatchId(batchId: string): void {
  try {
    localStorage.setItem(SELECTED_BATCH_KEY, batchId);
  } catch {
    // ignore
  }
}

export function getStudyHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordLectureHistory(batch: Batch, lecture: Lecture, playlist: Lecture[] = []): HistoryItem[] {
  const existing = getStudyHistory();
  const pdfUrl =
    lecture.pdf_link ||
    lecture.pdf_link2 ||
    (lecture.material_type?.toUpperCase() === 'PDF' ? lecture.file_link : undefined);
  const usePdf2 = Boolean(!lecture.pdf_link && lecture.pdf_link2);
  const item: HistoryItem = {
    id: `lec-${lecture.id}`,
    type: 'lecture',
    title: lecture.Title || 'Video Lecture',
    batchId: batch.id,
    batchName: batch.course_name,
    thumbnail: lecture.thumbnail || batch.course_thumbnail,
    watchedAt: Date.now(),
    lecture,
    playlist: playlist.slice(0, 40),
    pdfUrl,
    isPdfEncrypted: usePdf2 ? lecture.is_pdf2_encrypted : lecture.is_pdf_encrypted,
    pdfEncryptionKey: usePdf2 ? lecture.pdf2_encryption_key : lecture.pdf_encryption_key,
  };
  const updated = [item, ...existing.filter((h) => h.id !== item.id)].slice(0, 40);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function recordNoteHistory(
  batch: Batch,
  title: string,
  pdfUrl: string,
  isPdfEncrypted?: boolean | string | number,
  pdfEncryptionKey?: string
): HistoryItem[] {
  const existing = getStudyHistory();
  const item: HistoryItem = {
    id: `note-${batch.id}-${title.slice(0, 32)}`,
    type: 'note',
    title: title || 'Study Note',
    batchId: batch.id,
    batchName: batch.course_name,
    watchedAt: Date.now(),
    pdfUrl,
    isPdfEncrypted,
    pdfEncryptionKey,
  };
  const updated = [item, ...existing.filter((h) => h.id !== item.id)].slice(0, 40);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function clearStudyHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}

export function getDefaultPlayerSpeed(): number {
  try {
    const raw = parseFloat(localStorage.getItem(DEFAULT_SPEED_KEY) || '1');
    return Number.isFinite(raw) ? raw : 1;
  } catch {
    return 1;
  }
}

export function setDefaultPlayerSpeed(speed: number): void {
  try {
    localStorage.setItem(DEFAULT_SPEED_KEY, String(speed));
  } catch {
    // ignore
  }
}
