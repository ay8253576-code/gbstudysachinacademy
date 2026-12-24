import React, { useState, useEffect, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Settings,
  AlertCircle,
  Video,
  PictureInPicture2,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { VideoStream } from '../types';
import { getProxiedStreamUrl } from '../services/api';

export interface VideoPlayerProps {
  title: string;
  courseName?: string;
  streams: VideoStream[];
  selectedQuality: string;
  onQualityChange: (quality: string) => void;
  isLive?: boolean;
  isLiveWaiting?: boolean;
  liveScheduleTime?: string;
  facultyName?: string;
  onRetryStream?: () => void;
  retryCountdown?: number;
  prevLectureTitle?: string;
  nextLectureTitle?: string;
  onPrevLecture?: () => void;
  onNextLecture?: () => void;
  onBack?: () => void;
  onTimeUpdateCallback?: (currentTime: number, duration: number) => void;
  onSeekRequested?: (seekFn: (time: number) => void) => void;
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function RadioIndicator({ selected }: { selected: boolean }) {
  return (
    <span
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
        selected ? 'border-white bg-white' : 'border-white/45'
      }`}
    >
      {selected && <span className="h-2 w-2 rounded-full bg-[#17171c]" />}
    </span>
  );
}

function HdBadgeIcon() {
  return (
    <span className="grid h-6 w-7 shrink-0 place-items-center rounded border border-current text-[9px] font-bold">
      HD
    </span>
  );
}

function SpeedGaugeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6 shrink-0">
      <path
        d="M12 3a9 9 0 1 1-7.79 4.48M4.2 3.9v3.7h3.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="m10 8 6 4-6 4V8Z" fill="currentColor" />
    </svg>
  );
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  title,
  streams,
  selectedQuality,
  onQualityChange,
  isLive = false,
  isLiveWaiting = false,
  liveScheduleTime,
  facultyName,
  onRetryStream,
  retryCountdown = 15,
  prevLectureTitle,
  nextLectureTitle,
  onPrevLecture,
  onNextLecture,
  onBack,
  onTimeUpdateCallback,
  onSeekRequested,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doubleTapTimerRef = useRef<{ time: number; x: number } | null>(null);
  const lastVolumeRef = useRef<number>(1);
  const failedLabelsRef = useRef<Set<string>>(new Set());

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [bufferedEnd, setBufferedEnd] = useState<number>(0);
  const [buffering, setBuffering] = useState<boolean>(true);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = parseFloat(localStorage.getItem('videoVolume') || localStorage.getItem('gb_player_volume') || '1');
      if (Number.isFinite(saved)) {
        const clamped = Math.min(1, Math.max(0, saved));
        if (clamped > 0) lastVolumeRef.current = clamped;
        return clamped;
      }
    } catch {
      // ignore
    }
    return 1;
  });

  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => {
    try {
      const saved = parseFloat(localStorage.getItem('gb_player_speed') || '1');
      return Number.isFinite(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isMoreOpen, setIsMoreOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsView, setSettingsView] = useState<'main' | 'speed' | 'quality'>('main');
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<'forward' | 'rewind' | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPos, setHoverPos] = useState<number>(0);

  // Seek callback bridge
  useEffect(() => {
    if (onSeekRequested) {
      onSeekRequested((seekTime: number) => {
        if (videoRef.current) {
          videoRef.current.currentTime = seekTime;
          setCurrentTime(seekTime);
          if (videoRef.current.paused) {
            videoRef.current.play().catch(() => {});
          }
        }
      });
    }
  }, [onSeekRequested]);

  const formatTime = (secs: number) => {
    if (!Number.isFinite(secs) || secs < 0) return '0:00';
    const total = Math.floor(secs);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const clearHideTimer = useCallback(() => {
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideTimer();
    if (!isPlaying || isMoreOpen || isSettingsOpen) return;
    hideControlsTimerRef.current = setTimeout(() => {
      setShowControls(false);
    }, 3000);
  }, [clearHideTimer, isPlaying, isMoreOpen, isSettingsOpen]);

  const handleUserActivity = useCallback(() => {
    setShowControls(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    if (isPlaying) {
      scheduleHideControls();
    } else {
      clearHideTimer();
      setShowControls(true);
    }
    return clearHideTimer;
  }, [isPlaying, scheduleHideControls, clearHideTimer]);

  // Sync volume to video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = volume === 0;
    }
    try {
      localStorage.setItem('videoVolume', String(volume));
      localStorage.setItem('gb_player_volume', String(volume));
    } catch {
      // ignore
    }
  }, [volume]);

  // Outside click closes menus
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (moreRef.current && !moreRef.current.contains(target)) {
        setIsMoreOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(target)) {
        setIsSettingsOpen(false);
        setSettingsView('main');
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  // Clear failed stream history whenever a new lecture/stream list arrives
  useEffect(() => {
    failedLabelsRef.current.clear();
  }, [streams]);

  const tryNextAvailableStream = useCallback(
    (failedLabel: string): boolean => {
      failedLabelsRef.current.add(failedLabel);
      const next = streams.find((s) => !failedLabelsRef.current.has(s.label));
      if (next) {
        onQualityChange(next.label);
        return true;
      }
      return false;
    },
    [streams, onQualityChange]
  );

  // Load HLS / MP4 stream
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !selectedQuality || streams.length === 0 || isLiveWaiting) return;

    const currentStream = streams.find((s) => s.label === selectedQuality) || streams[0];
    if (!currentStream || !currentStream.url) return;

    const streamUrl = getProxiedStreamUrl(currentStream.url);
    const prevTime = video.currentTime > 0 ? video.currentTime : 0;
    const wasPlaying = !video.paused;

    setBuffering(true);
    setPlayerError(null);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (currentStream.isM3u8 && Hls.isSupported()) {
      const WORKER_ORIGIN = 'https://desimaxx.adityalkkumar4321.workers.dev/';
      const BaseLoader = Hls.DefaultConfig.loader;
      class RebasedHlsLoader extends BaseLoader {
        load(
          context: Parameters<InstanceType<typeof BaseLoader>['load']>[0],
          config: Parameters<InstanceType<typeof BaseLoader>['load']>[1],
          callbacks: Parameters<InstanceType<typeof BaseLoader>['load']>[2]
        ) {
          if (
            typeof context?.url === 'string' &&
            context.url.startsWith(WORKER_ORIGIN) &&
            !context.url.includes('?url=')
          ) {
            const rel = context.url.slice(WORKER_ORIGIN.length);
            try {
              const upstream = new URL(rel, currentStream.url).toString();
              context.url = getProxiedStreamUrl(upstream);
            } catch {
              // ignore invalid relative URL
            }
          }
          super.load(context, config, callbacks);
        }
      }

      const hls = new Hls({
        lowLatencyMode: isLive,
        backBufferLength: 90,
        enableWorker: true,
        loader: RebasedHlsLoader,
      });
      hlsRef.current = hls;

      let networkRetries = 0;
      let mediaRetries = 0;

      hls.loadSource(streamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setBuffering(false);
        video.playbackRate = playbackSpeed;
        if (prevTime > 0) video.currentTime = prevTime;
        if (wasPlaying) video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 1) {
          networkRetries += 1;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
          mediaRetries += 1;
          hls.recoverMediaError();
          return;
        }
        hls.destroy();
        hlsRef.current = null;
        if (tryNextAvailableStream(currentStream.label)) {
          return;
        }
        setBuffering(false);
        setPlayerError('Unable to load video stream. Click Retry to reconnect.');
      });
    } else {
      const handleMeta = () => {
        setBuffering(false);
        video.playbackRate = playbackSpeed;
        if (prevTime > 0) video.currentTime = prevTime;
        if (wasPlaying) video.play().catch(() => {});
      };
      const handleNativeErr = () => {
        if (tryNextAvailableStream(currentStream.label)) {
          return;
        }
        setBuffering(false);
        setPlayerError('Unable to play this video format. Click Retry to reconnect.');
      };
      video.src = streamUrl;
      video.playbackRate = playbackSpeed;
      video.addEventListener('loadedmetadata', handleMeta, { once: true });
      video.addEventListener('error', handleNativeErr, { once: true });
      return () => {
        video.removeEventListener('loadedmetadata', handleMeta);
        video.removeEventListener('error', handleNativeErr);
      };
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [selectedQuality, streams, isLive, isLiveWaiting, reloadNonce, tryNextAvailableStream]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, []);

  const handleSkip = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      const dur = duration > 0 ? duration : video.duration || 0;
      const next = Math.min(dur, Math.max(0, video.currentTime + delta));
      video.currentTime = next;
      setCurrentTime(next);
      setDoubleTapFeedback(delta > 0 ? 'forward' : 'rewind');
      setTimeout(() => setDoubleTapFeedback(null), 600);
    },
    [duration]
  );

  const toggleMute = useCallback(() => {
    if (volume > 0) {
      lastVolumeRef.current = volume;
      setVolume(0);
    } else {
      setVolume(lastVolumeRef.current || 1);
    }
  }, [volume]);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const fsEl =
      document.fullscreenElement ||
      (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
    if (!fsEl) {
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if ((el as unknown as { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen) {
        (el as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
      } else if (
        videoRef.current &&
        (videoRef.current as unknown as { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen
      ) {
        (videoRef.current as unknown as { webkitEnterFullscreen: () => void }).webkitEnterFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if ((document as unknown as { webkitExitFullscreen?: () => void }).webkitExitFullscreen) {
        (document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen();
      }
    }
  }, []);

  const togglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {
      // ignore
    }
  };

  // Keyboard shortcuts matching reference
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.matches('input, textarea, select, button')) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleSkip(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleSkip(10);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      }
      handleUserActivity();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [togglePlay, handleSkip, toggleFullscreen, toggleMute, handleUserActivity]);

  const handleSpeedSelect = (spd: number) => {
    setPlaybackSpeed(spd);
    if (videoRef.current) {
      videoRef.current.playbackRate = spd;
    }
    try {
      localStorage.setItem('gb_player_speed', String(spd));
    } catch {
      // ignore
    }
    setSettingsView('main');
  };

  const handleQualitySelect = (q: string) => {
    onQualityChange(q);
    try {
      localStorage.setItem('gb_player_quality', q);
    } catch {
      // ignore
    }
    setSettingsView('main');
  };

  const handleCenterSurfaceClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = containerRef.current?.getBoundingClientRect();
    const now = Date.now();

    if (rect && doubleTapTimerRef.current && now - doubleTapTimerRef.current.time < 280) {
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.35) {
        handleSkip(-10);
      } else if (relX > rect.width * 0.65) {
        handleSkip(10);
      } else {
        toggleFullscreen();
      }
      doubleTapTimerRef.current = null;
      return;
    }

    doubleTapTimerRef.current = { time: now, x: e.clientX };
    if (showControls) {
      togglePlay();
    } else {
      handleUserActivity();
    }
  };

  const playedPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const bufferedPercent =
    duration > 0 ? Math.min(100, Math.max(playedPercent, (bufferedEnd / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleUserActivity}
      onPointerDown={handleUserActivity}
      style={{ touchAction: 'manipulation' }}
      className={`relative w-full select-none overflow-hidden bg-black text-white ${
        isFullscreen ? 'h-[100dvh] rounded-none' : 'aspect-video min-h-[220px] rounded-xl'
      }`}
    >
      {/* Main Video Element */}
      <video
        ref={videoRef}
        playsInline
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          setShowControls(true);
        }}
        onPlaying={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          const cur = v.currentTime || 0;
          const dur = Number.isFinite(v.duration) ? v.duration : 0;
          setCurrentTime(cur);
          setDuration(dur);
          onTimeUpdateCallback?.(cur, dur);
          const buf = v.buffered;
          if (buf && buf.length > 0) {
            for (let i = 0; i < buf.length; i += 1) {
              if (cur >= buf.start(i) && cur <= buf.end(i)) {
                setBufferedEnd(buf.end(i));
                break;
              }
            }
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (v && Number.isFinite(v.duration) && v.duration > 0) {
            setDuration(v.duration);
          }
        }}
        onRateChange={() => {
          if (videoRef.current) setPlaybackSpeed(videoRef.current.playbackRate || 1);
        }}
        className="absolute inset-0 h-full w-full bg-black object-contain object-center"
      />

      {/* Reference Spinner Overlay */}
      {buffering && !playerError && !isLiveWaiting && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/55">
          <div className="h-8 w-8 animate-spin rounded-full border-[5px] border-[#3f3f3f] border-r-[#777] border-t-[#dedede]" />
        </div>
      )}

      {/* Double Tap Skip Feedback */}
      {doubleTapFeedback && (
        <div
          className={`pointer-events-none absolute inset-y-0 z-20 flex w-1/3 items-center justify-center ${
            doubleTapFeedback === 'rewind'
              ? 'left-0 bg-gradient-to-r from-white/15 to-transparent'
              : 'right-0 bg-gradient-to-l from-white/15 to-transparent'
          }`}
        >
          <div className="flex flex-col items-center gap-1 rounded-2xl bg-[#23232a]/90 px-4 py-2.5 text-white backdrop-blur-md animate-double-tap">
            {doubleTapFeedback === 'rewind' ? (
              <>
                <RotateCcw className="h-6 w-6" />
                <span className="text-xs font-bold">-10s</span>
              </>
            ) : (
              <>
                <RotateCw className="h-6 w-6" />
                <span className="text-xs font-bold">+10s</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Live Waiting Room */}
      {isLiveWaiting && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/95 p-5 text-center">
          <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-[#7363FC] text-white shadow-lg">
            <Video className="h-7 w-7" />
          </div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-red-600/20 px-3 py-1 text-xs font-bold text-red-400">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            <span>LIVE CLASS SCHEDULED</span>
          </div>
          <h3 className="max-w-md text-sm font-semibold sm:text-base line-clamp-2">{title}</h3>
          <p className="mt-1 text-xs text-white/65">
            {facultyName ? `${facultyName} · ` : ''}
            {liveScheduleTime || 'Starting on time'}
          </p>
          <p className="mt-2 text-xs text-white/55">
            Auto-checking in <span className="font-mono font-bold text-white">{retryCountdown}s</span>
          </p>
          <button
            type="button"
            onClick={onRetryStream}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-green-400 px-4 py-2 text-xs font-semibold text-white hover:bg-green-500 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Check Live Stream Now</span>
          </button>
        </div>
      )}

      {/* Reference Error Overlay */}
      {playerError && !isLiveWaiting && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black px-5">
          <div className="max-w-md text-center">
            <AlertCircle className="mx-auto mb-2 h-8 w-8 text-red-400" />
            <p className="text-base font-semibold">Video unavailable</p>
            <p className="mt-2 text-sm text-white/55">{playerError}</p>
            <div className="mt-5 flex justify-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="rounded-md bg-white/10 px-4 py-2 text-sm hover:bg-white/15 cursor-pointer"
                >
                  Go back
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  failedLabelsRef.current.clear();
                  setPlayerError(null);
                  setReloadNonce((n) => n + 1);
                  onRetryStream?.();
                }}
                className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-black cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Interactive Controls Overlay Layer */}
      <div
        className={`absolute inset-0 z-30 flex flex-col justify-between bg-gradient-to-t from-black/75 via-transparent to-black/45 transition-opacity duration-200 ${
          showControls || !isPlaying || isSettingsOpen || isMoreOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Top Overlay Header matching reference */}
        <header
          className={`flex items-center justify-between p-3 sm:p-5 transition-all duration-200 ${
            showControls || !isPlaying || isSettingsOpen || isMoreOpen
              ? 'translate-y-0 opacity-100'
              : '-translate-y-3 opacity-0'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                aria-label="Go back"
                title="Go back"
                onClick={(e) => {
                  e.stopPropagation();
                  onBack();
                }}
                className="grid h-9 w-9 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-105 active:scale-90 cursor-pointer"
              >
                <ArrowLeft className="h-6 w-6" strokeWidth={1.7} />
              </button>
            )}
            {isLive && !isLiveWaiting && (
              <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                LIVE
              </span>
            )}
            <span className="truncate text-xs sm:text-sm font-medium text-white/90 drop-shadow">
              {title}
            </span>
          </div>

          <div ref={moreRef} className="relative shrink-0">
            <button
              type="button"
              aria-label="More options"
              title="More options"
              onClick={(e) => {
                e.stopPropagation();
                setIsMoreOpen((v) => !v);
                setIsSettingsOpen(false);
                setSettingsView('main');
              }}
              className="grid h-9 w-9 place-items-center text-white transition-transform duration-200 hover:scale-105 cursor-pointer"
            >
              <MoreVertical className="h-6 w-6" />
            </button>

            {isMoreOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="nt-player-menu absolute right-0 top-11 z-50 w-[min(240px,calc(100vw-24px))] rounded-lg bg-[#23232a]/95 p-1.5 shadow-2xl backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    failedLabelsRef.current.clear();
                    setIsMoreOpen(false);
                    setPlayerError(null);
                    setReloadNonce((n) => n + 1);
                    onRetryStream?.();
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-white/10 cursor-pointer"
                >
                  <RefreshCw className="h-5 w-5" />
                  <span>Reload video</span>
                </button>
                {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMoreOpen(false);
                      togglePiP();
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-white/10 cursor-pointer"
                  >
                    <PictureInPicture2 className="h-5 w-5" />
                    <span>Picture in Picture</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Center Play / Tap Area */}
        <button
          type="button"
          aria-label={isPlaying ? 'Pause video' : 'Play video'}
          onClick={handleCenterSurfaceClick}
          className="min-h-0 flex-1 w-full cursor-pointer focus-visible:outline-none"
        />

        {/* Bottom Footer Controls matching reference */}
        <footer
          onClick={(e) => e.stopPropagation()}
          className={`flex flex-col space-y-2 transition-all duration-200 ${
            showControls || !isPlaying || isSettingsOpen || isMoreOpen
              ? 'translate-y-0 opacity-100'
              : 'translate-y-3 opacity-0'
          }`}
        >
          {/* Time Readout */}
          <div className="mb-1 flex items-center justify-between px-4 sm:px-6 text-xs sm:text-sm font-semibold">
            <div className="flex items-center gap-1">
              <span>{formatTime(currentTime)}</span>
              <span className="text-[#b5bbc5]">/</span>
              <span className="text-[#b5bbc5]">{formatTime(duration)}</span>
            </div>
            {hoverTime !== null && duration > 0 && (
              <span className="rounded bg-[#23232a]/90 px-2 py-0.5 text-xs font-mono text-white">
                {formatTime(hoverTime)}
              </span>
            )}
          </div>

          {/* Reference Scrubber */}
          <div
            className="relative h-1.5 w-full px-0 group/scrub"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setHoverPos(pos * 100);
              setHoverTime(pos * duration);
            }}
            onMouseLeave={() => setHoverTime(null)}
          >
            {hoverTime !== null && duration > 0 && (
              <div
                style={{ left: `${hoverPos}%` }}
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#23232a] px-2 py-0.5 text-[11px] font-mono text-white shadow"
              >
                {formatTime(hoverTime)}
              </div>
            )}
            <input
              aria-label="Video progress"
              type="range"
              min={0}
              max={Math.max(duration, 0.01)}
              step={0.1}
              value={Math.min(currentTime, Math.max(duration, 0.01))}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = Number(e.currentTarget.value);
                if (videoRef.current) {
                  videoRef.current.currentTime = val;
                }
                setCurrentTime(val);
              }}
              style={
                {
                  '--played': `${playedPercent}%`,
                  '--buffered': `${bufferedPercent}%`,
                } as React.CSSProperties
              }
              className="nt-player-progress absolute inset-0 block h-1 w-full cursor-pointer appearance-none group-hover/scrub:h-1.5 transition-all"
            />
          </div>

          {/* Bottom Controls Row */}
          <div className="flex items-center justify-between px-3 pb-3 pt-1 sm:px-5 sm:pb-4">
            {/* Left controls */}
            <div className="flex items-center space-x-1 sm:space-x-2.5">
              <button
                type="button"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                onClick={togglePlay}
                className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-105 active:scale-90 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="h-6 w-6 sm:h-7 sm:w-7 fill-white" strokeWidth={1.5} />
                ) : (
                  <Play className="h-6 w-6 sm:h-7 sm:w-7 fill-white ml-0.5" strokeWidth={1.5} />
                )}
              </button>

              {onPrevLecture && (
                <button
                  type="button"
                  aria-label="Previous lecture"
                  title={`Previous: ${prevLectureTitle || 'Previous'}`}
                  onClick={onPrevLecture}
                  className="hidden md:grid h-9 w-9 shrink-0 place-items-center text-white/85 hover:text-white transition-transform hover:scale-105 cursor-pointer"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              )}

              {/* Rewind 10s with "10" inside icon matching reference */}
              <button
                type="button"
                aria-label="Rewind 10 seconds"
                title="Rewind 10 seconds"
                onClick={() => handleSkip(-10)}
                className="relative grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-110 active:scale-90 cursor-pointer"
              >
                <RotateCcw className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.6} />
                <span className="pointer-events-none absolute text-[8px] sm:text-[9px] font-bold">
                  10
                </span>
              </button>

              {/* Forward 10s with "10" inside icon matching reference */}
              <button
                type="button"
                aria-label="Forward 10 seconds"
                title="Forward 10 seconds"
                onClick={() => handleSkip(10)}
                className="relative grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-110 active:scale-90 cursor-pointer"
              >
                <RotateCw className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.6} />
                <span className="pointer-events-none absolute text-[8px] sm:text-[9px] font-bold">
                  10
                </span>
              </button>

              {onNextLecture && (
                <button
                  type="button"
                  aria-label="Next lecture"
                  title={`Next: ${nextLectureTitle || 'Next'}`}
                  onClick={onNextLecture}
                  className="hidden md:grid h-9 w-9 shrink-0 place-items-center text-white/85 hover:text-white transition-transform hover:scale-105 cursor-pointer"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              )}

              {/* Volume Button + Expanding Slider matching reference */}
              <div className="group hidden sm:flex max-w-[125px] items-center">
                <button
                  type="button"
                  aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                  title={volume === 0 ? 'Unmute (M)' : 'Mute (M)'}
                  onClick={toggleMute}
                  className="grid h-9 w-9 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-105 cursor-pointer"
                >
                  {volume === 0 ? (
                    <VolumeX className="h-6 w-6" strokeWidth={1.8} />
                  ) : (
                    <Volume2 className="h-6 w-6" strokeWidth={1.8} />
                  )}
                </button>
                <input
                  aria-label="Volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const v = Number(e.currentTarget.value);
                    setVolume(v);
                    if (v > 0) lastVolumeRef.current = v;
                  }}
                  className="h-1 w-0 cursor-pointer appearance-none rounded-lg bg-white opacity-0 transition-all duration-300 group-hover:w-20 group-hover:opacity-100"
                />
              </div>
            </div>

            {/* Right controls: Speed/Quality Settings Menu + Fullscreen */}
            <div className="flex items-center space-x-1 sm:space-x-2.5">
              <div ref={settingsRef} className="relative">
                <button
                  type="button"
                  aria-label="Player settings"
                  title="Speed & Quality Settings"
                  onClick={() => {
                    setIsSettingsOpen((v) => !v);
                    setIsMoreOpen(false);
                    setSettingsView('main');
                  }}
                  className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-110 active:scale-90 cursor-pointer"
                >
                  <Settings className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.5} />
                </button>

                {isSettingsOpen && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="nt-player-menu absolute bottom-12 right-0 z-50 max-h-[min(65vh,390px)] w-[min(270px,calc(100vw-24px))] overflow-y-auto rounded-lg bg-[#23232a]/95 p-1.5 shadow-2xl backdrop-blur-md"
                  >
                    {settingsView === 'main' && (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setSettingsView('speed')}
                          className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-white/10 cursor-pointer"
                        >
                          <SpeedGaugeIcon />
                          <span>Speed</span>
                          <span className="ml-auto text-xs text-[#d9d9da]">
                            {playbackSpeed === 1 ? 'Normal' : `${playbackSpeed}x`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSettingsView('quality')}
                          className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-white/10 cursor-pointer"
                        >
                          <HdBadgeIcon />
                          <span>Quality</span>
                          <span className="ml-auto text-xs text-[#d9d9da]">
                            {selectedQuality || 'Auto'}
                          </span>
                        </button>
                      </div>
                    )}

                    {settingsView === 'speed' && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setSettingsView('main')}
                          className="mb-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold hover:bg-white/10 cursor-pointer"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Speed</span>
                        </button>
                        <div className="h-px bg-[#31313a]" />
                        {PLAYBACK_SPEEDS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => handleSpeedSelect(spd)}
                            className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm hover:bg-white/10 cursor-pointer"
                          >
                            <span>{spd === 1 ? 'Normal' : `${spd}x`}</span>
                            <RadioIndicator selected={playbackSpeed === spd} />
                          </button>
                        ))}
                      </div>
                    )}

                    {settingsView === 'quality' && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setSettingsView('main')}
                          className="mb-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold hover:bg-white/10 cursor-pointer"
                        >
                          <ArrowLeft className="h-4 w-4" />
                          <span>Quality</span>
                        </button>
                        <div className="h-px bg-[#31313a]" />
                        {streams.length === 0 ? (
                          <div className="px-3 py-3 text-xs text-[#d9d9da]">Default Quality</div>
                        ) : (
                          streams.map((st) => (
                            <button
                              key={st.label}
                              type="button"
                              onClick={() => handleQualitySelect(st.label)}
                              className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm hover:bg-white/10 cursor-pointer"
                            >
                              <span>{st.label}</span>
                              <RadioIndicator selected={selectedQuality === st.label} />
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
                onClick={toggleFullscreen}
                className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center text-white transition-transform duration-200 hover:scale-105 active:scale-90 cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2} />
                ) : (
                  <Maximize className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2} />
                )}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
