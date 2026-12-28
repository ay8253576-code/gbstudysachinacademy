import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Clock3,
  ExternalLink,
  FileText,
  Play,
  Search,
} from 'lucide-react';
import type {
  Batch,
  BreadcrumbNode,
  ContentItem,
  CourseInfo,
} from '../types/portal';
import {
  API_ENDPOINT,
  BATCHES_ENDPOINT,
  DEFAULT_SUBJECT_SVG,
  VIDEO_PLACEHOLDER_SVG,
  buildPdfProxyUrl,
  buildPlayerUrl,
  detectType,
  emitToast,
  extractPdfUrl,
  extractThumbUrl,
  extractVideoAttachmentPdf,
  formatShortDuration,
  getItemTitle,
  isSafeHttpUrl,
  recordHistory,
} from '../utils/portal';

interface CourseDetailPageProps {
  courseId: string;
  initialBatch?: Batch | null;
  onOpenPdf: (pdf: { url: string; title: string }) => void;
  onOpenImage: (image: { url: string; title: string; date?: string }) => void;
}

function ContentSkeletonGrid() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-background p-4 divshadow sm:p-6">
        <div className="skeleton-shimmer mb-4 h-6 w-32 rounded" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 rounded-lg border bg-background p-3 divshadow sm:p-4"
            >
              <div className="skeleton-shimmer h-10 w-10 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="skeleton-shimmer h-4 w-3/4 rounded" />
                <div className="skeleton-shimmer h-3 w-1/2 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CourseDetailPage({
  courseId,
  initialBatch,
  onOpenPdf,
  onOpenImage,
}: CourseDetailPageProps) {
  const [courseTitle, setCourseTitle] = useState(
    initialBatch?.title || 'Loading Batch...'
  );
  const [courseThumb, setCourseThumb] = useState(initialBatch?.thumbnail || '');
  const [loadingOverview, setLoadingOverview] = useState(!initialBatch?.title);
  const [activeKey, setActiveKey] = useState<'content' | 'live'>('content');
  const [courseFlow, setCourseFlow] = useState<'subject' | 'folder'>('subject');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([
    { view: 'subjects', title: 'Subjects' },
  ]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [liveItems, setLiveItems] = useState<ContentItem[]>([]);
  const [loadingFolder, setLoadingFolder] = useState(true);
  const [loadingLive, setLoadingLive] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [nextStart, setNextStart] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const courseInfoLoadedRef = useRef(Boolean(initialBatch?.title));
  const checkedFolderRef = useRef(false);
  const autoEnteredRef = useRef(false);

  const currentNode = breadcrumbs[breadcrumbs.length - 1];

  const applyCourseInfo = useCallback((course?: CourseInfo) => {
    if (!course) return;
    const t = String(course.course_name || course.title || '').trim();
    const img = String(
      course.thumbnail || course.course_thumbnail || course.banner || ''
    ).trim();
    if (t) {
      setCourseTitle(t);
      document.title = `${t} — GB STUDY`;
      courseInfoLoadedRef.current = true;
      setLoadingOverview(false);
    }
    if (img && isSafeHttpUrl(img)) {
      setCourseThumb(img);
    }
  }, []);

  const fetchBatchFallback = useCallback(async () => {
    try {
      const res = await fetch(BATCHES_ENDPOINT, { cache: 'no-store' });
      const data = await res.json();
      const list = Array.isArray(data.batches) ? data.batches : [];
      const found = list.find(
        (b: Batch) => String(b.course_id) === String(courseId)
      );
      if (found) {
        applyCourseInfo({ title: found.title, thumbnail: found.thumbnail });
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [applyCourseInfo, courseId]);

  const fetchLiveClasses = useCallback(async () => {
    setLoadingLive(true);
    try {
      const res = await fetch(
        `${API_ENDPOINT}?mode=live&course_id=${encodeURIComponent(courseId)}&start=-1`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      const liveArr: ContentItem[] = Array.isArray(json.live)
        ? json.live.map((i: ContentItem) => ({ ...i, _bucket: 'live' as const }))
        : Array.isArray(json.data?.live)
          ? json.data.live.map((i: ContentItem) => ({
              ...i,
              _bucket: 'live' as const,
            }))
          : [];
      const upcomingArr: ContentItem[] = Array.isArray(json.upcoming)
        ? json.upcoming.map((i: ContentItem) => ({
            ...i,
            _bucket: 'upcoming' as const,
          }))
        : Array.isArray(json.data?.upcoming)
          ? json.data.upcoming.map((i: ContentItem) => ({
              ...i,
              _bucket: 'upcoming' as const,
            }))
          : [];
      setLiveItems([...liveArr, ...upcomingArr]);
    } catch {
      setLiveItems([]);
    } finally {
      setLoadingLive(false);
    }
  }, [courseId]);

  const fetchView = useCallback(
    async (node: BreadcrumbNode, startOffset = 0, append = false) => {
      if (append) setLoadingMore(true);
      else {
        setLoadingFolder(true);
        setErrorMsg('');
      }

      try {
        let url = '';
        if (node.view === 'subjects') {
          const withCourse = !courseInfoLoadedRef.current ? '&with_course=1' : '';
          url = `${API_ENDPOINT}?mode=subjects&course_id=${encodeURIComponent(courseId)}&start=-1${withCourse}`;
        } else if (node.view === 'topics') {
          url = `${API_ENDPOINT}?mode=topics&course_id=${encodeURIComponent(courseId)}&subject_id=${encodeURIComponent(node.subjectId || '')}&start=-1`;
        } else if (node.view === 'content') {
          url = `${API_ENDPOINT}?mode=content&course_id=${encodeURIComponent(courseId)}&subject_id=${encodeURIComponent(node.subjectId || '')}&topic_id=${encodeURIComponent(node.topicId || '')}&concept_id=${encodeURIComponent(node.conceptId || '')}&start=${encodeURIComponent(String(startOffset))}`;
        } else {
          url = `${API_ENDPOINT}?mode=folder&course_id=${encodeURIComponent(courseId)}&parent_id=${encodeURIComponent(node.parentId || '-1')}&start=${encodeURIComponent(String(startOffset))}`;
        }

        const res = await fetch(url, { cache: 'no-store' });
        const json = await res.json();
        if (!res.ok || json.status === false) {
          throw new Error(json.message || `HTTP ${res.status}`);
        }

        if (json.course) applyCourseInfo(json.course);

        if (
          !append &&
          node.view === 'subjects' &&
          !checkedFolderRef.current &&
          json.course &&
          Number(json.course.folder_wise_course) === 1
        ) {
          checkedFolderRef.current = true;
          setCourseFlow('folder');
          const folderRoot: BreadcrumbNode = {
            view: 'folder',
            parentId: '-1',
            title: 'Folders',
          };
          setBreadcrumbs([folderRoot]);
          await fetchView(folderRoot, 0, false);
          return;
        }

        let rows: ContentItem[] = [];
        if (node.view === 'subjects') {
          rows = Array.isArray(json.subjects)
            ? json.subjects
            : Array.isArray(json.items)
              ? json.items
              : Array.isArray(json.data)
                ? json.data
                : [];
        } else if (node.view === 'topics') {
          rows = Array.isArray(json.topics)
            ? json.topics
            : Array.isArray(json.items)
              ? json.items
              : Array.isArray(json.data)
                ? json.data
                : [];
        } else {
          rows = Array.isArray(json.items)
            ? json.items
            : Array.isArray(json.data)
              ? json.data
              : [];
        }

        if (
          !append &&
          node.view === 'folder' &&
          String(node.parentId) === '-1' &&
          !autoEnteredRef.current &&
          rows.length > 0
        ) {
          const subjectFolder =
            rows.find(
              (r) =>
                detectType(r, 'folder') === 'FOLDER' &&
                /subject/i.test(String(r.title || r.Title || ''))
            ) ||
            (rows.length === 1 && detectType(rows[0], 'folder') === 'FOLDER'
              ? rows[0]
              : null);
          if (subjectFolder && subjectFolder.id) {
            autoEnteredRef.current = true;
            const nextRoot: BreadcrumbNode = {
              view: 'folder',
              parentId: String(subjectFolder.id),
              title: String(subjectFolder.title || subjectFolder.Title || 'Folders'),
            };
            setBreadcrumbs([nextRoot]);
            await fetchView(nextRoot, 0, false);
            return;
          }
        }

        setItems((prev) => (append ? prev.concat(rows) : rows));
        setNextStart(
          typeof json.next_start === 'number' && json.next_start > 0
            ? json.next_start
            : null
        );
        if (!courseInfoLoadedRef.current) {
          void fetchBatchFallback();
        }
      } catch (err) {
        if (!append) {
          setItems([]);
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load batch content.'
          );
        }
      } finally {
        setLoadingFolder(false);
        setLoadingMore(false);
      }
    },
    [applyCourseInfo, courseId, fetchBatchFallback]
  );

  useEffect(() => {
    courseInfoLoadedRef.current = Boolean(initialBatch?.title);
    checkedFolderRef.current = false;
    autoEnteredRef.current = false;
    setCourseTitle(initialBatch?.title || 'Loading Batch...');
    setCourseThumb(initialBatch?.thumbnail || '');
    setLoadingOverview(!initialBatch?.title);
    setActiveKey('content');
    setCourseFlow('subject');
    setSearch('');
    const root: BreadcrumbNode = { view: 'subjects', title: 'Subjects' };
    setBreadcrumbs([root]);
    void fetchView(root, 0, false);
    void fetchLiveClasses();
    window.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const handleOpenFolder = (node: BreadcrumbNode) => {
    setSearch('');
    setBreadcrumbs((prev) => [...prev, node]);
    void fetchView(node, 0, false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCrumbClick = (idx: number) => {
    if (idx === breadcrumbs.length - 1) return;
    setSearch('');
    const sliced = breadcrumbs.slice(0, idx + 1);
    setBreadcrumbs(sliced);
    void fetchView(sliced[sliced.length - 1], 0, false);
  };

  const handleOpenVideo = (item: ContentItem) => {
    const id = String(item.id || '');
    if (!id) {
      emitToast('Video ID missing', 'error');
      return;
    }
    const title = getItemTitle(item, 'VIDEO', id);
    const thumb = extractThumbUrl(item) || courseThumb;
    recordHistory({
      type: 'video',
      courseId,
      contentId: id,
      title,
      batchTitle: courseTitle,
      thumbnail: thumb,
    });
    window.location.href = buildPlayerUrl(courseId, id);
  };

  const handleOpenNote = (rawPdfUrl: string, item: ContentItem, label?: string) => {
    if (!rawPdfUrl) {
      emitToast('PDF link not available', 'error');
      return;
    }
    const id = String(item.id || '');
    const title = label || getItemTitle(item, 'PDF', id);
    const proxyUrl = buildPdfProxyUrl(rawPdfUrl);
    recordHistory({
      type: 'notes',
      courseId,
      contentId: id || title,
      title,
      batchTitle: courseTitle,
      thumbnail: extractThumbUrl(item) || courseThumb,
      pdfUrl: proxyUrl,
    });
    onOpenPdf({ url: proxyUrl, title });
  };

  const q = search.trim().toLowerCase();
  const filteredItems = q
    ? items.filter((item) => {
        const title = String(
          item.title || item.Title || item.subject_name || item.topic_name || ''
        ).toLowerCase();
        return title.includes(q);
      })
    : items;

  const folders = filteredItems.filter((item) => {
    const t = detectType(item, currentNode.view);
    return t === 'SUBJECT' || t === 'TOPIC' || t === 'FOLDER';
  });
  const files = filteredItems.filter((item) => {
    const t = detectType(item, currentNode.view);
    return t !== 'SUBJECT' && t !== 'TOPIC' && t !== 'FOLDER';
  });

  const folderHeading =
    breadcrumbs.length <= 1
      ? courseFlow === 'folder'
        ? 'Folders'
        : 'Subjects'
      : 'Chapters';

  const tabs: Array<{ key: 'content' | 'live'; title: string; prefix: string }> = [
    {
      key: 'content',
      title: courseFlow === 'folder' ? 'Folders' : 'Content',
      prefix: '🎁 ',
    },
    { key: 'live', title: 'Live Classes', prefix: '🔴 ' },
  ];

  const renderFolderSection = () => {
    if (loadingFolder) return <ContentSkeletonGrid />;
    if (errorMsg) {
      return (
        <div className="rounded-xl border bg-background p-8 text-center divshadow">
          <p className="text-base font-semibold">Unable to Load Content</p>
          <p className="mt-1 text-sm text-muted-foreground">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void fetchView(currentNode, 0, false)}
            className="mt-4 rounded-lg bg-green-500 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 cursor-pointer"
          >
            Retry
          </button>
        </div>
      );
    }
    if (!filteredItems.length) {
      return (
        <div className="rounded-xl border bg-background p-8 text-center text-sm text-muted-foreground divshadow">
          No content available here.
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {folders.length > 0 && (
          <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
            <h2 className="mb-4 text-lg font-semibold sm:text-xl">
              {folderHeading}
            </h2>
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {folders.map((entity, idx) => {
                const type = detectType(entity, currentNode.view);
                const id = String(
                  entity.id || entity.subjectid || entity.topicid || idx
                );
                const title = getItemTitle(entity, type, id);
                const thumb = extractThumbUrl(entity) || DEFAULT_SUBJECT_SVG;
                const subtitle =
                  type === 'SUBJECT'
                    ? 'View Chapters'
                    : type === 'TOPIC'
                      ? 'Open content'
                      : 'Open folder';

                return (
                  <div
                    key={`${id}-${idx}`}
                    onClick={() => {
                      if (type === 'SUBJECT') {
                        handleOpenFolder({
                          view: 'topics',
                          subjectId: id,
                          title,
                        });
                      } else if (type === 'TOPIC') {
                        handleOpenFolder({
                          view: 'content',
                          subjectId: String(
                            entity.subject_id || currentNode.subjectId || ''
                          ),
                          topicId: id,
                          conceptId: '',
                          title,
                        });
                      } else {
                        handleOpenFolder({
                          view: 'folder',
                          parentId: id,
                          title,
                        });
                      }
                    }}
                    className="divshadow flex min-w-0 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-lg border bg-background p-3 transition-shadow hover:shadow-md sm:p-4"
                  >
                    <div className="shrink-0">
                      <img
                        src={thumb}
                        alt={title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = DEFAULT_SUBJECT_SVG;
                        }}
                        className="h-10 w-10 rounded-md object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="block w-full truncate text-sm font-semibold text-foreground sm:text-base md:text-lg">
                        {title}
                      </p>
                      <p className="text-xs text-muted-foreground">{subtitle}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {files.length > 0 && (
          <section className="rounded-xl border bg-background p-4 divshadow sm:p-6">
            <h2 className="mb-4 text-lg font-semibold">Content</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {files.map((entity, idx) => {
                const type = detectType(entity, currentNode.view);
                const id = String(entity.id || idx);
                const title = getItemTitle(entity, type, id);
                const dateStr = String(
                  entity.date_and_time || entity.event_date || ''
                );

                if (type === 'VIDEO') {
                  const dur = formatShortDuration(
                    entity.duration || entity.duration_secs
                  );
                  const rawThumb = extractThumbUrl(entity);
                  const thumb = rawThumb || VIDEO_PLACEHOLDER_SVG;
                  const isFallback = !rawThumb;
                  const attachedPdf = extractVideoAttachmentPdf(entity);

                  return (
                    <article
                      key={`${id}-${idx}`}
                      className="overflow-hidden rounded-xl border bg-background divshadow transition hover:shadow-md flex flex-col"
                    >
                      <div
                        onClick={() => handleOpenVideo(entity)}
                        className={`relative aspect-video w-full overflow-hidden cursor-pointer ${
                          isFallback ? 'bg-muted/50' : 'bg-transparent'
                        }`}
                      >
                        <img
                          src={thumb}
                          alt={title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = VIDEO_PLACEHOLDER_SVG;
                            e.currentTarget.className =
                              'h-full w-full object-contain p-3';
                          }}
                          className={`h-full w-full object-contain ${
                            isFallback ? 'p-3' : 'p-0'
                          }`}
                        />
                        <div className="absolute inset-0 grid place-items-center">
                          <div className="grid h-12 w-12 place-items-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-transform hover:scale-105">
                            <Play className="h-6 w-6 fill-current ml-0.5" />
                          </div>
                        </div>
                      </div>
                      <div className="p-4 flex flex-col flex-1">
                        <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
                          {title}
                        </h3>
                        {dur && (
                          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock3 className="h-3.5 w-3.5" />
                            {dur}
                          </p>
                        )}
                        <div className="mt-auto pt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenVideo(entity)}
                            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-green-400 px-4 py-2 text-sm font-medium text-white hover:bg-green-600 transition-colors cursor-pointer"
                          >
                            <Play className="h-4 w-4" />
                            Watch
                          </button>
                          {attachedPdf && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenNote(
                                  attachedPdf,
                                  entity,
                                  `${title} — Notes`
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-accent transition-colors cursor-pointer shrink-0"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#5a4bda] dark:text-[#29ff94]" />
                              PDF
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                }

                if (type === 'IMAGE') {
                  const imgUrl = String(
                    entity.url ||
                      entity.file_link ||
                      extractThumbUrl(entity) ||
                      ''
                  ).trim();
                  return (
                    <article
                      key={`${id}-${idx}`}
                      className="overflow-hidden rounded-xl border bg-background divshadow transition hover:shadow-md flex flex-col"
                    >
                      <div
                        onClick={() =>
                          imgUrl && onOpenImage({ url: imgUrl, title, date: dateStr })
                        }
                        className="relative aspect-video w-full overflow-hidden bg-muted/40 cursor-pointer"
                      >
                        <img
                          src={imgUrl || VIDEO_PLACEHOLDER_SVG}
                          alt={title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="p-4 flex flex-col flex-1">
                        <h3 className="line-clamp-2 text-sm font-semibold sm:text-base">
                          {title}
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            imgUrl &&
                            onOpenImage({ url: imgUrl, title, date: dateStr })
                          }
                          className="mt-auto pt-4 inline-flex w-full items-center justify-center gap-2 rounded-md border bg-foreground/[0.03] px-3 py-2.5 text-sm font-medium hover:bg-foreground/[0.07] transition-colors cursor-pointer"
                        >
                          View Image
                        </button>
                      </div>
                    </article>
                  );
                }

                // PDF / Study Note / DPP card
                const rawPdf = extractPdfUrl(entity);
                return (
                  <article
                    key={`${id}-${idx}`}
                    className="group overflow-hidden rounded-xl border bg-background p-4 divshadow transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenNote(rawPdf, entity)}
                      className="flex w-full items-start gap-3 text-left cursor-pointer"
                    >
                      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#7567ee]/10 text-[#5a4bda] dark:bg-[#3dc280]/10 dark:text-[#29ff94]">
                        <FileText className="h-6 w-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          Study Note
                        </p>
                        <h3 className="mt-1 line-clamp-2 text-sm font-semibold group-hover:text-[#5a4bda] dark:group-hover:text-[#29ff94] transition-colors sm:text-base">
                          {title}
                        </h3>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenNote(rawPdf, entity)}
                      className="mt-4 flex w-full items-center justify-between rounded-lg border bg-foreground/[0.03] px-3 py-2.5 text-sm font-medium transition hover:bg-foreground/[0.07] cursor-pointer"
                    >
                      <span>Open Notes</span>
                      <ExternalLink className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5" />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {nextStart !== null && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void fetchView(currentNode, nextStart, true)}
              className="rounded-lg border bg-background px-6 py-2.5 text-sm font-medium divshadow hover:bg-accent transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load More'}
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderLiveSection = () => {
    if (loadingLive) {
      return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <article
              key={i}
              className="overflow-hidden rounded-xl border bg-background divshadow"
            >
              <div className="skeleton-shimmer aspect-video w-full" />
              <div className="space-y-3 p-4">
                <div className="skeleton-shimmer h-4 w-4/5 rounded" />
                <div className="skeleton-shimmer h-9 w-full rounded" />
              </div>
            </article>
          ))}
        </div>
      );
    }

    const filteredLive = q
      ? liveItems.filter((item) =>
          String(item.title || item.Title || '')
            .toLowerCase()
            .includes(q)
        )
      : liveItems;

    if (!filteredLive.length) {
      return (
        <div className="rounded-xl border bg-background p-8 text-center text-sm text-muted-foreground divshadow">
          No live or upcoming classes.
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredLive.map((item, idx) => {
          const isLive =
            item._bucket === 'live' || String(item.live_status) === '1';
          const rawThumb = extractThumbUrl(item);
          const thumb = rawThumb || VIDEO_PLACEHOLDER_SVG;
          const isFallback = !rawThumb;
          const title = String(item.title || item.Title || 'Live Class');
          const dateStr = String(item.date_and_time || item.event_date || '');

          return (
            <article
              key={`${item.id}-${idx}`}
              className="overflow-hidden rounded-xl border bg-background divshadow transition hover:shadow-md"
            >
              <div
                className={`relative aspect-video overflow-hidden ${
                  isFallback ? 'bg-muted/50' : 'bg-transparent'
                }`}
              >
                <img
                  src={thumb}
                  alt={title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = VIDEO_PLACEHOLDER_SVG;
                  }}
                  className={`h-full w-full object-contain ${
                    isFallback ? 'p-3' : 'p-0'
                  }`}
                />
                <span
                  className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-xs font-semibold text-white ${
                    isLive ? 'bg-red-600' : 'bg-gray-600'
                  }`}
                >
                  {isLive ? 'LIVE' : 'Upcoming'}
                </span>
              </div>
              <div className="p-4">
                <h3 className="line-clamp-2 text-sm font-semibold">{title}</h3>
                {dateStr && (
                  <p className="mt-1 text-xs text-muted-foreground">{dateStr}</p>
                )}
                {isLive ? (
                  <button
                    type="button"
                    onClick={() => handleOpenVideo(item)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors cursor-pointer"
                  >
                    <Play className="h-4 w-4" />
                    Join Live
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      emitToast('Class abhi start nahi hui hai (Upcoming)', 'info')
                    }
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-muted px-4 py-2 text-sm font-medium text-foreground cursor-pointer"
                  >
                    Upcoming
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-hidden px-3 py-5 sm:p-5">
      {/* Header Banner + Underline Tabs */}
      <div className="rounded-[20px_20px_0_0] border bg-background">
        <div className="overflow-hidden rounded-[20px_20px_0_0]">
          <div className="container mx-auto bg-[url(/assets/img/descriptionHeader.svg)] bg-cover bg-center bg-no-repeat px-4 py-6">
            {loadingOverview ? (
              <div className="skeleton-shimmer h-8 w-64 max-w-full rounded bg-white/20" />
            ) : (
              <h1 className="p-2 text-xl font-bold text-white sm:text-2xl">
                {courseTitle}
              </h1>
            )}
          </div>
        </div>

        <div className="flex min-w-0 w-full flex-wrap items-center justify-between gap-2 px-0 divshadow">
          <div className="mx-3 flex min-w-0 max-w-full gap-5 overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = activeKey === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveKey(tab.key)}
                  className={`w-auto whitespace-nowrap border-b-4 px-1 py-3 text-xs font-medium text-foreground transition-all cursor-pointer ${
                    isActive
                      ? 'rounded border-[#7567ee] text-[#5a4bda] dark:border-[#3dc280] dark:text-[#29ff94]'
                      : 'border-transparent hover:text-[#7567ee] dark:hover:text-[#29ff94]'
                  }`}
                >
                  {tab.prefix}
                  {tab.title}
                </button>
              );
            })}
          </div>

          <div className="relative mx-3 my-2 w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${currentNode.title.toLowerCase()}...`}
              className="w-full rounded-md border bg-foreground/5 py-1.5 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-[#5a4bda] dark:focus:ring-[#29ff94]"
            />
          </div>
        </div>
      </div>

      {/* Body + Breadcrumbs */}
      <div className="container mx-auto min-w-0 max-w-full px-0 py-6">
        {activeKey === 'content' && breadcrumbs.length > 1 && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-sm">
            {breadcrumbs.map((crumb, idx) => (
              <div key={`${crumb.view}-${idx}`} className="flex items-center gap-1.5">
                {idx > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                <button
                  type="button"
                  onClick={() => handleCrumbClick(idx)}
                  className={
                    idx === breadcrumbs.length - 1
                      ? 'font-semibold text-foreground'
                      : 'text-[#5a4bda] hover:underline dark:text-[#29ff94] cursor-pointer'
                  }
                >
                  {crumb.title}
                </button>
              </div>
            ))}
          </div>
        )}

        {activeKey === 'live' ? renderLiveSection() : renderFolderSection()}
      </div>
    </div>
  );
}
