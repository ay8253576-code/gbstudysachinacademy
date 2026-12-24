import { Batch, Lecture, LiveUpcomingVideo, SachinUserSession, Subject, Topic } from '../types';

export const SACHIN_API_BASE = 'https://sachinacademyapi.classx.co.in';
const DEVICE_ID_STORAGE_KEY = 'gb_appx_device_id';
const SESSION_STORAGE_KEY = 'gb_sachin_session_v1';

function readPersistedSession(): SachinUserSession | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.userid === 'string' &&
      parsed.userid.trim().length > 0 &&
      typeof parsed.token === 'string' &&
      parsed.token.trim().length > 0
    ) {
      return {
        userid: String(parsed.userid),
        token: String(parsed.token),
        name: String(parsed.name || 'Sachin Academy Student').trim(),
        ...(parsed.email ? { email: String(parsed.email) } : {}),
        ...(parsed.phone ? { phone: String(parsed.phone) } : {}),
        ...(parsed.username ? { username: String(parsed.username) } : {}),
        ...(parsed.state ? { state: String(parsed.state) } : {}),
        ...(parsed.photo ? { photo: String(parsed.photo) } : {}),
        deviceId: String(parsed.deviceId || getOrCreateDeviceId()),
      };
    }
    return null;
  } catch {
    return null;
  }
}

let activeSession: SachinUserSession | null = readPersistedSession();

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim().length > 5) {
      return existing;
    }
    const generated = `WebBrowser${Date.now()}${Math.random().toString(36).substring(2, 12)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `WebBrowser${Date.now()}`;
  }
}

export function getActiveSachinSession(): SachinUserSession | null {
  if (!activeSession) {
    activeSession = readPersistedSession();
  }
  return activeSession;
}

export function setActiveSachinSession(session: SachinUserSession | null): void {
  activeSession = session;
  try {
    if (typeof localStorage === 'undefined') return;
    if (session && session.userid && session.token) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearActiveSachinSession(): void {
  setActiveSachinSession(null);
}

function buildHeaders(session?: SachinUserSession | null, extra?: Record<string, string>): Record<string, string> {
  const active = session ?? activeSession;
  const headers: Record<string, string> = {
    'Client-Service': 'Appx',
    'Auth-Key': 'appxapi',
    source: 'website',
    Accept: 'application/json',
    'Device-ID': active?.deviceId || getOrCreateDeviceId(),
  };

  if (active?.token && active?.userid) {
    headers.Authorization = active.token;
    headers['User-ID'] = String(active.userid);
  }

  if (extra) {
    Object.assign(headers, extra);
  }
  return headers;
}

async function requestJson<T = any>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    body?: URLSearchParams;
    session?: SachinUserSession | null;
    extraHeaders?: Record<string, string>;
  } = {}
): Promise<T> {
  const { method = 'GET', body, session, extraHeaders } = options;
  const headers = buildHeaders(session, extraHeaders);
  if (method === 'POST' && body) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  const response = await fetch(`${SACHIN_API_BASE}${path}`, {
    method,
    headers,
    body: body ? body.toString() : undefined,
  });

  const text = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected response (${response.status})`);
  }

  if (!response.ok) {
    const errMsg = json?.message || json?.msg || `Request failed (${response.status})`;
    const err = new Error(errMsg) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  return json as T;
}

function mapUserToSession(raw: any, fallbackIdentifier = ''): SachinUserSession {
  const deviceId = getOrCreateDeviceId();
  const isEmail = fallbackIdentifier.includes('@');
  return {
    userid: String(raw?.userid || raw?.user_id || raw?.id || ''),
    token: String(raw?.token || ''),
    name: String(raw?.name || raw?.username || 'Sachin Academy Student').trim(),
    email: raw?.email ? String(raw.email) : isEmail ? fallbackIdentifier : undefined,
    phone: raw?.phone ? String(raw.phone) : !isEmail && fallbackIdentifier ? fallbackIdentifier : undefined,
    username: raw?.username ? String(raw.username) : undefined,
    state: raw?.state ? String(raw.state) : undefined,
    photo: raw?.photo ? String(raw.photo) : undefined,
    deviceId,
  };
}

export async function checkUserExists(emailOrPhone: string): Promise<boolean> {
  const cleaned = emailOrPhone.trim();
  if (!cleaned) return false;
  const res = await requestJson<{ status: number; data?: boolean }>(
    `/get/check_user_exist?email_or_phone=${encodeURIComponent(cleaned)}`
  );
  return Boolean(res?.data);
}

