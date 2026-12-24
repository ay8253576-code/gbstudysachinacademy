import { FALLBACK_BATCHES } from '../data/fallbackBatches';
import { Batch, Lecture, LiveUpcomingVideo, Subject, Topic, VideoStream } from '../types';
import { decryptUrl, extractPdfUrl } from '../utils/crypto';
import {
  ensureDonatedBatchLoaded,
  getCloudDonatedBatchesMeta,
  getDonatedBatchBundles,
  getTopicKey,
  hydrateDonatedBatches,
} from './donatedBatches';
import {
  fetchAllAppCatalogCourses,
  fetchAppFreeContent,
  fetchAppLiveUpcoming,
  fetchAppSubjects,
  fetchAppTopics,
  fetchAppVideoDetails,
  fetchAppVideos,
  fetchMyAppCourses,
  getActiveSachinSession,
} from './sachinAuth';

export { decryptUrl, extractPdfUrl };

const API_BASE_URL = 'https://maxxapi-sa.vercel.app';
const API_KEY = 'Maxxkoogfchahiye@123';
const WORKER_PROXY = 'https://desimaxx.adityalkkumar4321.workers.dev/?url=';
const PDF_VIEWER_BASE = 'https://pdfweb.classx.co.in/pdfjs/web/viewer-new.html?file=';

export function getPdfViewerUrl(pdfUrl?: string): string {
  if (!pdfUrl) return '';
  const cleanUrl = extractPdfUrl(pdfUrl);
  return `${PDF_VIEWER_BASE}${encodeURIComponent(cleanUrl)}`;
}

export function getProxiedStreamUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith(WORKER_PROXY)) return url;
  return `${WORKER_PROXY}${encodeURIComponent(url)}`;
}

async function fetchFromApi<T>(endpoint: string): Promise<T> {
  const directUrl = `${API_BASE_URL}${endpoint}`;
  const proxiedUrl = `${WORKER_PROXY}${encodeURIComponent(directUrl)}`;
  const vercelProxyUrl = `/api/maxx${endpoint.replace(/^\/api/, '')}`;
  const headers = {
    'X-API-Key': API_KEY,
    Accept: 'application/json',
  };

  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const hasServerProxy =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.run.app');

  // On Cloudflare Pages / static hosts, use the CORS-enabled worker proxy first
  // so there are zero 404/HTML-fallback console errors from missing /api/maxx routes.
  const candidateUrls = hasServerProxy
    ? [vercelProxyUrl, proxiedUrl, directUrl]
    : [proxiedUrl, directUrl];
  let lastError: Error | null = null;

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
      });

      if (!response.ok) {
        throw new Error(`HTTP error ${response.status} from ${url}`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        throw new Error(`Unexpected HTML response from ${url}`);
      }

      const json = await response.json();
      if (json && typeof json === 'object' && 'data' in json && json.data !== undefined) {
        return json.data as T;
      }
      return json as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error(`Failed to fetch from ${endpoint}`);
}

export const FREE_DEMO_SUBJECT_ID = '__FREE_DEMO__';
export const FREE_DEMO_TOPIC_ID = '__FREE_DEMO_TOPIC__';

