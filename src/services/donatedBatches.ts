import {
  Batch,
  DonatedBatchBundle,
  DownloadLink,
  EncryptedLink,
  Lecture,
  LivestreamLink,
  LiveUpcomingVideo,
  SachinUserSession,
  Subject,
  Topic,
} from '../types';
import {
  fetchAppFreeContent,
  fetchAppLiveUpcoming,
  fetchAppSubjects,
  fetchAppTopics,
  fetchAppVideoDetails,
  fetchAppVideos,
} from './sachinAuth';
import { decryptUrl, extractPdfUrl, isSafeHttpUrl } from '../utils/crypto';
import { idbDeleteBundle, idbGetAllBundles, idbPutBundle } from './donatedIdb';
import {
  CloudBatchMeta,
  deleteCloudDonatedBatch,
  fetchCloudDonatedBatchBundle,
  fetchCloudDonatedBatchSummaries,
  saveDonatedBatchToCloud,
} from './donatedCloud';
import { auth } from './firebase';

const FREE_DEMO_SUBJECT_ID = '__FREE_DEMO__';
const FREE_DEMO_TOPIC_ID = '__FREE_DEMO_TOPIC__';

// Synchronous in-memory cache hydrated from IndexedDB + Firestore cloud metadata
let bundleCache: DonatedBatchBundle[] = [];
let cloudMetaCache: CloudBatchMeta[] = [];
let cloudSyncedIds = new Set<string>();
let idbHydrated = false;
let hydratePromise: Promise<void> | null = null;
const cloudLoadInFlight = new Map<string, Promise<DonatedBatchBundle | null>>();

export function getTopicKey(subjectId: string, topicId: string): string {
  return `${subjectId}::${topicId}`;
}

function safeStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).trim().slice(0, maxLen);
}

function safeHttp(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const decrypted = decryptUrl(raw.trim());
  return isSafeHttpUrl(decrypted) ? decrypted : undefined;
}

function safePdfHttp(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const extracted = extractPdfUrl(raw.trim());
  return isSafeHttpUrl(extracted) ? extracted : undefined;
}