export async function loginWithPassword(emailOrPhone: string, password: string): Promise<SachinUserSession> {
  const cleaned = emailOrPhone.trim();
  if (!cleaned) throw new Error('Please enter your registered mobile number or email');
  if (!password) throw new Error('Please enter your password');

  const deviceId = getOrCreateDeviceId();
  const form = new URLSearchParams();
  form.append('source', 'website');
  form.append('email', cleaned);
  form.append('password', password);
  form.append('extra_details', '1');
  form.append('mydeviceid', deviceId);

  const res = await requestJson<any>('/post/userLogin?extra_details=0', {
    method: 'POST',
    body: form,
    extraHeaders: { source: 'website' },
  });

  if (Number(res?.status) !== 200 || !res?.data?.token) {
    throw new Error(res?.message || res?.msg || 'Invalid login credentials');
  }

  const session = mapUserToSession(res.data, cleaned);
  setActiveSachinSession(session);
  return session;
}

export async function sendLoginOtp(phoneOrEmail: string): Promise<string> {
  const cleaned = phoneOrEmail.trim();
  if (!cleaned) throw new Error('Please enter your mobile number or email');

  const res = await requestJson<any>(`/get/sendotp?phone=${encodeURIComponent(cleaned)}`);
  if (Number(res?.status) !== 200 && res?.status !== undefined) {
    throw new Error(res?.message || res?.msg || 'Failed to send OTP');
  }
  return res?.message || 'OTP sent successfully';
}

export async function resendOtpWithCall(phone: string, type = 'call'): Promise<string> {
  const cleaned = phone.trim();
  if (!cleaned) throw new Error('Mobile number is required');

  const form = new URLSearchParams();
  form.append('mobile', cleaned);
  form.append('type', type);

  const res = await requestJson<any>('/post/resend_otp_with_call', {
    method: 'POST',
    body: form,
  });

  if (Number(res?.status) !== 200 && res?.status !== undefined) {
    throw new Error(res?.message || res?.msg || 'Could not resend OTP');
  }
  return res?.message || 'OTP resent';
}

export async function verifyLoginOtp(emailOrPhone: string, otp: string): Promise<SachinUserSession> {
  const cleanedId = emailOrPhone.trim();
  const cleanedOtp = otp.trim();
  if (!cleanedId) throw new Error('Mobile number or email is required');
  if (!cleanedOtp) throw new Error('Please enter the OTP');

  const deviceId = getOrCreateDeviceId();
  const params = new URLSearchParams({
    useremail: cleanedId,
    otp: cleanedOtp,
    device_id: deviceId,
    mydeviceid: deviceId,
    mydeviceid2: '',
  });

  const res = await requestJson<any>(`/get/otpverify?${params.toString()}`);
  const userObj = res?.user || res?.data;

  if (Number(res?.status) !== 200 || !userObj?.token) {
    throw new Error(res?.message || res?.msg || 'Invalid or expired OTP');
  }

  const session = mapUserToSession(userObj, cleanedId);
  setActiveSachinSession(session);
  return session;
}

export async function sendResetPasswordOtp(emailOrPhone: string): Promise<string> {
  const cleaned = emailOrPhone.trim();
  if (!cleaned) throw new Error('Please enter your email or mobile number');

  const res = await requestJson<any>(
    `/get/checkemailforresetpassword?useremail=${encodeURIComponent(cleaned)}`
  );
  if (Number(res?.status) !== 200 && res?.status !== undefined) {
    throw new Error(res?.message || res?.msg || 'Could not send reset OTP');
  }
  return res?.message || 'Verification OTP sent';
}

export async function resetPasswordWithOtp(
  emailOrPhone: string,
  otp: string,
  newPassword: string
): Promise<string> {
  const cleaned = emailOrPhone.trim();
  const cleanedOtp = otp.trim();
  if (!cleaned || !cleanedOtp) throw new Error('Email/Phone and OTP are required');
  if (newPassword.length < 8) throw new Error('Password must be at least 8 characters');

  const deviceId = getOrCreateDeviceId();
  await requestJson<any>(
    `/get/otpverify?useremail=${encodeURIComponent(cleaned)}&otp=${encodeURIComponent(cleanedOtp)}&device_id=${encodeURIComponent(deviceId)}`
  );

  const form = new URLSearchParams();
  form.append('useremail', cleaned);
  form.append('otp', cleanedOtp);
  form.append('newpassword', newPassword);

  const res = await requestJson<any>('/post/changepasswordwithotpv3', {
    method: 'POST',
    body: form,
  });

  if (Number(res?.status) !== 200 && res?.status !== undefined) {
    throw new Error(res?.message || res?.msg || 'Failed to reset password');
  }
  return res?.message || 'Password reset successfully';
}