export async function fetchBatches(): Promise<Batch[]> {
  const enrichBatch = (b: Batch, overrides?: Partial<Batch>): Batch => {
    const fallback = FALLBACK_BATCHES.find((fb) => fb.id === b.id);
    const nameUpper = (b.course_name || '').toUpperCase();
    let category = b.category || fallback?.category || 'General';
    if (!b.category && !fallback) {
      if (nameUpper.includes('CTET')) category = 'CTET';
      else if (nameUpper.includes('KVS') || nameUpper.includes('NVS')) category = 'KVS/NVS';
      else if (nameUpper.includes('BPSC') || nameUpper.includes('TRE') || nameUpper.includes('BIHAR')) category = 'BPSC TRE';
      else if (nameUpper.includes('SUPERTET') || nameUpper.includes('UPTET') || nameUpper.includes('UP ')) category = 'UP SuperTET';
      else if (nameUpper.includes('DSSSB')) category = 'DSSSB';
      else if (nameUpper.includes('TET')) category = 'State TET';
    }
    return {
      ...fallback,
      ...b,
      ...overrides,
      category,
      description:
        b.description ||
        fallback?.description ||
        `Complete comprehensive preparation batch for ${b.course_name}.`,
      language: b.language || fallback?.language || 'Hindi & English',
    };
  };

  await hydrateDonatedBatches();

  const session = getActiveSachinSession();
  const [maxxResult, myAppResult, catalogResult] = await Promise.allSettled([
    fetchFromApi<Batch[]>('/api/my-batches'),
    session?.token ? fetchMyAppCourses(session) : Promise.resolve([] as Batch[]),
    fetchAllAppCatalogCourses(),
  ]);

  const maxxBatches = maxxResult.status === 'fulfilled' && Array.isArray(maxxResult.value) ? maxxResult.value : [];
  const myAppBatches = myAppResult.status === 'fulfilled' && Array.isArray(myAppResult.value) ? myAppResult.value : [];
  const catalogBatches = catalogResult.status === 'fulfilled' && Array.isArray(catalogResult.value) ? catalogResult.value : [];
  const donatedBundles = getDonatedBatchBundles();
  const cloudDonatedMetas = getCloudDonatedBatchesMeta();

  const purchasedIds = new Set(myAppBatches.map((b) => String(b.id)));
  const maxxIds = new Set(maxxBatches.map((b) => String(b.id)));
  const donatedMetaMap = new Map<string, { donorLabel: string; donatedAt: number }>();
  for (const c of cloudDonatedMetas) {
    donatedMetaMap.set(String(c.batch.id), { donorLabel: c.donorLabel, donatedAt: c.donatedAt });
  }
  for (const d of donatedBundles) {
    donatedMetaMap.set(String(d.batch.id), { donorLabel: d.donorLabel, donatedAt: d.donatedAt });
  }
  const mergedMap = new Map<string, Batch>();

  // 1. User's real Sachin Academy purchased batches first (if logged in)
  for (const b of myAppBatches) {
    if (b?.id) {
      const donated = donatedMetaMap.get(String(b.id));
      mergedMap.set(
        String(b.id),
        enrichBatch(b, {
          isPurchased: true,
          isUnlocked: true,
          isArchived: false,
          isDonated: Boolean(donated),
          donatedBy: donated?.donorLabel,
          donatedAt: donated?.donatedAt,
        })
      );
    }
  }

  // 2. Community donated batches unlocked via Donate Batch system (IndexedDB + Firestore Cloud)
  for (const d of donatedBundles) {
    const bid = String(d.batch.id);
    if (bid && !mergedMap.has(bid)) {
      mergedMap.set(
        bid,
        enrichBatch(d.batch, {
          isDonated: true,
          isUnlocked: true,
          isArchived: false,
          isPurchased: purchasedIds.has(bid),
          donatedBy: d.donorLabel,
          donatedAt: d.donatedAt,
          source: 'donated',
        })
      );
    }
  }
  for (const c of cloudDonatedMetas) {
    const bid = String(c.batch.id);
    if (bid && !mergedMap.has(bid)) {
      mergedMap.set(
        bid,
        enrichBatch(c.batch, {
          isDonated: true,
          isUnlocked: true,
          isArchived: false,
          isPurchased: purchasedIds.has(bid),
          donatedBy: c.donorLabel,
          donatedAt: c.donatedAt,
          source: 'donated',
        })
      );
    }
  }

  // 3. Currently active working free/unlocked batches from maxxapi-sa (never disturbed)
  for (const b of maxxBatches) {
    const bid = String(b?.id || '');
    if (bid && !mergedMap.has(bid)) {
      const donated = donatedMetaMap.get(bid);
      mergedMap.set(
        bid,
        enrichBatch(b, {
          isUnlocked: true,
          isArchived: false,
          isPurchased: purchasedIds.has(bid),
          isDonated: Boolean(donated),
          donatedBy: donated?.donorLabel,
          donatedAt: donated?.donatedAt,
          source: 'maxx',
        })
      );
    }
  }

  // 4. Remaining fallback batches (locked/app-only unless unlocked via maxx/donated/purchased)
  for (const fb of FALLBACK_BATCHES) {
    const bid = String(fb.id);
    if (!mergedMap.has(bid)) {
      const donated = donatedMetaMap.get(bid);
      const unlocked = purchasedIds.has(bid) || maxxIds.has(bid) || Boolean(donated);
      mergedMap.set(bid, {
        ...fb,
        isPurchased: purchasedIds.has(bid),
        isDonated: Boolean(donated),
        donatedBy: donated?.donorLabel,
        donatedAt: donated?.donatedAt,
        isUnlocked: unlocked,
        isArchived: !unlocked,
      });
    }
  }

  // 5. Additional real Sachin Academy catalog courses (placed strictly below unlocked batches)
  for (const cb of catalogBatches) {
    const bid = String(cb?.id || '');
    if (bid && !mergedMap.has(bid)) {
      mergedMap.set(bid, {
        ...cb,
        isUnlocked: false,
        isArchived: true,
        source: 'sachinapp',
      });
    }
  }

  if (mergedMap.size > 0) {
    const all = Array.from(mergedMap.values());
    all.sort((a, b) => {
      const rank = (x: Batch) => {
        if (x.isUnlocked || x.source === 'maxx' || x.isDonated || x.isPurchased) {
          if (x.isPurchased) return 0;
          if (x.isDonated) return 1;
          return 2;
        }
        return 3;
      };
      return rank(a) - rank(b);
    });
    return all;
  }

  return FALLBACK_BATCHES;
}

