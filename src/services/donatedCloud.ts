import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Batch,
  DonatedBatchBundle,
  Lecture,
  LiveUpcomingVideo,
  Subject,
  ThemeMode,
  Topic,
} from '../types';
import { auth, db, handleFirestoreError, isFirebaseAdminUser, OperationType } from './firebase';

const MAX_PACK_LECTURES = 25;
const MAX_SUBJECTS = 80;
const MAX_LIVE_VIDEOS = 25;

function toSafeId(raw: string, fallback = 'item'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).trim().slice(0, maxLen);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

export interface CloudBatchMeta {
  batch: Batch;
  ownerUid: string;
  lectureCount: number;
  noteCount: number;
  subjectCount: number;
  packCount: number;
  donatedAt: number;
  donorLabel: string;
}

export function getTopicKeyLocal(subjectId: string, topicId: string): string {
  return `${subjectId}::${topicId}`;
}

export async function fetchCloudDonatedBatchSummaries(): Promise<CloudBatchMeta[]> {
  const path = 'donated_batches';
  try {
    const q = query(
      collection(db, path),
      where('isArchived', '==', false),
      limit(50)
    );
    const snap = await getDocs(q);
    const results: CloudBatchMeta[] = [];

    for (const d of snap.docs) {
      const data = d.data();
      const batchId = String(data.batchId || d.id);
      const donatedAt = Number(data.donatedAt) || Date.now();
      const donorLabel = String(data.donorLabel || 'Community Donor');
      const batch: Batch = {
        id: batchId,
        course_name: String(data.courseName || 'Donated Batch'),
        course_thumbnail: String(data.courseThumbnail || ''),
        category: String(data.category || 'General'),
        description: String(data.description || ''),
        ...(data.faculty ? { faculty: String(data.faculty) } : {}),
        language: String(data.language || 'Hindi & English'),
        ...(data.startDate ? { startDate: String(data.startDate) } : {}),
        ...(data.endDate ? { endDate: String(data.endDate) } : {}),
        isPurchased: true,
        isDonated: true,
        isArchived: false,
        donatedBy: donorLabel,
        donatedAt,
        source: 'donated',
      };
      results.push({
        batch,
        ownerUid: String(data.ownerUid || ''),
        lectureCount: Number(data.lectureCount) || 0,
        noteCount: Number(data.noteCount) || 0,
        subjectCount: Number(data.subjectCount) || 0,
        packCount: Number(data.packCount) || 0,
        donatedAt,
        donorLabel,
      });
    }

    return results.sort((a, b) => b.donatedAt - a.donatedAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudDonatedBatchBundle(
  batchIdRaw: string
): Promise<DonatedBatchBundle | null> {
  const batchId = toSafeId(batchIdRaw);
  const metaPath = `donated_batches/${batchId}`;
  const packsPath = `donated_batches/${batchId}/topic_packs`;

  try {
    const metaSnap = await getDoc(doc(db, 'donated_batches', batchId));
    if (!metaSnap.exists()) return null;
    const data = metaSnap.data();

    const subjects: Subject[] = Array.isArray(data.subjects)
      ? data.subjects.map((s: any) => ({
          subjectid: String(s.subjectid || ''),
          subject_name: String(s.subject_name || 'Subject'),
          subject_logo: String(s.subject_logo || ''),
          ...(s.sortingparam !== undefined ? { sortingparam: Number(s.sortingparam) || 0 } : {}),
          ...(s.is_paid !== undefined ? { is_paid: String(s.is_paid) } : {}),
        }))
      : [];

    const liveVideos: LiveUpcomingVideo[] = Array.isArray(data.liveVideos)
      ? (data.liveVideos as LiveUpcomingVideo[])
      : [];

    const packsSnap = await getDocs(
      query(collection(db, 'donated_batches', batchId, 'topic_packs'), limit(500))
    );

    const topicsBySubject: Record<string, Topic[]> = {};
    const topicSeenBySubject: Record<string, Set<string>> = {};
    const lecturesByTopic: Record<string, Lecture[]> = {};
    const packsByTopicKey: Record<string, { packIndex: number; lectures: Lecture[] }[]> = {};

    for (const pDoc of packsSnap.docs) {
      const p = pDoc.data();
      const subjectId = String(p.subjectId || '');
      const topicId = String(p.topicId || '');
      if (!subjectId || !topicId) continue;

      if (!topicsBySubject[subjectId]) {
        topicsBySubject[subjectId] = [];
        topicSeenBySubject[subjectId] = new Set();
      }
      if (!topicSeenBySubject[subjectId].has(topicId)) {
        topicSeenBySubject[subjectId].add(topicId);
        topicsBySubject[subjectId].push({
          topicid: topicId,
          topic_name: String(p.topicName || 'Topic'),
          ...(p.topicLogo ? { topic_logo: String(p.topicLogo) } : {}),
          ...(p.sortingParam !== undefined ? { sortingparam: Number(p.sortingParam) || 0 } : {}),
        });
      }

      const key = getTopicKeyLocal(subjectId, topicId);
      if (!packsByTopicKey[key]) packsByTopicKey[key] = [];
      packsByTopicKey[key].push({
        packIndex: Number(p.packIndex) || 0,
        lectures: Array.isArray(p.lectures) ? (p.lectures as Lecture[]) : [],
      });
    }

    for (const [subId, list] of Object.entries(topicsBySubject)) {
      topicsBySubject[subId] = list.sort(
        (a, b) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0)
      );
    }

    for (const [key, packs] of Object.entries(packsByTopicKey)) {
      packs.sort((a, b) => a.packIndex - b.packIndex);
      lecturesByTopic[key] = packs.flatMap((pk) => pk.lectures);
    }

    const donatedAt = Number(data.donatedAt) || Date.now();
    const donorLabel = String(data.donorLabel || 'Community Donor');

    const batch: Batch = {
      id: String(data.batchId || batchId),
      course_name: String(data.courseName || 'Donated Batch'),
      course_thumbnail: String(data.courseThumbnail || ''),
      category: String(data.category || 'General'),
      description: String(data.description || ''),
      ...(data.faculty ? { faculty: String(data.faculty) } : {}),
      language: String(data.language || 'Hindi & English'),
      ...(data.startDate ? { startDate: String(data.startDate) } : {}),
      ...(data.endDate ? { endDate: String(data.endDate) } : {}),
      isPurchased: true,
      isDonated: true,
      isArchived: false,
      donatedBy: donorLabel,
      donatedAt,
      source: 'donated',
    };

    return {
      batch,
      subjects,
      topicsBySubject,
      lecturesByTopic,
      liveVideos,
      donatedAt,
      donorLabel,
      lectureCount: Number(data.lectureCount) || 0,
      noteCount: Number(data.noteCount) || 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${metaPath} | ${packsPath}`);
  }
}

export async function saveDonatedBatchToCloud(
  bundle: DonatedBatchBundle,
  onProgress?: (stage: string) => void
): Promise<{ saved: boolean; ownerMismatch?: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { saved: false, error: 'Google Cloud Sync is not connected.' };
  }
  if (!user.emailVerified) {
    return { saved: false, error: 'Please sign in with a verified Google account.' };
  }

  const batchId = toSafeId(bundle.batch.id);
  const metaRef = doc(db, 'donated_batches', batchId);
  const metaPath = `donated_batches/${batchId}`;

  // Check if an existing cloud doc belongs to another donor (unless caller is admin)
  let existingCreatedAt: unknown = null;
  let existingOwnerUid: string | null = null;
  try {
    const snap = await getDoc(metaRef);
    if (snap.exists()) {
      const existingData = snap.data();
      existingOwnerUid = String(existingData.ownerUid || '');
      existingCreatedAt = existingData.createdAt || null;
      if (existingOwnerUid && existingOwnerUid !== user.uid && !isFirebaseAdminUser(user)) {
        return {
          saved: false,
          ownerMismatch: true,
          error: 'This batch is already permanently saved in Cloud by another donor.',
        };
      }
    }
  } catch (error) {
    // Handle missing read permissions cleanly
    handleFirestoreError(error, OperationType.GET, metaPath);
  }

  const cleanSubjects = bundle.subjects.slice(0, MAX_SUBJECTS).map((s) =>
    stripUndefinedDeep({
      subjectid: clampStr(s.subjectid, 80),
      subject_name: clampStr(s.subject_name, 160),
      subject_logo: clampStr(s.subject_logo, 1000),
      ...(s.sortingparam !== undefined ? { sortingparam: Number(s.sortingparam) || 0 } : {}),
      ...(s.is_paid !== undefined ? { is_paid: clampStr(s.is_paid, 10) } : {}),
    })
  );

  const cleanLive = (bundle.liveVideos || []).slice(0, MAX_LIVE_VIDEOS).map((lv) =>
    stripUndefinedDeep(lv)
  );

  // Build bounded topic_packs (<= 25 lectures per document)
  const packsToWrite: { id: string; payload: Record<string, unknown> }[] = [];
  const topicIndexMap = new Map<string, Topic>();
  for (const [subId, topics] of Object.entries(bundle.topicsBySubject || {})) {
    for (const t of topics) {
      topicIndexMap.set(getTopicKeyLocal(subId, t.topicid), t);
    }
  }

  for (const [key, lectures] of Object.entries(bundle.lecturesByTopic || {})) {
    const sepIdx = key.indexOf('::');
    if (sepIdx === -1) continue;
    const subjectId = key.slice(0, sepIdx);
    const topicId = key.slice(sepIdx + 2);
    const topicMeta = topicIndexMap.get(key);
    const topicName = clampStr(topicMeta?.topic_name || 'Topic Lectures', 200) || 'Topic Lectures';
    const topicLogo = topicMeta?.topic_logo ? clampStr(topicMeta.topic_logo, 1000) : undefined;
    const sortingParam =
      topicMeta?.sortingparam !== undefined ? Number(topicMeta.sortingparam) || 0 : undefined;

    const totalChunks = Math.max(1, Math.ceil(lectures.length / MAX_PACK_LECTURES));
    for (let i = 0; i < totalChunks; i++) {
      const slice = lectures.slice(i * MAX_PACK_LECTURES, (i + 1) * MAX_PACK_LECTURES);
      const packId = toSafeId(`${subjectId}__${topicId}__p${i}`).slice(0, 120);
      const packOwner = existingOwnerUid && isFirebaseAdminUser(user) ? existingOwnerUid : user.uid;

      packsToWrite.push({
        id: packId,
        payload: stripUndefinedDeep({
          batchId,
          subjectId: clampStr(subjectId, 80),
          topicId: clampStr(topicId, 80),
          topicName,
          ...(topicLogo ? { topicLogo } : {}),
          ...(sortingParam !== undefined ? { sortingParam } : {}),
          packIndex: i,
          ownerUid: packOwner,
          lectures: slice.map((l) => stripUndefinedDeep(l)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      });
    }
  }

  const effectiveOwnerUid =
    existingOwnerUid && isFirebaseAdminUser(user) ? existingOwnerUid : user.uid;

  const metaPayload = stripUndefinedDeep({
    batchId,
    courseName: clampStr(bundle.batch.course_name, 240) || 'Donated Batch',
    courseThumbnail: clampStr(bundle.batch.course_thumbnail, 1000),
    category: clampStr(bundle.batch.category || 'General', 80),
    description: clampStr(bundle.batch.description || '', 450),
    ...(bundle.batch.faculty ? { faculty: clampStr(bundle.batch.faculty, 120) } : {}),
    language: clampStr(bundle.batch.language || 'Hindi & English', 80),
    ...(bundle.batch.startDate ? { startDate: clampStr(bundle.batch.startDate, 80) } : {}),
    ...(bundle.batch.endDate ? { endDate: clampStr(bundle.batch.endDate, 80) } : {}),
    donorLabel: clampStr(bundle.donorLabel || 'Verified Donor', 60) || 'Verified Donor',
    ownerUid: effectiveOwnerUid,
    lectureCount: Math.max(0, Math.min(20000, Math.floor(bundle.lectureCount || 0))),
    noteCount: Math.max(0, Math.min(20000, Math.floor(bundle.noteCount || 0))),
    subjectCount: cleanSubjects.length,
    packCount: Math.min(2000, packsToWrite.length),
    donatedAt: Math.min(4102444800000, Math.max(0, Number(bundle.donatedAt) || Date.now())),
    isArchived: false,
    subjects: cleanSubjects,
    liveVideos: cleanLive,
    createdAt: existingCreatedAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  onProgress?.('Saving batch details to Cloud...');
  try {
    await setDoc(metaRef, metaPayload);
  } catch (error) {
    handleFirestoreError(error, existingCreatedAt ? OperationType.UPDATE : OperationType.CREATE, metaPath);
  }

  // Write topic_packs in safe batches of 20 docs (respecting Firestore limits)
  for (let i = 0; i < packsToWrite.length; i += 20) {
    const chunk = packsToWrite.slice(i, i + 20);
    onProgress?.(
      `Saving lectures to Cloud (${Math.min(packsToWrite.length, i + chunk.length)}/${packsToWrite.length})...`
    );
    const wb = writeBatch(db);
    for (const item of chunk) {
      wb.set(doc(db, 'donated_batches', batchId, 'topic_packs', item.id), item.payload);
    }
    try {
      await wb.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `donated_batches/${batchId}/topic_packs`
      );
    }
  }

  return { saved: true };
}

export async function deleteCloudDonatedBatch(batchIdRaw: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const batchId = toSafeId(batchIdRaw);
  const packsPath = `donated_batches/${batchId}/topic_packs`;
  const metaPath = `donated_batches/${batchId}`;

  try {
    const packsSnap = await getDocs(
      query(collection(db, 'donated_batches', batchId, 'topic_packs'), limit(500))
    );
    for (let i = 0; i < packsSnap.docs.length; i += 40) {
      const slice = packsSnap.docs.slice(i, i + 40);
      const wb = writeBatch(db);
      for (const d of slice) {
        wb.delete(d.ref);
      }
      await wb.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, packsPath);
  }

  try {
    await deleteDoc(doc(db, 'donated_batches', batchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, metaPath);
  }
}

export interface UserPreferencesDoc {
  enrolledBatchIds: string[];
  defaultSpeed: number;
  theme: ThemeMode;
}

export async function fetchUserPreferencesFromCloud(): Promise<UserPreferencesDoc | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const path = `user_preferences/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'user_preferences', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const themeVal =
      data.theme === 'LIGHT' || data.theme === 'DARK' || data.theme === 'SYSTEM'
        ? data.theme
        : 'SYSTEM';
    return {
      enrolledBatchIds: Array.isArray(data.enrolledBatchIds)
        ? data.enrolledBatchIds.map(String).slice(0, 150)
        : [],
      defaultSpeed: Number.isFinite(Number(data.defaultSpeed))
        ? Math.min(4, Math.max(0.25, Number(data.defaultSpeed)))
        : 1,
      theme: themeVal,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferencesToCloud(prefs: UserPreferencesDoc): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const path = `user_preferences/${user.uid}`;
  const ref = doc(db, 'user_preferences', user.uid);
  try {
    const snap = await getDoc(ref);
    const existingCreatedAt = snap.exists() ? snap.data().createdAt : null;
    await setDoc(ref, {
      ownerUid: user.uid,
      enrolledBatchIds: prefs.enrolledBatchIds.map(String).slice(0, 150),
      defaultSpeed: Math.min(4, Math.max(0.25, Number(prefs.defaultSpeed) || 1)),
      theme: prefs.theme,
      createdAt: existingCreatedAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