function mapClassxCourseToBatch(raw: any, purchased: boolean): Batch {
  const name = String(raw?.course_name || raw?.title || 'Sachin Academy Course').trim();
  const nameUpper = name.toUpperCase();
  let category = String(raw?.exam_category || raw?.exam_name || '').trim();
  if (!category) {
    if (nameUpper.includes('CTET')) category = 'CTET';
    else if (nameUpper.includes('KVS') || nameUpper.includes('NVS')) category = 'KVS/NVS';
    else if (nameUpper.includes('BPSC') || nameUpper.includes('TRE') || nameUpper.includes('BIHAR')) category = 'BPSC TRE';
    else if (nameUpper.includes('SUPERTET') || nameUpper.includes('UPTET') || nameUpper.includes('UP ')) category = 'UP SuperTET';
    else if (nameUpper.includes('DSSSB')) category = 'DSSSB';
    else category = 'Teaching Exams';
  }

  return {
    id: String(raw?.id || ''),
    course_name: name,
    course_thumbnail: String(raw?.course_thumbnail || raw?.small_course_logo || ''),
    category,
    description:
      typeof raw?.course_description === 'string' && raw.course_description.trim()
        ? raw.course_description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)
        : `Official Sachin Academy course for ${name}.`,
    faculty: raw?.teacher_name ? String(raw.teacher_name) : undefined,
    language: 'Hindi & English',
    startDate: raw?.start_date ? String(raw.start_date) : undefined,
    endDate: raw?.end_date || raw?.expiryDate ? String(raw?.end_date || raw?.expiryDate) : undefined,
    price: raw?.price ? String(raw.price) : undefined,
    mrp: raw?.mrp ? String(raw.mrp) : undefined,
    isPurchased: purchased,
    isArchived: false,
    source: 'sachinapp',
  };
}

export async function fetchMyAppCourses(session?: SachinUserSession | null): Promise<Batch[]> {
  const active = session ?? activeSession;
  if (!active?.token || !active?.userid) return [];

  try {
    const res = await requestJson<any>(
      `/get/mycourseweb?userid=${encodeURIComponent(active.userid)}`,
      { session: active }
    );
    const rows = Array.isArray(res?.data) ? res.data : [];
    if (rows.length > 0) {
      return rows.filter((c: any) => c?.id).map((c: any) => mapClassxCourseToBatch(c, true));
    }
  } catch {
    // try fallback endpoint below
  }

  try {
    const res2 = await requestJson<any>(
      `/get/mycoursev2?userid=${encodeURIComponent(active.userid)}`,
      { session: active }
    );
    const rows2 = Array.isArray(res2?.data) ? res2.data : [];
    return rows2.filter((c: any) => c?.id).map((c: any) => mapClassxCourseToBatch(c, true));
  } catch {
    return [];
  }
}

export async function fetchAllAppCatalogCourses(): Promise<Batch[]> {
  try {
    const res = await requestJson<any>('/get/courselist?exam_id=&exam_name=&start=-1');
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows
      .filter((c: any) => c?.id && c?.course_name)
      .map((c: any) => mapClassxCourseToBatch(c, false));
  } catch {
    return [];
  }
}

export async function fetchAppFreeContent(courseId: string): Promise<Lecture[]> {
  try {
    const res = await requestJson<any>(
      `/get/course_class_freecontentv2?courseid=${encodeURIComponent(courseId)}&start=0&folder_wise_course=0`
    );
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows.map((item: any) => ({ ...item, fromSachinApp: true }));
  } catch {
    return [];
  }
}

export async function fetchAppSubjects(
  courseId: string,
  session?: SachinUserSession | null
): Promise<{ subjects: Subject[]; authRequired: boolean }> {
  const active = session ?? activeSession;
  try {
    const res = await requestJson<any>(
      `/get/allsubjectfrmlivecourseclass?courseid=${encodeURIComponent(courseId)}&start=-1`,
      { session: active }
    );
    if (Number(res?.status) === 401 || /invalid token|unauthorized/i.test(String(res?.msg || res?.message || ''))) {
      return { subjects: [], authRequired: true };
    }
    const rows = Array.isArray(res?.data) ? res.data : [];
    const sorted = rows.sort((a: Subject, b: Subject) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0));
    return { subjects: sorted, authRequired: false };
  } catch (err: any) {
    if (err?.status === 401 || /unauthorized|token/i.test(String(err?.message || ''))) {
      return { subjects: [], authRequired: true };
    }
    return { subjects: [], authRequired: false };
  }
}