export async function fetchCourseSubjectsWithStatus(
  courseId: string
): Promise<{ subjects: Subject[]; authRequired: boolean }> {
  // 1. Always try maxxapi-sa first so existing working batches remain 100% untouched
  try {
    const data = await fetchFromApi<Subject[]>(`/api/subjects?courseid=${encodeURIComponent(courseId)}`);
    if (Array.isArray(data) && data.length > 0) {
      return {
        subjects: data.sort((a, b) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0)),
        authRequired: false,
      };
    }
  } catch (err) {
    console.warn(`Error fetching subjects for course ${courseId}:`, err);
  }

  // 2. Check locally stored / cloud-synced donated batch snapshot
  const donated = await ensureDonatedBatchLoaded(courseId);
  if (donated && donated.subjects.length > 0) {
    return {
      subjects: [...donated.subjects].sort(
        (a, b) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0)
      ),
      authRequired: false,
    };
  }

  // 3. Connect to Sachin Academy real app API (works with login token, plus free demo classes)
  const session = getActiveSachinSession();
  const [appSubjectsRes, freeDemoItems] = await Promise.all([
    fetchAppSubjects(courseId, session),
    fetchAppFreeContent(courseId),
  ]);

  const combinedSubjects = [...appSubjectsRes.subjects];
  if (freeDemoItems.length > 0) {
    combinedSubjects.unshift({
      subjectid: FREE_DEMO_SUBJECT_ID,
      subject_name: `Free Demo Classes & Notes (${freeDemoItems.length})`,
      subject_logo: '',
      sortingparam: -999,
      is_paid: '0',
    });
  }

  return {
    subjects: combinedSubjects,
    authRequired: appSubjectsRes.authRequired && !session?.token,
  };
}

export async function fetchSubjects(courseId: string): Promise<Subject[]> {
  const res = await fetchCourseSubjectsWithStatus(courseId);
  return res.subjects;
}

export async function fetchTopics(courseId: string, subjectId: string): Promise<Topic[]> {
  try {
    const data = await fetchFromApi<Topic[]>(
      `/api/topics?courseid=${encodeURIComponent(courseId)}&subjectid=${encodeURIComponent(subjectId)}`
    );
    if (Array.isArray(data) && data.length > 0) {
      return [...data].sort((a, b) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0));
    }
  } catch (err) {
    console.warn(`Error fetching topics for course ${courseId}, subject ${subjectId}:`, err);
  }

  const donated = await ensureDonatedBatchLoaded(courseId);
  if (donated && Array.isArray(donated.topicsBySubject[subjectId])) {
    return [...donated.topicsBySubject[subjectId]].sort(
      (a, b) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0)
    );
  }

  if (subjectId === FREE_DEMO_SUBJECT_ID) {
    return [
      {
        topicid: FREE_DEMO_TOPIC_ID,
        topic_name: 'Free Demo Lectures & Notes',
        sortingparam: 0,
      },
    ];
  }

  return fetchAppTopics(courseId, subjectId, getActiveSachinSession());
}

