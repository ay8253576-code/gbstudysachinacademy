export type ThemeMode = 'LIGHT' | 'DARK' | 'SYSTEM';

export interface Batch {
  course_id: string;
  title: string;
  thumbnail: string;
}

export interface CourseInfo {
  course_id?: string | number;
  course_name?: string;
  title?: string;
  thumbnail?: string;
  course_thumbnail?: string;
  banner?: string;
  folder_wise_course?: string | number;
  description?: string;
  price?: string | number;
  mrp?: string | number;
}

export interface ContentItem {
  id?: string | number;
  parent_id?: string | number;
  course_id?: string | number;
  subject_id?: string | number;
  subjectid?: string | number;
  topic_id?: string | number;
  topicid?: string | number;
  concept_id?: string | number;
  title?: string;
  Title?: string;
  subject_name?: string;
  topic_name?: string;
  description?: string;
  material_type?: string;
  thumbnail?: string;
  subject_logo?: string;
  topic_logo?: string;
  image?: string;
  cover?: string;
  date_and_time?: string;
  event_date?: string;
  duration?: string;
  duration_secs?: number;
  videos_count?: number;
  files_count?: number;
  url?: string;
  file_link?: string;
  download_link?: string;
  download_links?: unknown[];
  pdf_link?: string;
  pdf_link2?: string;
  pdf_summary_link?: string;
  live_status?: string | number;
  _bucket?: 'live' | 'upcoming';
}

export type ContentType =
  | 'SUBJECT'
  | 'TOPIC'
  | 'FOLDER'
  | 'VIDEO'
  | 'PDF'
  | 'IMAGE'
  | 'LIVE';

export interface BreadcrumbNode {
  view: 'subjects' | 'topics' | 'content' | 'folder';
  title: string;
  subjectId?: string;
  topicId?: string;
  conceptId?: string;
  parentId?: string;
}

export interface UserSession {
  phone: string;
  user: string;
  token: string;
  loggedInAt: number;
}

export interface HistoryItem {
  id: string;
  type: 'video' | 'notes';
  courseId: string;
  contentId: string;
  title: string;
  batchTitle: string;
  thumbnail: string;
  pdfUrl?: string;
  watchedAt: number;
}

export interface ToastItem {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}
