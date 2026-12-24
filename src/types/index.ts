export interface Batch {
  id: string;
  course_name: string;
  course_thumbnail: string;
  category?: string;
  description?: string;
  faculty?: string;
  language?: string;
  targetAudience?: string;
  startDate?: string;
  endDate?: string;
  originalPrice?: string;
  isNew?: boolean;
  isArchived?: boolean;
  isUnlocked?: boolean;
  isPurchased?: boolean;
  isDonated?: boolean;
  donatedBy?: string;
  donatedAt?: number;
  source?: 'maxx' | 'sachinapp' | 'donated';
  price?: string;
  mrp?: string;
}

export interface SachinUserSession {
  userid: string;
  token: string;
  name: string;
  email?: string;
  phone?: string;
  username?: string;
  state?: string;
  photo?: string;
  deviceId: string;
}

export interface DonatedBatchBundle {
  batch: Batch;
  subjects: Subject[];
  topicsBySubject: Record<string, Topic[]>;
  lecturesByTopic: Record<string, Lecture[]>;
  liveVideos?: LiveUpcomingVideo[];
  donatedAt: number;
  donorLabel: string;
  lectureCount: number;
  noteCount: number;
}

export interface Subject {
  subjectid: string;
  subject_name: string;
  subject_logo: string;
  sortingparam?: string | number;
  is_paid?: string;
}

export interface Topic {
  topicid: string;
  topic_name: string;
  topic_logo?: string;
  sortingparam?: string | number;
}

export interface DownloadLink {
  path?: string;
  backup_url?: string;
  backup_url2?: string;
  quality?: string;
  bitrate?: string;
}

export interface LivestreamLink {
  path?: string;
  quality?: string;
}

export interface EncryptedLink {
  path?: string;
  key?: string;
  quality?: string;
  bitrate?: string;
}

export interface Lecture {
  id: string;
  Title: string;
  material_type?: string;
  file_link?: string;
  download_link?: string;
  download_links?: DownloadLink[];
  livestream_links?: LivestreamLink[];
  encrypted_links?: EncryptedLink[];
  video_player_url?: string;
  video_player_lower_url?: string;
  download_url_higher_version?: string;
  download_url_lower_version?: string;
  pdf_link?: string;
  pdf_link2?: string;
  is_pdf_encrypted?: string | number;
  pdf_encryption_key?: string;
  pdf_encryption_version?: string | number;
  is_pdf2_encrypted?: string | number;
  pdf2_encryption_key?: string;
  duration?: string | number;
  topic_name?: string;
  subject_name?: string;
  hls_stream_type?: string;
  enc_type?: string;
  uhs_version?: string;
  is_live?: boolean;
  live_status?: string | number;
  date_and_time?: string;
  start_date?: string;
  end_date?: string;
  faculty_name?: string;
  thumbnail?: string;
  exam?: string;
  fromSachinApp?: boolean;
}

export interface VideoStream {
  label: string;
  url: string;
  isM3u8: boolean;
}

export interface TimedNote {
  id: string;
  videoId: string;
  timeSeconds: number;
  formattedTime: string;
  text: string;
  createdAt: number;
}

export interface LiveUpcomingVideo extends Lecture {
  title?: string;
}

export type ThemeMode = 'LIGHT' | 'DARK' | 'SYSTEM';

export type AppView =
  | 'study'
  | 'batches'
  | 'mybatches'
  | 'history'
  | 'contact'
  | 'course'
  | 'player';

export interface HistoryItem {
  id: string;
  type: 'lecture' | 'note';
  title: string;
  batchId: string;
  batchName: string;
  thumbnail?: string;
  watchedAt: number;
  lecture?: Lecture;
  playlist?: Lecture[];
  pdfUrl?: string;
  isPdfEncrypted?: boolean | string | number;
  pdfEncryptionKey?: string;
}