export async function fetchVideos(courseId: string, subjectId: string, topicId: string): Promise<Lecture[]> {
  try {
    const data = await fetchFromApi<Lecture[]>(
      `/api/videos?courseid=${encodeURIComponent(courseId)}&subjectid=${encodeURIComponent(subjectId)}&topicid=${encodeURIComponent(topicId)}`
    );
    if (Array.isArray(data) && data.length > 0) {
      return data;
    }
  } catch (err) {
    console.warn(`Error fetching videos for course ${courseId}, subject ${subjectId}, topic ${topicId}:`, err);
  }

  const donated = await ensureDonatedBatchLoaded(courseId);
  const donatedList = donated?.lecturesByTopic[getTopicKey(subjectId, topicId)];
  if (Array.isArray(donatedList) && donatedList.length > 0) {
    return donatedList;
  }

  if (subjectId === FREE_DEMO_SUBJECT_ID || topicId === FREE_DEMO_TOPIC_ID) {
    return fetchAppFreeContent(courseId);
  }

  return fetchAppVideos(courseId, subjectId, topicId, getActiveSachinSession());
}

export async function fetchVideoDetails(courseId: string, videoId: string): Promise<Lecture | null> {
  try {
    const data = await fetchFromApi<Lecture>(
      `/api/video-details?courseid=${encodeURIComponent(courseId)}&videoid=${encodeURIComponent(videoId)}`
    );
    if (data) return data;
  } catch (err) {
    console.warn(`Error fetching video details for course ${courseId}, video ${videoId}:`, err);
  }

  const donated = await ensureDonatedBatchLoaded(courseId);
  if (donated) {
    for (const list of Object.values(donated.lecturesByTopic)) {
      const hit = list.find((l) => String(l.id) === String(videoId));
      if (hit) return hit;
    }
  }

  const session = getActiveSachinSession();
  if (session?.token) {
    return fetchAppVideoDetails(courseId, videoId, session);
  }
  return null;
}

export async function fetchLiveUpcoming(courseId: string): Promise<LiveUpcomingVideo[]> {
  try {
    const data = await fetchFromApi<any>(`/api/live-upcoming?courseid=${encodeURIComponent(courseId)}`);
    const results: LiveUpcomingVideo[] = [];
    if (Array.isArray(data) && data.length > 0) return data;
    if (data && typeof data === 'object') {
      if (Array.isArray(data.live)) results.push(...data.live.map((v: any) => ({ ...v, is_live: true })));
      if (Array.isArray(data.upcoming)) results.push(...data.upcoming.map((v: any) => ({ ...v, is_live: false })));
      if (results.length > 0) return results;
    }
  } catch (err) {
    console.warn(`Error fetching live/upcoming for course ${courseId}:`, err);
  }

  const donated = await ensureDonatedBatchLoaded(courseId);
  if (donated && Array.isArray(donated.liveVideos) && donated.liveVideos.length > 0) {
    return donated.liveVideos;
  }

  return fetchAppLiveUpcoming(courseId, getActiveSachinSession());
}

export async function fetchPreviousLiveVideos(courseId: string): Promise<Lecture[]> {
  try {
    const data = await fetchFromApi<Lecture[]>(
      `/api/previous-live-videos?courseid=${encodeURIComponent(courseId)}`
    );
    if (Array.isArray(data)) return data;
  } catch (err) {
    console.warn(`Error fetching previous live videos for course ${courseId}:`, err);
  }
  return [];
}

