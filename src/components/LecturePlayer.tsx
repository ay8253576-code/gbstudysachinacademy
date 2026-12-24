import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  FileText,
  Send,
  Clock,
  Download,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  BookOpen,
} from 'lucide-react';
import { Batch, Lecture, TimedNote, VideoStream } from '../types';
import {
  fetchVideoDetails,
  parseVideoStreams,
  extractPdfUrl,
} from '../services/api';
import { TELEGRAM_URL } from './TelegramModal';
import { VideoPlayer } from './VideoPlayer';

interface LecturePlayerProps {
  batch: Batch;
  lecture: Lecture;
  playlist: Lecture[];
  onBack: () => void;
  onSelectLecture: (lec: Lecture) => void;
  onOpenPdf: (title: string, pdfUrl: string, lecture?: Lecture) => void;
}

export const LecturePlayer: React.FC<LecturePlayerProps> = ({
  batch,
  lecture,
  playlist,
  onBack,
  onSelectLecture,
  onOpenPdf,
}) => {
  const [availableStreams, setAvailableStreams] = useState<VideoStream[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<string>('');
  const [pdfLink, setPdfLink] = useState<string>('');
  const [resolvedLecture, setResolvedLecture] = useState<Lecture>(lecture);
  const [isLiveWaiting, setIsLiveWaiting] = useState<boolean>(false);
  const [retryCountdown, setRetryCountdown] = useState<number>(15);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState<number>(0);
  const seekToRef = useRef<((time: number) => void) | null>(null);

  const [activeTab, setActiveTab] = useState<'playlist' | 'notes'>('playlist');
  const [notes, setNotes] = useState<TimedNote[]>([]);
  const [newNoteText, setNewNoteText] = useState<string>('');

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  useEffect(() => {
    const storageKey = `gb_study_notes_${lecture.id}`;
    try {
      const saved = localStorage.getItem(storageKey);
      setNotes(saved ? JSON.parse(saved) : []);
    } catch {
      setNotes([]);
    }
  }, [lecture.id]);

  const saveNotes = (updated: TimedNote[]) => {
    setNotes(updated);
    try {
      localStorage.setItem(`gb_study_notes_${lecture.id}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    const currentSecs = Math.floor(currentTime);
    const newNote: TimedNote = {
      id: Date.now().toString(),
      videoId: lecture.id,
      timeSeconds: currentSecs,
      formattedTime: formatTime(currentSecs),
      text: newNoteText.trim(),
      createdAt: Date.now(),
    };
    const updated = [...notes, newNote].sort((a, b) => a.timeSeconds - b.timeSeconds);
    saveNotes(updated);
    setNewNoteText('');
  };

  const handleDeleteNote = (noteId: string) => {
    saveNotes(notes.filter((n) => n.id !== noteId));
  };

  const handleSeekTo = (secs: number) => {
    seekToRef.current?.(secs);
  };

  const handleExportNotes = () => {
    if (notes.length === 0) return;
    let md = `# Lecture Notes: ${lecture.Title}\nBatch: ${batch.course_name}\nDate: ${new Date().toLocaleDateString()}\n\n`;
    notes.forEach((n) => {
      md += `- [${n.formattedTime}] ${n.text}\n`;
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GB_STUDY_notes_${lecture.Title.slice(0, 25).replace(/\s+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadVideoStreams = useCallback(async () => {
    setErrorMsg(null);
    setIsLiveWaiting(false);
    setResolvedLecture(lecture);
    try {
      let detailed: Lecture | null = null;
      try {
        detailed = await fetchVideoDetails(batch.id, lecture.id);
      } catch (err) {
        console.warn('Error fetching video details:', err);
      }

      const mergedLecture: Lecture = detailed ? { ...lecture, ...detailed } : lecture;
      setResolvedLecture(mergedLecture);

      const rawPdf =
        mergedLecture.pdf_link ||
        mergedLecture.pdf_link2 ||
        (mergedLecture.material_type?.toUpperCase() === 'PDF' ? mergedLecture.file_link : '') ||
        '';
      setPdfLink(rawPdf ? extractPdfUrl(rawPdf) : '');

      const streams = parseVideoStreams(lecture, detailed);
      if (streams.length === 0) {
        if (lecture.is_live || lecture.start_date || lecture.date_and_time || detailed?.is_live) {
          setIsLiveWaiting(true);
          return;
        }
        if (rawPdf) {
          throw new Error('This item is a PDF study note. Open the PDF notes below.');
        }
        throw new Error('No playable stream found for this lecture.');
      }

      setAvailableStreams(streams);
      setSelectedQuality(streams[0].label);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load video.');
    }
  }, [batch.id, lecture]);

  useEffect(() => {
    loadVideoStreams();
  }, [loadVideoStreams]);

  useEffect(() => {
    if (!isLiveWaiting) return;
    const interval = setInterval(() => {
      setRetryCountdown((prev) => {
        if (prev <= 1) {
          loadVideoStreams();
          return 15;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isLiveWaiting, loadVideoStreams]);

  const currentIndex = playlist.findIndex((l) => l.id === lecture.id);
  const prevLecture = currentIndex > 0 ? playlist[currentIndex - 1] : null;
  const nextLecture =
    currentIndex >= 0 && currentIndex < playlist.length - 1 ? playlist[currentIndex + 1] : null;

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col">
      {/* Sticky Minimalist Player Header */}
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur divshadow px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {lecture.is_live && (
                  <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    LIVE
                  </span>
                )}
                <h2 className="truncate text-xs sm:text-sm font-semibold" title={lecture.Title}>
                  {lecture.Title}
                </h2>
              </div>
              <p className="truncate text-[11px] text-muted-foreground">{batch.course_name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pdfLink && (
              <button
                type="button"
                onClick={() => onOpenPdf(lecture.Title, pdfLink, resolvedLecture)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#5a4bda] px-3 text-xs font-medium text-white hover:bg-[#4c3ec4] transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Class Notes</span>
                <span className="sm:hidden">PDF</span>
              </button>
            )}

            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-[#5a4bda] dark:text-[#29ff94]" />
              <span className="hidden sm:inline">Telegram</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-5 p-3 sm:p-5 lg:grid-cols-12">
        {/* Left: Player + Controls Bar */}
        <div className="lg:col-span-8 space-y-4">
          <div className="overflow-hidden rounded-xl border bg-black divshadow">
            {errorMsg ? (
              <div className="grid aspect-video w-full place-items-center bg-black px-5 text-white">
                <div className="max-w-md text-center">
                  <p className="text-base font-semibold">
                    {pdfLink ? 'PDF Study Note' : 'Video unavailable'}
                  </p>
                  <p className="mt-2 text-sm text-white/55">{errorMsg}</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={onBack}
                      className="rounded-md bg-white/10 px-4 py-2 text-sm hover:bg-white/15 cursor-pointer"
                    >
                      Go back
                    </button>
                    {pdfLink && (
                      <button
                        type="button"
                        onClick={() => onOpenPdf(lecture.Title, pdfLink, resolvedLecture)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-green-400 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 cursor-pointer"
                      >
                        <FileText className="h-4 w-4" />
                        <span>Open PDF Notes</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={loadVideoStreams}
                      className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-black cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <VideoPlayer
                title={lecture.Title}
                courseName={batch.course_name}
                streams={availableStreams}
                selectedQuality={selectedQuality}
                onQualityChange={setSelectedQuality}
                isLive={Boolean(lecture.is_live)}
                isLiveWaiting={isLiveWaiting}
                liveScheduleTime={lecture.date_and_time || lecture.start_date}
                facultyName={lecture.faculty_name}
                onRetryStream={loadVideoStreams}
                retryCountdown={retryCountdown}
                prevLectureTitle={prevLecture?.Title}
                nextLectureTitle={nextLecture?.Title}
                onPrevLecture={prevLecture ? () => onSelectLecture(prevLecture) : undefined}
                onNextLecture={nextLecture ? () => onSelectLecture(nextLecture) : undefined}
                onBack={onBack}
                onTimeUpdateCallback={(curr) => setCurrentTime(curr)}
                onSeekRequested={(fn) => {
                  seekToRef.current = fn;
                }}
              />
            )}
          </div>

          {/* Under-player Lecture Info Card matching reference */}
          <div className="rounded-xl border bg-background p-4 divshadow sm:p-5 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[#7567ee]/10 px-2 py-0.5 text-[11px] font-semibold text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                    Class #{currentIndex >= 0 ? currentIndex + 1 : 1} of {playlist.length || 1}
                  </span>
                  {lecture.faculty_name && (
                    <span className="text-xs text-muted-foreground">
                      Faculty: <strong className="text-foreground">{lecture.faculty_name}</strong>
                    </span>
                  )}
                </div>
                <h1 className="text-base sm:text-lg font-bold leading-snug">{lecture.Title}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">{batch.course_name}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={!prevLecture}
                  onClick={() => prevLecture && onSelectLecture(prevLecture)}
                  className="inline-flex h-9 items-center gap-1 rounded-md border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={!nextLecture}
                  onClick={() => nextLecture && onSelectLecture(nextLecture)}
                  className="inline-flex h-9 items-center gap-1 rounded-md bg-green-400 px-3.5 text-xs font-medium text-white hover:bg-green-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {pdfLink && (
              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => onOpenPdf(lecture.Title, pdfLink, resolvedLecture)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-foreground/[0.03] px-3 text-xs font-medium hover:bg-foreground/[0.07] transition-colors cursor-pointer"
                >
                  <FileText className="h-4 w-4 text-[#5a4bda] dark:text-[#29ff94]" />
                  <span>Open Lecture Notes PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Playlist & Timed Notes Drawer */}
        <div className="lg:col-span-4 flex h-[520px] sm:h-[580px] flex-col overflow-hidden rounded-xl border bg-background divshadow">
          <div className="flex border-b bg-muted/30 p-1.5 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('playlist')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'playlist'
                  ? 'bg-foreground/90 text-background'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              Classes ({playlist.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'notes'
                  ? 'bg-foreground/90 text-background'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              My Notes ({notes.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {activeTab === 'playlist' && (
              <div className="space-y-1.5">
                {playlist.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    <BookOpen className="mx-auto mb-2 h-8 w-8 opacity-50" />
                    <p>No other lectures in this chapter.</p>
                  </div>
                ) : (
                  playlist.map((lec, idx) => {
                    const isCurrent = lec.id === lecture.id;
                    return (
                      <button
                        key={lec.id || idx}
                        type="button"
                        onClick={() => onSelectLecture(lec)}
                        className={`flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'border border-[#7567ee]/40 bg-[#7567ee]/10 text-foreground dark:border-[#3dc280]/40 dark:bg-[#3dc280]/10'
                            : 'hover:bg-muted/70 text-foreground'
                        }`}
                      >
                        <div
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-md text-xs font-semibold ${
                            isCurrent
                              ? 'bg-[#5a4bda] text-white dark:bg-[#3dc280] dark:text-black'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {idx + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="truncate text-xs font-semibold">{lec.Title}</h4>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {isCurrent ? 'Now Playing' : `Class #${idx + 1}`}
                            {lec.pdf_link ? ' · Notes' : ''}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === 'notes' && (
              <div className="flex h-full flex-col space-y-3">
                <form onSubmit={handleAddNote} className="space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Add note at {formatTime(currentTime)}</span>
                    {notes.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportNotes}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#5a4bda] hover:bg-muted dark:text-[#29ff94] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>Export</span>
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Write formula or key point..."
                      className="flex-1 rounded-md border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#5a4bda]/40"
                    />
                    <button
                      type="submit"
                      disabled={!newNoteText.trim()}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-green-400 text-white hover:bg-green-600 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </form>

                <div className="flex-1 space-y-2 overflow-y-auto">
                  {notes.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted-foreground">
                      <Clock className="mx-auto mb-2 h-8 w-8 opacity-50" />
                      <p>No timed notes yet.</p>
                      <p className="mt-1 text-[11px]">
                        Save notes anytime while watching and click timestamps to jump back.
                      </p>
                    </div>
                  ) : (
                    notes.map((note) => (
                      <div
                        key={note.id}
                        className="flex items-start justify-between gap-2 rounded-lg border bg-muted/20 p-2.5"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleSeekTo(note.timeSeconds)}
                            className="mb-1 inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#5a4bda] hover:underline dark:text-[#29ff94] cursor-pointer"
                          >
                            <Clock className="h-3 w-3" />
                            <span>{note.formattedTime}</span>
                          </button>
                          <p className="text-xs leading-snug break-words">{note.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                          aria-label="Delete note"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">GB STUDY Player</span>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#5a4bda] hover:underline dark:text-[#29ff94]"
            >
              <Send className="h-3 w-3" />
              <span>@GBFreestudy</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
