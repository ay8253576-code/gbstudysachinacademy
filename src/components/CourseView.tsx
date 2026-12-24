import React, { useState, useEffect } from 'react';
import {
  FileText,
  ChevronRight,
  Clock3,
  Play,
  Share2,
  Bell,
  Video,
  BookmarkPlus,
  Check,
  FolderOpen,
  Sparkles,
  LogIn,
} from 'lucide-react';
import { Batch, Subject, Topic, Lecture, LiveUpcomingVideo, SachinUserSession } from '../types';
import {
  fetchCourseSubjectsWithStatus,
  fetchTopics,
  fetchVideos,
  fetchLiveUpcoming,
  fetchPreviousLiveVideos,
  parseVideoStreams,
  extractPdfUrl,
} from '../services/api';
import { APP_LOGO, TELEGRAM_URL } from './TelegramModal';

interface CourseViewProps {
  batch: Batch;
  enrolled: boolean;
  onToggleEnroll: (batch: Batch) => void;
  onSelectLecture: (lecture: Lecture, allTopicLectures: Lecture[]) => void;
  onOpenPdf: (title: string, pdfUrl: string, lecture?: Lecture) => void;
  onNotify: (msg: string) => void;
  onBackToBatches?: () => void;
  sachinUser?: SachinUserSession | null;
  onOpenLogin?: () => void;
}

function getSubjectIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes('notice')) return '📢';
  if (n.includes('physic')) return '📐';
  if (n.includes('botany')) return '🌱';
  if (n.includes('zool')) return '🐳';
  if (n.includes('chem')) return '⚛️';
  if (n.includes('math')) return '🔢';
  if (n.includes('biol')) return '🧬';
  if (n.includes('sanskrit') || n.includes('hindi') || n.includes('english') || n.includes('lang')) return '📖';
  if (n.includes('cdp') || n.includes('pedagogy') || n.includes('psych')) return '🧠';
  if (n.includes('sst') || n.includes('social') || n.includes('history') || n.includes('geo')) return '🌍';
  return '📚';
}