export async function fetchAppTopics(
  courseId: string,
  subjectId: string,
  session?: SachinUserSession | null
): Promise<Topic[]> {
  const active = session ?? activeSession;
  if (!active?.token) return [];
  try {
    const res = await requestJson<any>(
      `/get/alltopicfrmlivecourseclass?courseid=${encodeURIComponent(courseId)}&subjectid=${encodeURIComponent(subjectId)}&start=-1`,
      { session: active }
    );
    const rows = Array.isArray(res?.data) ? res.data : [];
    return rows.sort((a: Topic, b: Topic) => (Number(a.sortingparam) || 0) - (Number(b.sortingparam) || 0));
  } catch {
    return [];
  }
}

export async function fetchAppVideos(
  courseId: string,
  subjectId: string,
  topicId: string,
  session?: SachinUserSession | null
): Promise<Lecture[]> {
  const active = session ?? activeSession;
  if (!active?.token) return [];

  try {
    // 1. Check concepts under topic first
    const conceptsRes = await requestJson<any>(
      `/get/allconceptfrmlivecourseclass?courseid=${encodeURIComponent(courseId)}&subjectid=${encodeURIComponent(subjectId)}&topicid=${encodeURIComponent(topicId)}&start=-1`,
      { session: active }
    );
    const concepts = Array.isArray(conceptsRes?.data) ? conceptsRes.data : [];
    const conceptIds: string[] =
      concepts.length > 0
        ? concepts.map((c: any) => String(c.conceptid || c.id || '-1'))
        : ['-1'];

    const allLectures: Lecture[] = [];
    const seenIds = new Set<string>();

    const batches = await Promise.all(
      conceptIds.slice(0, 12).map(async (cid) => {
        try {
          const vRes = await requestJson<any>(
            `/get/livecourseclassbycoursesubtopconceptapiv3?courseid=${encodeURIComponent(courseId)}&subjectid=${encodeURIComponent(subjectId)}&topicid=${encodeURIComponent(topicId)}&conceptid=${encodeURIComponent(cid)}&windowsapp=0&start=-1`,
            { session: active }
          );
          return Array.isArray(vRes?.data) ? vRes.data : [];
        } catch {
          return [];
        }
      })
    );

    for (const list of batches) {
      for (const item of list) {
        const key = String(item?.id || item?.Title || Math.random());
        if (!seenIds.has(key)) {
          seenIds.add(key);
          allLectures.push({ ...item, fromSachinApp: true });
        }
      }
    }

    return allLectures;
  } catch {
    return [];
  }
}

export async function fetchAppVideoDetails(
  courseId: string,
  videoId: string,
  session?: SachinUserSession | null
): Promise<Lecture | null> {
  const active = session ?? activeSession;
  if (!active?.token) return null;

  try {
    const res = await requestJson<any>(
      `/get/fetchVideoDetailsById?course_id=${encodeURIComponent(courseId)}&video_id=${encodeURIComponent(videoId)}&ytflag=0&folder_wise_course=0`,
      { session: active }
    );
    if (res?.data && typeof res.data === 'object') {
      return { ...res.data, fromSachinApp: true };
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchAppLiveUpcoming(
  courseId: string,
  session?: SachinUserSession | null
): Promise<LiveUpcomingVideo[]> {
  const active = session ?? activeSession;
  if (!active?.token) return [];
  try {
    const res = await requestJson<any>(
      `/get/live_upcoming_course_classv2?courseid=${encodeURIComponent(courseId)}&start=-1`,
      { session: active }
    );
    const data = res?.data;
    const out: LiveUpcomingVideo[] = [];
    if (Array.isArray(data)) {
      return data.map((v: any) => ({ ...v, fromSachinApp: true }));
    }
    if (data && typeof data === 'object') {
      if (Array.isArray(data.live)) {
        out.push(...data.live.map((v: any) => ({ ...v, is_live: true, fromSachinApp: true })));
      }
      if (Array.isArray(data.upcoming)) {
        out.push(...data.upcoming.map((v: any) => ({ ...v, is_live: false, fromSachinApp: true })));
      }
    }
    return out;
  } catch {
    return [];
  }
}