export function parseVideoStreams(lecture: Lecture, detailed?: Lecture | null): VideoStream[] {
  const target = detailed || lecture;
  const streamMap = new Map<string, VideoStream>();

  const normalizeQuality = (q?: string) => {
    if (!q) return 'Standard';
    const match = q.match(/(\d+p)/i);
    if (match) return match[1].toLowerCase();
    const lower = q.toLowerCase();
    if (lower.includes('high') || lower.includes('1080') || lower.includes('720')) return '720p';
    if (lower.includes('med') || lower.includes('480')) return '480p';
    if (lower.includes('low') || lower.includes('360')) return '360p';
    if (lower.includes('240')) return '240p';
    return q.trim();
  };

  // 1. Check download links
  const downloadLinks = target.download_links || lecture.download_links || [];
  if (Array.isArray(downloadLinks) && downloadLinks.length > 0) {
    for (const dl of downloadLinks) {
      const path = dl.path || dl.backup_url || dl.backup_url2;
      if (path) {
        const decrypted = decryptUrl(path);
        if (decrypted && (decrypted.startsWith('http://') || decrypted.startsWith('https://'))) {
          const q = normalizeQuality(dl.quality || dl.bitrate);
          const isM3u8 = decrypted.toLowerCase().includes('.m3u8');
          if (!streamMap.has(q) || (!streamMap.get(q)!.isM3u8 && isM3u8)) {
            streamMap.set(q, { label: q, url: decrypted, isM3u8 });
          }
        }
      }
    }
  }

  // 1b. Check Classx encrypted_links array (used directly when download_links is empty, e.g., Course 152)
  const encryptedLinks = target.encrypted_links || lecture.encrypted_links || [];
  if (Array.isArray(encryptedLinks) && encryptedLinks.length > 0) {
    for (const el of encryptedLinks) {
      if (el?.path) {
        const decrypted = decryptUrl(el.path);
        if (decrypted && (decrypted.startsWith('http://') || decrypted.startsWith('https://'))) {
          const q = normalizeQuality(el.quality || el.bitrate || '720p');
          const isM3u8 = decrypted.toLowerCase().includes('.m3u8');
          if (!streamMap.has(q)) {
            streamMap.set(q, { label: q, url: decrypted, isM3u8 });
          }
        }
      }
    }
  }

  // 2. Check livestream links
  const livestreamLinks = target.livestream_links || lecture.livestream_links || [];
  if (streamMap.size === 0 && Array.isArray(livestreamLinks) && livestreamLinks.length > 0) {
    for (const ls of livestreamLinks) {
      if (ls.path) {
        const decrypted = decryptUrl(ls.path);
        if (decrypted && (decrypted.startsWith('http://') || decrypted.startsWith('https://'))) {
          const q = normalizeQuality(ls.quality || 'Live');
          const isM3u8 = decrypted.toLowerCase().includes('.m3u8');
          if (!streamMap.has(q)) {
            streamMap.set(q, { label: q, url: decrypted, isM3u8 });
          }
        }
      }
    }
  }

  // 3. Fallback to video_player_url / download_url / file_link (exclude combined-img-player web URLs & raw .pdf links)
  if (streamMap.size === 0) {
    const candidates: Array<{ raw?: string; label: string }> = [
      { raw: target.download_url_higher_version || lecture.download_url_higher_version, label: '720p' },
      { raw: target.download_url_lower_version || lecture.download_url_lower_version, label: '360p' },
      { raw: target.file_link || lecture.file_link, label: '720p' },
      { raw: target.download_link || lecture.download_link, label: '360p' },
      { raw: target.video_player_url || lecture.video_player_url, label: '720p' },
      { raw: target.video_player_lower_url || lecture.video_player_lower_url, label: '360p' },
    ];
    for (const c of candidates) {
      if (c.raw) {
        const decrypted = decryptUrl(c.raw);
        const lower = decrypted.toLowerCase();
        if (
          decrypted &&
          (lower.startsWith('http://') || lower.startsWith('https://')) &&
          !lower.includes('.pdf') &&
          !lower.includes('combined-img-player')
        ) {
          if (!streamMap.has(c.label)) {
            streamMap.set(c.label, {
              label: c.label,
              url: decrypted,
              isM3u8: lower.includes('.m3u8'),
            });
          }
        }
      }
    }
  }

  const streams = Array.from(streamMap.values());
  const parseRes = (label: string) => {
    const parsed = parseInt(label.replace(/\D/g, ''), 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Sort descending by resolution (720p > 480p > 360p > 240p)
  streams.sort((a, b) => parseRes(b.label) - parseRes(a.label));
  return streams;
}