function formatDuration(dur?: string | number): string | null {
  if (!dur) return null;
  if (typeof dur === 'string' && /[a-zA-Z:]/.test(dur)) return dur;
  const num = Number(dur);
  if (!Number.isFinite(num) || num <= 0) return String(dur);
  const h = Math.floor(num / 3600);
  const m = Math.floor((num % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${num}s`;
}

function getLecturePdf(lec: Lecture): string | undefined {
  if (lec.pdf_link) return lec.pdf_link;
  if (lec.pdf_link2) return lec.pdf_link2;
  if (lec.material_type?.toUpperCase() === 'PDF' && lec.file_link) return lec.file_link;
  return undefined;
}

function isPdfOnlyLecture(lec: Lecture): boolean {
  if (lec.material_type?.toUpperCase() === 'PDF') return true;
  if (lec.is_live) return false;
  const pdf = getLecturePdf(lec);
  if (!pdf) return false;
  if (parseVideoStreams(lec).length > 0) return false;
  const hasDur = Boolean(lec.duration && Number(lec.duration) > 0);
  const rawFile = lec.file_link ? extractPdfUrl(lec.file_link).toLowerCase() : '';
  return !hasDur && !lec.video_player_url && (!rawFile || rawFile.includes('.pdf'));
}

export const CourseView: React.FC<CourseViewProps> = ({
  batch,
  enrolled,
  onToggleEnroll,
  onSelectLecture,
  onOpenPdf,
  onNotify,
  onBackToBatches,
  sachinUser,
  onOpenLogin,
}) => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [authRequired, setAuthRequired] = useState<boolean>(false);
  const [loadingSubjects, setLoadingSubjects] = useState<boolean>(true);

  const [viewLevel, setViewLevel] = useState<'subjects' | 'chapters' | 'lectures'>('subjects');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);

  const [topics, setTopics] = useState<Topic[]>([]);
  const [loadingTopics, setLoadingTopics] = useState<boolean>(false);

  const [topicLectures, setTopicLectures] = useState<Record<string, Lecture[]>>({});
  const [loadingLectures, setLoadingLectures] = useState<boolean>(false);

  // Top Tabs matching reference course header tabs
  const [activeTab, setActiveTab] = useState<'classes' | 'live' | 'notes_hub' | 'overview'>('classes');

  // Chapter Sub-tabs
  const [activeChapterTab, setActiveChapterTab] = useState<'all' | 'lectures' | 'notes'>('all');

  const [liveVideos, setLiveVideos] = useState<LiveUpcomingVideo[]>([]);
  const [previousLiveVideos, setPreviousLiveVideos] = useState<Lecture[]>([]);
  const [loadingLive, setLoadingLive] = useState<boolean>(false);

  // Reset navigation when batch changes
  useEffect(() => {
    setViewLevel('subjects');
    setSelectedSubject(null);
    setSelectedTopic(null);
    setActiveTab('classes');
  }, [batch.id]);

  // 1. Fetch Subjects & Live Schedules (also refreshes when user signs into Sachin Academy)
  useEffect(() => {
    let isMounted = true;
    setLoadingSubjects(true);
    fetchCourseSubjectsWithStatus(batch.id)
      .then((res) => {
        if (isMounted) {
          setSubjects(res.subjects);
          setAuthRequired(res.authRequired);
          setLoadingSubjects(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoadingSubjects(false);
      });

    setLoadingLive(true);
    Promise.all([
      fetchLiveUpcoming(batch.id),
      fetchPreviousLiveVideos(batch.id),
    ])
      .then(([lives, previous]) => {
        if (isMounted) {
          setLiveVideos(lives);
          setPreviousLiveVideos(previous);
          setLoadingLive(false);
        }
      })
      .catch(() => {
        if (isMounted) setLoadingLive(false);
      });

    return () => {
      isMounted = false;
    };
  }, [batch.id, sachinUser?.userid]);

  const handleSelectSubject = (subject: Subject) => {
    setSelectedSubject(subject);
    setViewLevel('chapters');
    setLoadingTopics(true);
    fetchTopics(batch.id, subject.subjectid)
      .then((data) => {
        setTopics(data);
        setLoadingTopics(false);
      })
      .catch(() => {
        setLoadingTopics(false);
      });
  };

  const handleSelectTopic = (topic: Topic) => {
    if (!selectedSubject) return;
    setSelectedTopic(topic);
    setViewLevel('lectures');
    setActiveChapterTab('all');

    if (topicLectures[topic.topicid] && topicLectures[topic.topicid].length > 0) {
      return;
    }

    setLoadingLectures(true);
    fetchVideos(batch.id, selectedSubject.subjectid, topic.topicid)
      .then((data) => {
        setTopicLectures((prev) => ({ ...prev, [topic.topicid]: data }));
        setLoadingLectures(false);
      })
      .catch(() => {
        setLoadingLectures(false);
      });
  };

  const handleBreadcrumbClick = (level: 'subjects' | 'chapters') => {
    if (level === 'subjects') {
      setViewLevel('subjects');
      setSelectedSubject(null);
      setSelectedTopic(null);
    } else if (level === 'chapters') {
      setViewLevel('chapters');
      setSelectedTopic(null);
    }
  };

  const handleShareBatch = () => {
    if (navigator.share) {
      navigator
        .share({
          title: batch.course_name,
          text: `Watch free classes for ${batch.course_name} on GB STUDY!`,
          url: window.location.href,
        })
        .catch(() => {});
    } else {
      navigator.clipboard?.writeText(window.location.href);
      onNotify('Batch link copied to clipboard!');
    }
  };

  const currentLectures = selectedTopic ? topicLectures[selectedTopic.topicid] || [] : [];
  const videoLectures = currentLectures.filter((l) => !isPdfOnlyLecture(l));
  const lecturesWithNotes = currentLectures.filter((l) => Boolean(getLecturePdf(l)));
  const allLiveAndPrevious = [...liveVideos, ...previousLiveVideos];

  // Skeleton folder grid matching reference
  const renderFolderSkeleton = () => (
    <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
      <div className="skeleton-shimmer mb-4 h-6 w-32 rounded" />
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center gap-3 rounded-lg border bg-background p-3 divshadow sm:p-4"
          >
            <div className="skeleton-shimmer h-10 w-10 shrink-0 rounded-md" />
            <div className="flex-1 space-y-2">
              <div className="skeleton-shimmer h-4 w-3/4 rounded" />
              <div className="skeleton-shimmer h-3 w-1/2 rounded" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  // Skeleton video grid matching reference
  const renderContentSkeleton = () => (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, idx) => (
        <article key={idx} className="overflow-hidden rounded-xl border bg-background divshadow">
          <div className="skeleton-shimmer aspect-video w-full" />
          <div className="space-y-3 p-4">
            <div className="skeleton-shimmer h-4 w-4/5 rounded" />
            <div className="skeleton-shimmer h-9 w-full rounded" />
          </div>
        </article>
      ))}
    </div>
  );

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-hidden px-3 py-5 sm:p-5">
      {/* Top Course Banner & Tab Navigation matching /study/nexttoppers/[courseId] */}
      <div className="rounded-[20px_20px_0_0] border bg-background">
        <div className="overflow-hidden rounded-[20px_20px_0_0]">
          <div className="bg-[#7363FC] bg-[url('/assets/img/descriptionHeader.svg')] bg-cover bg-center bg-no-repeat px-4 py-6 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">
                  {batch.category || 'GB STUDY Batch'} · {batch.language || 'Hindi & English'}
                </p>
                <h1 className="p-2 pt-1 text-xl font-bold text-white sm:text-2xl">
                  {batch.course_name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 px-2">
                <button
                  type="button"
                  onClick={() => onToggleEnroll(batch)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    enrolled
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : 'bg-green-400 text-white hover:bg-green-500'
                  }`}
                >
                  {enrolled ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
                  <span>{enrolled ? 'Enrolled' : 'Enroll Now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareBatch}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/25 transition-colors cursor-pointer"
                >
                  <Share2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Tab Strip matching reference */}
        <div className="flex min-w-0 w-full items-center px-0 divshadow">
          <div className="mx-3 flex min-w-0 max-w-full gap-5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveTab('classes');
              }}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all cursor-pointer ${
                activeTab === 'classes'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              🎁 All Classes
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all cursor-pointer ${
                activeTab === 'live'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              🔴 Live Classes
              {liveVideos.length > 0 && (
                <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {liveVideos.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notes_hub')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all cursor-pointer ${
                activeTab === 'notes_hub'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              📝 Notes &amp; DPPs
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all cursor-pointer ${
                activeTab === 'overview'
                  ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                  : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
              }`}
            >
              Batch Info
            </button>
          </div>
        </div>
      </div>

      {/* Main Container below header */}
      <div className="container mx-auto min-w-0 max-w-full px-0 py-6">
        {/* ================= TAB: ALL CLASSES ================= */}
        {activeTab === 'classes' && (
          <>
            {/* Interactive Breadcrumb matching reference */}
            {viewLevel !== 'subjects' && (
              <div className="mb-4 flex flex-wrap items-center gap-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => handleBreadcrumbClick('subjects')}
                  className="text-[#5a4bda] hover:underline dark:text-[#29ff94] cursor-pointer"
                >
                  Subjects
                </button>

                {selectedSubject && (
                  <div className="flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <button
                      type="button"
                      onClick={() => handleBreadcrumbClick('chapters')}
                      className={
                        viewLevel === 'chapters'
                          ? 'font-semibold text-foreground'
                          : 'text-[#5a4bda] hover:underline dark:text-[#29ff94] cursor-pointer'
                      }
                    >
                      {selectedSubject.subject_name}
                    </button>
                  </div>
                )}

                {selectedTopic && viewLevel === 'lectures' && (
                  <div className="flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-semibold text-foreground">
                      {selectedTopic.topic_name}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* LEVEL 1: SUBJECTS */}
            {viewLevel === 'subjects' && (
              loadingSubjects ? (
                renderFolderSkeleton()
              ) : subjects.length === 0 ? (
                <div className="rounded-xl border bg-background p-8 text-center divshadow space-y-3">
                  <FolderOpen className="mx-auto h-10 w-10 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">
                    {sachinUser
                      ? 'No subjects found in your Sachin Academy account for this batch.'
                      : 'Login with Sachin Academy to unlock this batch.'}
                  </p>
                  <p className="mx-auto max-w-md text-xs text-muted-foreground">
                    {sachinUser
                      ? `Signed in as ${sachinUser.name}. This batch may not be purchased on your Sachin Academy account yet.`
                      : 'Sign in using your real Sachin Academy app account (Phone/Email + Password or OTP) to access all purchased lectures and PDFs.'}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    {!sachinUser && onOpenLogin && (
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#5a4bda] px-4 py-2 text-xs font-semibold text-white hover:bg-[#493bc8] transition-colors cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Sachin Academy Login</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLoadingSubjects(true);
                        fetchCourseSubjectsWithStatus(batch.id)
                          .then((res) => {
                            setSubjects(res.subjects);
                            setAuthRequired(res.authRequired);
                            setLoadingSubjects(false);
                          })
                          .catch(() => setLoadingSubjects(false));
                      }}
                      className="rounded-md bg-green-400 px-4 py-2 text-xs font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                    >
                      Retry Loading
                    </button>
                    {onBackToBatches && (
                      <button
                        type="button"
                        onClick={onBackToBatches}
                        className="rounded-md border border-input bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                      >
                        Browse Active Batches
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {authRequired && !sachinUser && onOpenLogin && (
                    <div className="flex flex-col gap-3 rounded-xl border border-[#5a4bda]/30 bg-[#5a4bda]/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-foreground">
                          Unlock Full Batch Lectures &amp; PDFs
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Free demo classes are unlocked below. Sign in with your Sachin Academy app account to load full course subjects.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenLogin}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#5a4bda] px-4 py-2 text-xs font-semibold text-white hover:bg-[#493bc8] transition-colors cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Login with Sachin Academy</span>
                      </button>
                    </div>
                  )}

                  <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
                    <h2 className="mb-4 text-lg font-semibold sm:text-xl">Subjects</h2>
                    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                      {subjects.map((sub) => (
                        <div
                          key={sub.subjectid}
                          onClick={() => handleSelectSubject(sub)}
                          className="divshadow flex min-w-0 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg border bg-background p-3 transition-shadow hover:shadow-md sm:p-4"
                        >
                          <div className="shrink-0 flex h-10 w-10 items-center justify-center rounded-md bg-muted/60 text-xl">
                            {sub.subject_logo ? (
                              <img
                                src={sub.subject_logo}
                                alt={sub.subject_name}
                                className="h-10 w-10 rounded-md object-contain"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <span>{getSubjectIcon(sub.subject_name)}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="block w-full truncate text-sm font-semibold text-foreground sm:text-base">
                              {sub.subject_name}
                            </p>
                            <p className="text-xs text-muted-foreground">View Chapters</p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )
            )}

            {/* LEVEL 2: CHAPTERS */}
            {viewLevel === 'chapters' && selectedSubject && (
              loadingTopics ? (
                renderFolderSkeleton()
              ) : topics.length === 0 ? (
                <div className="rounded-xl border bg-background p-8 text-center divshadow">
                  <p className="text-sm text-muted-foreground">
                    No chapters found under {selectedSubject.subject_name}.
                  </p>
                </div>
              ) : (
                <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
                  <h2 className="mb-4 text-lg font-semibold sm:text-xl">Chapters</h2>
                  <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {topics.map((topic) => (
                      <div
                        key={topic.topicid}
                        onClick={() => handleSelectTopic(topic)}
                        className="divshadow flex min-w-0 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg border bg-background p-3 transition-shadow hover:shadow-md sm:p-4"
                      >
                        <div className="shrink-0 flex h-10 w-10 items-center justify-center rounded-md bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94] text-lg font-bold">
                          {getSubjectIcon(topic.topic_name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className="block w-full truncate text-sm font-semibold text-foreground sm:text-base"
                            title={topic.topic_name}
                          >
                            {topic.topic_name}
                          </p>
                          <p className="text-xs text-muted-foreground">Open content</p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </div>
                    ))}
                  </div>
                </section>
              )
            )}

            {/* LEVEL 3: CONTENT (LECTURES & NOTES) */}
            {viewLevel === 'lectures' && selectedTopic && (
              <div className="space-y-6">
                {/* Filter Sub-tabs */}
                <div className="flex items-center gap-4 border-b overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setActiveChapterTab('all')}
                    className={`whitespace-nowrap border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeChapterTab === 'all'
                        ? 'border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    All Content ({currentLectures.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveChapterTab('lectures')}
                    className={`whitespace-nowrap border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeChapterTab === 'lectures'
                        ? 'border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Videos ({videoLectures.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveChapterTab('notes')}
                    className={`whitespace-nowrap border-b-2 px-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      activeChapterTab === 'notes'
                        ? 'border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Study Notes ({lecturesWithNotes.length})
                  </button>
                </div>

                {loadingLectures ? (
                  renderContentSkeleton()
                ) : currentLectures.length === 0 ? (
                  <div className="rounded-xl border bg-background p-8 text-center divshadow">
                    <p className="text-sm text-muted-foreground">No content available here.</p>
                  </div>
                ) : (
                  <>
                    {/* Video Lectures Section */}
                    {((activeChapterTab === 'all' && videoLectures.length > 0) ||
                      activeChapterTab === 'lectures') && (
                      <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
                        <h2 className="mb-4 text-lg font-semibold">Lectures</h2>
                        {videoLectures.length === 0 ? (
                          <div className="py-8 text-center text-sm text-muted-foreground">
                            No video lectures in this chapter — open Study Notes below for PDFs.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {videoLectures.map((lec, idx) => {
                              const thumb = lec.thumbnail || batch.course_thumbnail || APP_LOGO;
                              const durText = formatDuration(lec.duration);
                              const pdf = getLecturePdf(lec);
                              return (
                                <article
                                  key={lec.id || idx}
                                  className="overflow-hidden rounded-xl border bg-background divshadow transition hover:shadow-md flex flex-col justify-between"
                                >
                                  <div
                                    onClick={() => onSelectLecture(lec, videoLectures)}
                                    className="relative aspect-video w-full overflow-hidden bg-muted/40 cursor-pointer group"
                                  >
                                    <img
                                      src={thumb}
                                      alt={lec.Title}
                                      className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = APP_LOGO;
                                      }}
                                    />
                                    <div className="absolute inset-0 grid place-items-center bg-black/15 group-hover:bg-black/25 transition-colors">
                                      <div className="grid h-12 w-12 place-items-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-transform group-hover:scale-110">
                                        <Play className="h-6 w-6 fill-current ml-0.5" />
                                      </div>
                                    </div>
                                  </div>

                                  <div className="p-4 flex-1 flex flex-col justify-between">
                                    <div>
                                      <h3
                                        onClick={() => onSelectLecture(lec, videoLectures)}
                                        className="line-clamp-2 text-sm font-semibold sm:text-base cursor-pointer hover:text-[#5a4bda] dark:hover:text-[#29ff94] transition-colors"
                                        title={lec.Title}
                                      >
                                        {lec.Title}
                                      </h3>
                                      {(durText || lec.date_and_time) && (
                                        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                          <Clock3 className="h-3.5 w-3.5 shrink-0" />
                                          <span>{durText || lec.date_and_time}</span>
                                        </p>
                                      )}
                                    </div>

                                    <div className="mt-4 flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => onSelectLecture(lec, videoLectures)}
                                        className="inline-flex flex-1 min-w-[100px] h-10 items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                                      >
                                        <Play className="h-4 w-4 fill-current" />
                                        <span>Watch</span>
                                      </button>
                                      {pdf && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenPdf(lec.Title, pdf, lec)}
                                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-input bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                                        >
                                          <FileText className="h-4 w-4 text-[#5a4bda] dark:text-[#29ff94]" />
                                          <span>Notes</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}

                    {/* Study Notes Cards matching reference Note Card */}
                    {((activeChapterTab === 'all' && lecturesWithNotes.length > 0) ||
                      activeChapterTab === 'notes') && (
                      <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
                        <h2 className="mb-4 text-lg font-semibold">Study Notes &amp; PDFs</h2>
                        {lecturesWithNotes.length === 0 ? (
                          <div className="py-8 text-center space-y-3">
                            <p className="text-sm text-muted-foreground">
                              No separate PDF notes listed in this chapter.
                            </p>
                            <a
                              href={TELEGRAM_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                            >
                              Join Telegram for Notes
                            </a>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {lecturesWithNotes.map((lec, idx) => {
                              const pdf = getLecturePdf(lec)!;
                              return (
                                <article
                                  key={`note-${lec.id || idx}`}
                                  className="group overflow-hidden rounded-xl border bg-background p-4 divshadow transition hover:-translate-y-0.5 hover:shadow-md"
                                >
                                  <div className="flex items-start gap-3">
                                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                                      <FileText className="h-6 w-6" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                                        Study Note PDF
                                      </p>
                                      <h3
                                        className="mt-1 line-clamp-2 text-sm font-semibold sm:text-base"
                                        title={lec.Title}
                                      >
                                        {lec.Title}
                                      </h3>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onOpenPdf(lec.Title, pdf, lec)}
                                    className="mt-4 flex w-full items-center justify-between rounded-lg border bg-foreground/[0.03] px-3 py-2.5 text-sm font-medium transition hover:bg-foreground/[0.07] cursor-pointer"
                                  >
                                    <span>Open PDF</span>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                                  </button>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* ================= TAB: LIVE CLASSES ================= */}
        {activeTab === 'live' && (
          loadingLive ? (
            renderContentSkeleton()
          ) : allLiveAndPrevious.length === 0 ? (
            <div className="rounded-xl border bg-background p-8 text-center divshadow space-y-3">
              <Video className="mx-auto h-10 w-10 text-muted-foreground/60" />
              <p className="text-sm font-medium text-foreground">No live or upcoming classes right now.</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Live lectures play right inside GB STUDY on scheduled time. Join Telegram for instant alerts.
              </p>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                <span>Get Live Alerts</span>
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {allLiveAndPrevious.map((lv, idx) => {
                const isLiveNow = Boolean(lv.is_live);
                const thumb = lv.thumbnail || batch.course_thumbnail || APP_LOGO;
                const title = lv.Title || (lv as LiveUpcomingVideo).title || 'Live Lecture';
                return (
                  <article
                    key={lv.id || idx}
                    className="overflow-hidden rounded-xl border bg-background divshadow transition hover:shadow-md"
                  >
                    <div className="relative aspect-video overflow-hidden bg-muted/40">
                      <img
                        src={thumb}
                        alt={title}
                        className="h-full w-full object-contain"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = APP_LOGO;
                        }}
                      />
                      <span
                        className={`absolute left-2 top-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${
                          isLiveNow ? 'bg-red-600' : 'bg-gray-600'
                        }`}
                      >
                        {isLiveNow ? 'LIVE' : 'Recorded / Upcoming'}
                      </span>
                    </div>

                    <div className="p-4">
                      <h3 className="line-clamp-2 text-sm font-semibold">{title}</h3>
                      {lv.date_and_time && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock3 className="h-3.5 w-3.5" />
                          <span>{lv.date_and_time}</span>
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectLecture({ ...lv, Title: title }, allLiveAndPrevious)}
                        className="mt-4 inline-flex w-full h-10 items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>{isLiveNow ? 'Watch Live' : 'Open Class'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        )}

        {/* ================= TAB: NOTES & DPPs HUB ================= */}
        {activeTab === 'notes_hub' && (
          <div className="rounded-xl border bg-background p-6 divshadow space-y-4">
            <div className="flex items-start gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                <FileText className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Chapter Notes &amp; Practice DPPs</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Open any Subject → Chapter inside <strong>All Classes</strong> to access downloadable PDF handouts alongside every lecture. Additional DPPs and test keys are also shared on our Telegram channel.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('classes')}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent transition-colors cursor-pointer"
              >
                Browse Chapter Notes
              </button>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
              >
                Open Telegram Notes
              </a>
            </div>
          </div>
        )}

        {/* ================= TAB: BATCH INFO / OVERVIEW ================= */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <article className="rounded-xl border bg-background p-5 divshadow space-y-2">
              <div className="flex items-center gap-2 text-[#5a4bda] dark:text-[#29ff94] font-semibold text-sm">
                <Sparkles className="h-4 w-4" />
                <span>About Batch</span>
              </div>
              <h3 className="font-semibold text-base">{batch.course_name}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {batch.description ||
                  `Complete structured preparation for ${batch.course_name} with full HD video lectures, downloadable PDF notes, and live classroom support.`}
              </p>
            </article>

            <article className="rounded-xl border bg-background p-5 divshadow space-y-2">
              <div className="flex items-center gap-2 text-[#5a4bda] dark:text-[#29ff94] font-semibold text-sm">
                <Clock3 className="h-4 w-4" />
                <span>Schedule &amp; Validity</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Starts on: <strong className="text-foreground">{batch.startDate || '15 Apr 2026'}</strong>
              </p>
              <p className="text-sm text-muted-foreground">
                Valid till: <strong className="text-foreground">{batch.endDate || '01 Jul 2027'}</strong>
              </p>
              <p className="text-sm text-muted-foreground">
                Language: <strong className="text-foreground">{batch.language || 'Hindi & English'}</strong>
              </p>
            </article>

            <article className="rounded-xl border bg-background p-5 divshadow space-y-3">
              <div className="flex items-center gap-2 text-[#5a4bda] dark:text-[#29ff94] font-semibold text-sm">
                <Bell className="h-4 w-4" />
                <span>Community &amp; Support</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Join the official GB STUDY Telegram channel for instant lecture notifications and doubt solving.
              </p>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full h-10 items-center justify-center rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
              >
                Join GB STUDY Telegram
              </a>
            </article>
          </div>
        )}
      </div>
    </div>
  );
};