function sanitizeDownloadLinks(links?: DownloadLink[]): DownloadLink[] | undefined {
  if (!Array.isArray(links) || links.length === 0) return undefined;
  const out: DownloadLink[] = [];
  for (const dl of links) {
    if (!dl || typeof dl !== 'object') continue;
    const path = safeHttp(dl.path);
    const backup_url = safeHttp(dl.backup_url);
    const backup_url2 = safeHttp(dl.backup_url2);
    if (path || backup_url || backup_url2) {
      out.push({
        ...(path ? { path } : {}),
        ...(backup_url ? { backup_url } : {}),
        ...(backup_url2 ? { backup_url2 } : {}),
        ...(dl.quality ? { quality: safeStr(dl.quality, 40) } : {}),
        ...(dl.bitrate ? { bitrate: safeStr(dl.bitrate, 40) } : {}),
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeEncryptedLinks(links?: EncryptedLink[]): EncryptedLink[] | undefined {
  if (!Array.isArray(links) || links.length === 0) return undefined;
  const out: EncryptedLink[] = [];
  for (const el of links) {
    if (!el || typeof el !== 'object') continue;
    const path = safeHttp(el.path);
    if (path) {
      out.push({
        path,
        ...(el.quality ? { quality: safeStr(el.quality, 40) } : {}),
        ...(el.bitrate ? { bitrate: safeStr(el.bitrate, 40) } : {}),
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeLivestreamLinks(links?: LivestreamLink[]): LivestreamLink[] | undefined {
  if (!Array.isArray(links) || links.length === 0) return undefined;
  const out: LivestreamLink[] = [];
  for (const ls of links) {
    if (!ls || typeof ls !== 'object') continue;
    const path = safeHttp(ls.path);
    if (path) {
      out.push({
        path,
        ...(ls.quality ? { quality: safeStr(ls.quality, 40) } : {}),
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeLectureForDonation(
  lecture: Lecture,
  detailed?: Lecture | null
): Lecture {
  const src = detailed ? { ...lecture, ...detailed } : lecture;
  const dl = sanitizeDownloadLinks(src.download_links || lecture.download_links);
  const el = sanitizeEncryptedLinks(src.encrypted_links || lecture.encrypted_links);
  const ls = sanitizeLivestreamLinks(src.livestream_links || lecture.livestream_links);

  const file_link = safeHttp(src.file_link || lecture.file_link);
  const download_link = safeHttp(src.download_link || lecture.download_link);
  const video_player_url = safeHttp(src.video_player_url || lecture.video_player_url);
  const video_player_lower_url = safeHttp(
    src.video_player_lower_url || lecture.video_player_lower_url
  );
  const download_url_higher_version = safeHttp(
    src.download_url_higher_version || lecture.download_url_higher_version
  );
  const download_url_lower_version = safeHttp(
    src.download_url_lower_version || lecture.download_url_lower_version
  );

  const pdf_link = safePdfHttp(src.pdf_link || lecture.pdf_link);
  const pdf_link2 = safePdfHttp(src.pdf_link2 || lecture.pdf_link2);
  const thumbRaw = src.thumbnail || lecture.thumbnail;
  const thumbnail =
    typeof thumbRaw === 'string' && isSafeHttpUrl(thumbRaw) ? thumbRaw.trim() : undefined;

  return {
    id: safeStr(src.id || lecture.id, 120) || String(Date.now()),
    Title: safeStr(src.Title || lecture.Title || 'Video Lecture', 260),
    ...(src.material_type ? { material_type: safeStr(src.material_type, 60) } : {}),
    ...(file_link ? { file_link } : {}),
    ...(download_link ? { download_link } : {}),
    ...(dl ? { download_links: dl } : {}),
    ...(el ? { encrypted_links: el } : {}),
    ...(ls ? { livestream_links: ls } : {}),
    ...(video_player_url ? { video_player_url } : {}),
    ...(video_player_lower_url ? { video_player_lower_url } : {}),
    ...(download_url_higher_version ? { download_url_higher_version } : {}),
    ...(download_url_lower_version ? { download_url_lower_version } : {}),
    ...(pdf_link ? { pdf_link } : {}),
    ...(pdf_link2 ? { pdf_link2 } : {}),
    ...(src.is_pdf_encrypted !== undefined ? { is_pdf_encrypted: src.is_pdf_encrypted } : {}),
    ...(src.pdf_encryption_key ? { pdf_encryption_key: safeStr(src.pdf_encryption_key, 240) } : {}),
    ...(src.pdf_encryption_version !== undefined
      ? { pdf_encryption_version: src.pdf_encryption_version }
      : {}),
    ...(src.is_pdf2_encrypted !== undefined ? { is_pdf2_encrypted: src.is_pdf2_encrypted } : {}),
    ...(src.pdf2_encryption_key ? { pdf2_encryption_key: safeStr(src.pdf2_encryption_key, 240) } : {}),
    ...(src.duration !== undefined ? { duration: src.duration } : {}),
    ...(src.topic_name ? { topic_name: safeStr(src.topic_name, 160) } : {}),
    ...(src.subject_name ? { subject_name: safeStr(src.subject_name, 160) } : {}),
    ...(src.is_live !== undefined ? { is_live: Boolean(src.is_live) } : {}),
    ...(src.date_and_time ? { date_and_time: safeStr(src.date_and_time, 120) } : {}),
    ...(src.faculty_name ? { faculty_name: safeStr(src.faculty_name, 120) } : {}),
    ...(thumbnail ? { thumbnail } : {}),
    fromSachinApp: true,
  };
}

function hasAnyVideoStream(lec: Lecture): boolean {
  return Boolean(
    (Array.isArray(lec.download_links) && lec.download_links.length > 0) ||
      (Array.isArray(lec.encrypted_links) && lec.encrypted_links.length > 0) ||
      (Array.isArray(lec.livestream_links) && lec.livestream_links.length > 0) ||
      lec.file_link ||
      lec.download_link ||
      lec.video_player_url ||
      lec.download_url_higher_version
  );
}

/**
 * Hydrates donated batch bundles from IndexedDB (and migrates legacy localStorage)
 * and fetches permanent cloud donated batch metadata from Firestore.
 */
export async function hydrateDonatedBatches(): Promise<void> {
  if (!hydratePromise) {
    hydratePromise = (async () => {
      try {
        const localBundles = await idbGetAllBundles();
        bundleCache = localBundles;
        idbHydrated = true;
      } catch {
        idbHydrated = true;
      }

      try {
        const cloudMetas = await fetchCloudDonatedBatchSummaries();
        cloudMetaCache = cloudMetas;
        cloudSyncedIds = new Set(cloudMetas.map((m) => String(m.batch.id)));
      } catch {
        // Offline or unreachable — keep local IndexedDB bundles available
      }
    })();
  }
  await hydratePromise;
}

export async function refreshCloudDonatedMetadata(): Promise<CloudBatchMeta[]> {
  try {
    const cloudMetas = await fetchCloudDonatedBatchSummaries();
    cloudMetaCache = cloudMetas;
    cloudSyncedIds = new Set(cloudMetas.map((m) => String(m.batch.id)));
    return cloudMetas;
  } catch {
    return cloudMetaCache;
  }
}

export function isBatchSavedInCloud(courseId: string): boolean {
  return cloudSyncedIds.has(String(courseId));
}

export function getCloudDonatedBatchesMeta(): CloudBatchMeta[] {
  return [...cloudMetaCache];
}

export function getDonatedBatchBundles(): DonatedBatchBundle[] {
  return [...bundleCache];
}

export function getDonatedBatchBundle(courseId: string): DonatedBatchBundle | null {
  const idStr = String(courseId);
  return bundleCache.find((b) => String(b.batch.id) === idStr) || null;
}

export async function ensureDonatedBatchLoaded(courseId: string): Promise<DonatedBatchBundle | null> {
  const idStr = String(courseId);
  if (!idbHydrated) {
    await hydrateDonatedBatches();
  }
  const existing = getDonatedBatchBundle(idStr);
  if (existing) return existing;

  const hasCloudMeta = cloudMetaCache.some((m) => String(m.batch.id) === idStr);
  if (!hasCloudMeta) {
    return null;
  }

  const inFlight = cloudLoadInFlight.get(idStr);
  if (inFlight) return inFlight;

  const promise = (async () => {
    try {
      const cloudBundle = await fetchCloudDonatedBatchBundle(idStr);
      if (cloudBundle) {
        const filtered = bundleCache.filter((b) => String(b.batch.id) !== idStr);
        bundleCache = [cloudBundle, ...filtered];
        await idbPutBundle(cloudBundle);
      }
      return cloudBundle;
    } catch {
      return null;
    } finally {
      cloudLoadInFlight.delete(idStr);
    }
  })();

  cloudLoadInFlight.set(idStr, promise);
  return promise;
}

export function isBatchDonated(courseId: string): boolean {
  const idStr = String(courseId);
  return (
    Boolean(getDonatedBatchBundle(idStr)) ||
    cloudMetaCache.some((m) => String(m.batch.id) === idStr)
  );
}

export async function syncLocalBundleToCloud(
  courseId: string,
  onProgress?: (stage: string) => void
): Promise<{ saved: boolean; ownerMismatch?: boolean; error?: string }> {
  const bundle = getDonatedBatchBundle(courseId);
  if (!bundle) {
    return { saved: false, error: 'Donated batch not found locally.' };
  }
  const res = await saveDonatedBatchToCloud(bundle, onProgress);
  if (res.saved) {
    cloudSyncedIds.add(String(bundle.batch.id));
    await refreshCloudDonatedMetadata();
  }
  return res;
}

let autoSyncRunning = false;

/**
 * Automatically uploads any locally stored (IndexedDB) donated batches that are
 * not yet saved in Firestore whenever a verified Google Cloud session is active.
 */
export async function autoSyncPendingBundlesToCloud(): Promise<number> {
  if (autoSyncRunning) return 0;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return 0;

  autoSyncRunning = true;
  let uploadedCount = 0;
  try {
    await hydrateDonatedBatches();
    await refreshCloudDonatedMetadata();

    const pending = bundleCache.filter(
      (bundle) => !cloudSyncedIds.has(String(bundle.batch.id))
    );
    if (pending.length === 0) return 0;

    for (const bundle of pending) {
      try {
        const res = await saveDonatedBatchToCloud(bundle);
        if (res.saved) {
          cloudSyncedIds.add(String(bundle.batch.id));
          uploadedCount += 1;
        }
      } catch {
        // Keep unsynced locally and retry automatically on next trigger/online event
      }
    }

    if (uploadedCount > 0) {
      await refreshCloudDonatedMetadata();
    }
    return uploadedCount;
  } finally {
    autoSyncRunning = false;
  }
}

export function removeDonatedBatch(courseId: string): DonatedBatchBundle[] {
  const idStr = String(courseId);
  const filtered = bundleCache.filter((b) => String(b.batch.id) !== idStr);
  bundleCache = filtered;
  void idbDeleteBundle(idStr);
  if (auth.currentUser && cloudSyncedIds.has(idStr)) {
    void deleteCloudDonatedBatch(idStr)
      .then(() => {
        cloudSyncedIds.delete(idStr);
        cloudMetaCache = cloudMetaCache.filter((m) => String(m.batch.id) !== idStr);
      })
      .catch(() => {
        // Keep local deletion even if cloud deletion is blocked for non-owner
      });
  }
  return filtered;
}

export function upsertDonatedBatchBundle(bundle: DonatedBatchBundle): DonatedBatchBundle[] {
  const existing = bundleCache.filter(
    (b) => String(b.batch.id) !== String(bundle.batch.id)
  );
  const next = [bundle, ...existing];
  bundleCache = next;
  void idbPutBundle(bundle);
  return next;
}

export interface DonateProgressInfo {
  stage: string;
  percent: number;
}

export async function extractAndDonateBatch(
  batch: Batch,
  session: SachinUserSession,
  donorLabelInput?: string,
  onProgress?: (info: DonateProgressInfo) => void
): Promise<DonatedBatchBundle> {
  if (!session?.token || !session?.userid) {
    throw new Error('Please sign in with your Sachin Academy account first.');
  }

  // Strip personal details — keep only safe non-identifying display alias
  const rawAlias = (donorLabelInput || '').trim();
  const firstWord = (session.name || 'Student').trim().split(/\s+/)[0] || 'Student';
  const donorLabel = rawAlias
    ? safeStr(rawAlias, 40)
    : safeStr(`${firstWord} (Verified Donor)`, 40);
  const donatedAt = Date.now();

  onProgress?.({ stage: `Loading subjects for ${batch.course_name}...`, percent: 10 });

  const [{ subjects: appSubjects }, freeContent] = await Promise.all([
    fetchAppSubjects(batch.id, session),
    fetchAppFreeContent(batch.id),
  ]);

  const subjects: Subject[] = [...appSubjects].map((s) => ({
    subjectid: safeStr(s.subjectid, 80),
    subject_name: safeStr(s.subject_name, 160),
    subject_logo: isSafeHttpUrl(s.subject_logo) ? s.subject_logo : '',
    sortingparam: s.sortingparam,
    is_paid: s.is_paid,
  }));

  const topicsBySubject: Record<string, Topic[]> = {};
  const lecturesByTopic: Record<string, Lecture[]> = {};

  if (freeContent.length > 0) {
    subjects.unshift({
      subjectid: FREE_DEMO_SUBJECT_ID,
      subject_name: `Free Demo Classes & Notes (${freeContent.length})`,
      subject_logo: '',
      sortingparam: -999,
      is_paid: '0',
    });
    topicsBySubject[FREE_DEMO_SUBJECT_ID] = [
      {
        topicid: FREE_DEMO_TOPIC_ID,
        topic_name: 'Free Demo Lectures & Notes',
        sortingparam: 0,
      },
    ];
    lecturesByTopic[getTopicKey(FREE_DEMO_SUBJECT_ID, FREE_DEMO_TOPIC_ID)] = freeContent.map((l) =>
      sanitizeLectureForDonation(l)
    );
  }

  const paidSubjects = subjects.filter((s) => s.subjectid !== FREE_DEMO_SUBJECT_ID);
  const totalSubs = Math.max(1, paidSubjects.length);

  for (let i = 0; i < paidSubjects.length; i++) {
    const sub = paidSubjects[i];
    const basePct = 15 + Math.round((i / totalSubs) * 70);
    onProgress?.({
      stage: `Syncing ${sub.subject_name} (${i + 1}/${paidSubjects.length})...`,
      percent: basePct,
    });

    const rawTopics = await fetchAppTopics(batch.id, sub.subjectid, session);
    const cleanTopics: Topic[] = rawTopics.map((t) => ({
      topicid: safeStr(t.topicid, 80),
      topic_name: safeStr(t.topic_name, 200),
      topic_logo: isSafeHttpUrl(t.topic_logo) ? t.topic_logo : undefined,
      sortingparam: t.sortingparam,
    }));
    topicsBySubject[sub.subjectid] = cleanTopics;

    // Fetch lectures in small chunks of 3 topics to stay gentle on upstream
    for (let tIdx = 0; tIdx < cleanTopics.length; tIdx += 3) {
      const chunk = cleanTopics.slice(tIdx, tIdx + 3);
      await Promise.all(
        chunk.map(async (topic) => {
          const rawLectures = await fetchAppVideos(batch.id, sub.subjectid, topic.topicid, session);
          const resolvedLectures: Lecture[] = [];

          // Enrich video details in batches of 4 when stream links aren't embedded directly
          for (let lIdx = 0; lIdx < rawLectures.length; lIdx += 4) {
            const lecSlice = rawLectures.slice(lIdx, lIdx + 4);
            const enrichedSlice = await Promise.all(
              lecSlice.map(async (lec) => {
                if (hasAnyVideoStream(lec)) {
                  return sanitizeLectureForDonation(lec);
                }
                const detailed = await fetchAppVideoDetails(batch.id, lec.id, session);
                return sanitizeLectureForDonation(lec, detailed);
              })
            );
            resolvedLectures.push(...enrichedSlice);
          }

          lecturesByTopic[getTopicKey(sub.subjectid, topic.topicid)] = resolvedLectures;
        })
      );
    }
  }

  onProgress?.({ stage: 'Checking live & upcoming classes...', percent: 90 });
  const liveRaw = await fetchAppLiveUpcoming(batch.id, session);
  const liveVideos: LiveUpcomingVideo[] = liveRaw.map((lv) => ({
    ...sanitizeLectureForDonation(lv),
    ...(lv.title ? { title: safeStr(lv.title, 260) } : {}),
  }));

  let lectureCount = 0;
  let noteCount = 0;
  for (const list of Object.values(lecturesByTopic)) {
    lectureCount += list.length;
    for (const lec of list) {
      if (lec.pdf_link || lec.pdf_link2) noteCount++;
    }
  }

  const sanitizedBatch: Batch = {
    id: safeStr(batch.id, 80),
    course_name: safeStr(batch.course_name, 240),
    course_thumbnail: isSafeHttpUrl(batch.course_thumbnail) ? batch.course_thumbnail : '',
    category: batch.category ? safeStr(batch.category, 80) : undefined,
    description: batch.description ? safeStr(batch.description, 400) : undefined,
    faculty: batch.faculty ? safeStr(batch.faculty, 120) : undefined,
    language: batch.language ? safeStr(batch.language, 80) : undefined,
    startDate: batch.startDate ? safeStr(batch.startDate, 80) : undefined,
    endDate: batch.endDate ? safeStr(batch.endDate, 80) : undefined,
    isPurchased: true,
    isDonated: true,
    isArchived: false,
    donatedBy: donorLabel,
    donatedAt,
    source: 'donated',
  };

  const bundle: DonatedBatchBundle = {
    batch: sanitizedBatch,
    subjects,
    topicsBySubject,
    lecturesByTopic,
    liveVideos,
    donatedAt,
    donorLabel,
    lectureCount,
    noteCount,
  };

  onProgress?.({ stage: 'Saving donated batch permanently...', percent: 94 });
  const existing = bundleCache.filter(
    (b) => String(b.batch.id) !== String(bundle.batch.id)
  );
  bundleCache = [bundle, ...existing];
  await idbPutBundle(bundle);

  if (auth.currentUser && auth.currentUser.emailVerified) {
    try {
      onProgress?.({ stage: 'Syncing batch to Cloud database...', percent: 96 });
      const res = await saveDonatedBatchToCloud(bundle, (stage) => {
        onProgress?.({ stage, percent: 98 });
      });
      if (res.saved) {
        cloudSyncedIds.add(String(bundle.batch.id));
        await refreshCloudDonatedMetadata();
      }
    } catch {
      // Keep local IndexedDB copy saved even if cloud sync fails
    }
  }

  onProgress?.({ stage: 'Batch donated successfully!', percent: 100 });

  return bundle;
}

export function exportDonatedPackJson(courseId?: string): string {
  const all = getDonatedBatchBundles();
  const target = courseId ? all.filter((b) => String(b.batch.id) === String(courseId)) : all;
  return JSON.stringify(
    {
      format: 'gbstudy-donated-pack-v1',
      exportedAt: Date.now(),
      bundles: target,
    },
    null,
    2
  );
}

export function importDonatedPackJson(jsonText: string): { imported: number; names: string[] } {
  const trimmed = jsonText.trim();
  if (!trimmed) throw new Error('Please paste valid GB STUDY donated batch JSON.');
  if (trimmed.length > 8_000_000) {
    throw new Error('Batch pack file is too large.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON file. Please choose a valid GB STUDY donated batch pack.');
  }

  const rawBundles: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.bundles)
    ? parsed.bundles
    : parsed?.batch?.id
    ? [parsed]
    : [];

  if (rawBundles.length === 0) {
    throw new Error('No donated batches found inside this pack.');
  }

  const names: string[] = [];
  for (const rb of rawBundles.slice(0, 25)) {
    if (!rb || typeof rb !== 'object' || !rb.batch?.id || !rb.batch?.course_name) continue;
    const subjects: Subject[] = Array.isArray(rb.subjects)
      ? rb.subjects
          .filter((s: any) => s && s.subjectid && s.subject_name)
          .map((s: any) => ({
            subjectid: safeStr(s.subjectid, 80),
            subject_name: safeStr(s.subject_name, 160),
            subject_logo: isSafeHttpUrl(s.subject_logo) ? s.subject_logo : '',
            sortingparam: s.sortingparam,
            is_paid: s.is_paid ? safeStr(s.is_paid, 10) : undefined,
          }))
      : [];

    const topicsBySubject: Record<string, Topic[]> = {};
    if (rb.topicsBySubject && typeof rb.topicsBySubject === 'object') {
      for (const [subId, list] of Object.entries(rb.topicsBySubject)) {
        if (!Array.isArray(list)) continue;
        topicsBySubject[safeStr(subId, 80)] = list
          .filter((t: any) => t && t.topicid && t.topic_name)
          .map((t: any) => ({
            topicid: safeStr(t.topicid, 80),
            topic_name: safeStr(t.topic_name, 200),
            topic_logo: isSafeHttpUrl(t.topic_logo) ? t.topic_logo : undefined,
            sortingparam: t.sortingparam,
          }));
      }
    }

    const lecturesByTopic: Record<string, Lecture[]> = {};
    let lectureCount = 0;
    let noteCount = 0;
    if (rb.lecturesByTopic && typeof rb.lecturesByTopic === 'object') {
      for (const [key, list] of Object.entries(rb.lecturesByTopic)) {
        if (!Array.isArray(list)) continue;
        const cleanList = list
          .filter((l: any) => l && l.Title)
          .map((l: any) => sanitizeLectureForDonation(l));
        lecturesByTopic[safeStr(key, 170)] = cleanList;
        lectureCount += cleanList.length;
        for (const cl of cleanList) {
          if (cl.pdf_link || cl.pdf_link2) noteCount++;
        }
      }
    }

    const liveVideos: LiveUpcomingVideo[] = Array.isArray(rb.liveVideos)
      ? rb.liveVideos.map((lv: any) => sanitizeLectureForDonation(lv))
      : [];

    const donorLabel = safeStr(rb.donorLabel || rb.batch?.donatedBy || 'Community Donor', 40);
    const donatedAt = Number(rb.donatedAt) || Date.now();
    const cleanBatch: Batch = {
      id: safeStr(rb.batch.id, 80),
      course_name: safeStr(rb.batch.course_name, 240),
      course_thumbnail: isSafeHttpUrl(rb.batch.course_thumbnail) ? rb.batch.course_thumbnail : '',
      category: rb.batch.category ? safeStr(rb.batch.category, 80) : undefined,
      description: rb.batch.description ? safeStr(rb.batch.description, 400) : undefined,
      language: rb.batch.language ? safeStr(rb.batch.language, 80) : 'Hindi & English',
      isDonated: true,
      isArchived: false,
      donatedBy: donorLabel,
      donatedAt,
      source: 'donated',
    };

    upsertDonatedBatchBundle({
      batch: cleanBatch,
      subjects,
      topicsBySubject,
      lecturesByTopic,
      liveVideos,
      donatedAt,
      donorLabel,
      lectureCount,
      noteCount,
    });
    names.push(cleanBatch.course_name);
  }

  if (names.length === 0) {
    throw new Error('Could not import any valid donated batch from that pack.');
  }

  return { imported: names.length, names };
}
