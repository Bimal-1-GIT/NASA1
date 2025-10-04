import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import HTMLFlipBook from 'react-pageflip';

interface StoryBookProps {
  imageFolder?: string;
}

type MissionSegment = {
  id: string;
  title: string;
  summary: string;
  logLine: string;
  comms: string;
  icon: string;
  imageSrc?: string;
};

type LoreStar = {
  id: string;
  x: number;
  y: number;
  message: string;
};

type Telemetry = {
  signal: number;
  uplink: number;
};

const BASE_SEGMENTS: MissionSegment[] = [
  {
    id: 'nebula',
    title: 'Nebula',
    summary: 'Chart the aurora-filled cradle where our expedition takes flight.',
    logLine: 'Entry 01 · Nebula Gate',
    comms: 'Spectrograph indicates stable wormhole filaments ahead.',
    icon: '🌌',
  },
  {
    id: 'launch',
    title: 'Launch',
    summary: 'Ignite the thrusters and break free of terrestrial anchors.',
    logLine: 'Entry 02 · Ascension Burn',
    comms: 'Fleet telemetry synced. Orbit achieved in ninety seconds.',
    icon: '🚀',
  },
  {
    id: 'slingshot',
    title: 'Slingshot',
    summary: 'Thread the orbital ballet to gain impossible velocity.',
    logLine: 'Entry 03 · Gravity Dance',
    comms: 'Trajectory locked. Brace for tidal harmonics.',
    icon: '🛰️',
  },
  {
    id: 'exoplanet',
    title: 'Exoplanet',
    summary: 'Descend toward sapphire oceans and crystalline skies.',
    logLine: 'Entry 04 · Lagrange Approach',
    comms: 'Atmospheric scanners returning life-compatible signatures.',
    icon: '🪐',
  },
  {
    id: 'celestial_city',
    title: 'Celestial City',
    summary: 'Dock with the orbital metropolis of distant allies.',
    logLine: 'Entry 05 · Radiant Anchorage',
    comms: 'Diplomatic relays online. Exchange of star-charts underway.',
    icon: '🏙️',
  },
  {
    id: 'return',
    title: 'Return',
    summary: 'Fold space to chart a luminous path back to Sol.',
    logLine: 'Entry 06 · Sol Horizon',
    comms: 'Solar arrays aligned. Preparing re-entry handshake.',
    icon: '🌞',
  },
];

const LORE_STARS: LoreStar[] = [
  {
    id: 'lore-01',
    x: 18,
    y: 22,
    message: 'Starlink 42 reports a vanished colony ship drifting between dark matter tides. Keep watch.',
  },
  {
    id: 'lore-02',
    x: 66,
    y: 33,
    message: 'Quantum beacons whisper of an ancient AI archival vault orbiting a dead world.',
  },
  {
    id: 'lore-03',
    x: 42,
    y: 68,
    message: 'A pilot etched constellations onto the inside of the canopy to remember home.',
  },
];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const buildTelemetry = (progress: number): Telemetry => {
  const baseSignal = 62 + progress * 28;
  const baseUplink = 38 + progress * 52;
  return {
    signal: Math.round(clamp(baseSignal + Math.random() * 6 - 3, 48, 99)),
    uplink: Math.round(clamp(baseUplink + Math.random() * 10 - 5, 32, 100)),
  };
};

const prettifyFileName = (filePath: string) =>
  filePath
    .split('/')
    .pop()
    ?.replace(/^[0-9]+[_-]?/, '')
    .replace(/\.[^/.]+$/, '')
    .toLowerCase() ?? '';

const StarfieldBackdrop: React.FC<{ dimmed: boolean }> = ({ dimmed }) => (
  <div
    className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${dimmed ? 'opacity-40' : 'opacity-100'}`}
    aria-hidden="true"
  >
    <div className="starfield-layer layer-near" />
    <div className="starfield-layer layer-mid" />
    <div className="starfield-layer layer-far" />
    <div className="nebula-cloud nebula-one" />
    <div className="nebula-cloud nebula-two" />
    <div className="comet-trail comet-one" />
    <div className="comet-trail comet-two" />
  </div>
);

const StoryBook: React.FC<StoryBookProps> = ({ imageFolder = '/images' }) => {
  const [segments, setSegments] = useState<MissionSegment[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [isAmbientOn, setIsAmbientOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [telemetry, setTelemetry] = useState<Telemetry>({ signal: 64, uplink: 42 });
  const [activeLore, setActiveLore] = useState<string | null>(null);
  const [imageReadyMap, setImageReadyMap] = useState<Record<string, boolean>>({});
  const [transitionPreviewSrc, setTransitionPreviewSrc] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const ambientSourceRef = useRef<{ source: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const preloadedSourcesRef = useRef<Set<string>>(new Set());

  const currentSegmentIndex = useMemo(() => {
    if (currentPage <= 1) return 0;
    const index = Math.floor((currentPage - 1) / 2);
    return clamp(index, 0, segments.length - 1);
  }, [currentPage, segments.length]);

  const progress = useMemo(() => {
    if (segments.length <= 1) return 0;
    return clamp(currentSegmentIndex / (segments.length - 1), 0, 1);  
  }, [currentSegmentIndex, segments.length]);


  const ensureAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      const context = new AudioContext();
      audioContextRef.current = context;
    }
    return audioContextRef.current;
  }, []);

  const stopAmbientSound = useCallback(() => {
    ambientSourceRef.current?.source.stop();
    ambientSourceRef.current = null;
  }, []);

  const playAmbientSound = useCallback(async () => {
    const context = ensureAudioContext();
    if (context.state === 'suspended') {
      await context.resume();
    }

    stopAmbientSound();

    const buffer = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < channel.length; i += 1) {
      channel[i] = (Math.random() * 2 - 1) * 0.06;
    }

    const noiseSource = context.createBufferSource();
    noiseSource.buffer = buffer;
    noiseSource.loop = true;

    const gainNode = context.createGain();
    gainNode.gain.value = 0.08;

    const biquad = context.createBiquadFilter();
    biquad.type = 'lowpass';
    biquad.frequency.value = 1200;

    noiseSource.connect(biquad).connect(gainNode).connect(context.destination);
    noiseSource.start(0);

    ambientSourceRef.current = { source: noiseSource, gain: gainNode };
    setIsAmbientOn(true);
  }, [ensureAudioContext, stopAmbientSound]);

  const toggleAmbient = useCallback(() => {
    if (isAmbientOn) {
      stopAmbientSound();
      setIsAmbientOn(false);
      return;
    }
    playAmbientSound();
  }, [isAmbientOn, playAmbientSound, stopAmbientSound]);

  const playBeep = useCallback(async () => {
    const context = ensureAudioContext();
    if (context.state === 'suspended') {
      await context.resume();
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(780, context.currentTime);
    oscillator.frequency.linearRampToValueAtTime(420, context.currentTime + 0.12);

    gain.gain.setValueAtTime(0.001, context.currentTime);
    gain.gain.linearRampToValueAtTime(0.09, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.18);

    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
  }, [ensureAudioContext]);

  const handleFlip = useCallback(
    (pageIndex: number) => {
      setCurrentPage(pageIndex);
      setTelemetry(buildTelemetry(progress));
      setTransitionPreviewSrc(null);
      playBeep();
    },
    [playBeep, progress],
  );

  const loadSegments = useCallback(async () => {
    try {
      const imageModules = import.meta.glob<string>('/public/images/*.{jpg,jpeg,png,gif,webp,svg}', {
        eager: false,
        query: '?url',
        import: 'default',
      });

      const imagePaths = Object.keys(imageModules)
        .map((path) => path.replace('/public', ''))
        .sort();

      const enriched = BASE_SEGMENTS.map((segment) => {
        const matchedPath = imagePaths.find((path) => prettifyFileName(path).includes(segment.id));
        if (matchedPath) {
          return { ...segment, imageSrc: matchedPath };
        }

        const alternate = imagePaths.find((path) => prettifyFileName(path).includes(segment.title.toLowerCase()));
        if (alternate) {
          return { ...segment, imageSrc: alternate };
        }

        return { ...segment, imageSrc: `${imageFolder}/${segment.id}.svg` };
      });

      setSegments(enriched);
    } catch (error) {
      console.error('Error loading mission images:', error);
      setSegments(BASE_SEGMENTS.map((segment) => ({ ...segment, imageSrc: `${imageFolder}/${segment.id}.svg` })));
    } finally {
      setLoading(false);
    }
  }, [imageFolder]);

  const goToCover = useCallback(() => {
    bookRef.current?.pageFlip().flip(0);
  }, []);

  const nextPage = useCallback(() => {
    bookRef.current?.pageFlip().flipNext();
  }, []);

  const prevPage = useCallback(() => {
    bookRef.current?.pageFlip().flipPrev();
  }, []);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  }, []);

  useEffect(() => {
    loadSegments();
  }, [loadSegments]);

  useEffect(() => {
    if (segments.length === 0) return;

    let isMounted = true;

    const markReady = (src: string) => {
      if (!isMounted) return;
      preloadedSourcesRef.current.add(src);
      setImageReadyMap((prev) => {
        if (prev[src]) return prev;
        return { ...prev, [src]: true };
      });
    };

    segments.forEach((segment) => {
      const source = segment.imageSrc;
      if (!source || preloadedSourcesRef.current.has(source)) {
        if (source) {
          markReady(source);
        }
        return;
      }

      const img = new Image();
      img.decoding = 'async';
      img.src = source;

      if (img.complete) {
        markReady(source);
        return;
      }

      img.onload = () => markReady(source);
      img.onerror = () => markReady(source);
    });

    return () => {
      isMounted = false;
    };
  }, [segments]);

  useEffect(() => {
    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        nextPage();
      }
      if (event.key === 'ArrowLeft') {
        prevPage();
      }
    };

    window.addEventListener('keydown', handleKeydown);
    return () => window.removeEventListener('keydown', handleKeydown);
  }, [nextPage, prevPage]);

  useEffect(() => {
    const book = bookRef.current?.pageFlip?.();
    if (!book) return undefined;

    const handler = (event: { data: number }) => {
      handleFlip(event.data);
    };

    book.on('flip', handler);
    return () => {
      book.off('flip');
    };
  }, [handleFlip]);

  useEffect(() => {
    const book: any = bookRef.current?.pageFlip?.();
    if (!book) return undefined;

    const resolvePreviewFromSegments = (direction: number) => {
      const collection = book?.getPageCollection?.();
      const collectionIndex = collection?.getCurrentPageIndex?.();
      const baseIndex = typeof collectionIndex === 'number' ? collectionIndex : currentPage;
      const targetPageIndex = direction === 0 ? baseIndex + 1 : baseIndex - 1;
      const targetSegmentIndex = targetPageIndex - 1; // subtract cover page
      if (targetSegmentIndex >= 0 && targetSegmentIndex < segments.length) {
        return segments[targetSegmentIndex]?.imageSrc ?? '';
      }
      return '';
    };

    const handleStateChange = (event: { data: string }) => {
      const state = event?.data;

      if (state === 'flipping' || state === 'user_fold') {
        const direction = book?.getFlipController?.()?.getDirection?.() ?? 0;
        const fromSegments = resolvePreviewFromSegments(direction);
        if (fromSegments) {
          setTransitionPreviewSrc(fromSegments);
        } else {
          const collection = book?.getPageCollection?.();
          const bottomPage = collection?.getBottomPage?.(direction);
          const fallbackImg = bottomPage?.getElement?.()?.querySelector?.('img')?.getAttribute?.('src');
          setTransitionPreviewSrc(fallbackImg || null);
        }
        return;
      }

      if (state === 'read' || state === 'fold_corner') {
        setTransitionPreviewSrc(null);
      }
    };

    book.on('changeState', handleStateChange);
    return () => {
      book.off('changeState');
    };
  }, [segments, currentPage]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    setTelemetry(buildTelemetry(progress));
  }, [progress]);

  useEffect(() => () => stopAmbientSound(), [stopAmbientSound]);

  if (loading) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#020015] text-indigo-100">
        <StarfieldBackdrop dimmed={false} />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <div className="h-1 w-48 overflow-hidden rounded-full border border-sky-500/50">
            <span className="loading-bar block h-full w-full bg-gradient-to-r from-sky-500 via-fuchsia-500 to-indigo-500" />
          </div>
          <p className="font-mono text-xs uppercase tracking-[0.45em] text-indigo-200/80">Calibrating Stellar Archive…</p>
        </div>
      </div>
    );
  }

  if (segments.length === 0) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#020015] text-indigo-100">
        <StarfieldBackdrop dimmed={false} />
        <div className="relative z-10 max-w-lg rounded-3xl border border-indigo-500/30 bg-[#0d1025]/80 p-10 text-center shadow-[0_0_60px_rgba(99,102,241,0.35)] backdrop-blur-xl">
          <h2 className="mb-3 text-3xl font-bold uppercase tracking-[0.3em]">Awaiting Star Charts</h2>
          <p className="text-indigo-200/80">
            Upload mission artwork inside
            <code className="mx-2 rounded bg-indigo-500/10 px-2 py-1 font-mono text-xs text-indigo-200">public/images</code>
            and relaunch the codex.
          </p>
          <button
            type="button"
            onClick={goToCover}
            className="mt-6 inline-flex items-center justify-center rounded-full border border-sky-500/60 bg-sky-500/10 px-5 py-2 text-xs font-semibold uppercase tracking-[0.38em] text-sky-100 transition hover:border-sky-300 hover:bg-sky-500/20"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={
        {
          '--flip-preview-image': transitionPreviewSrc ? `url(${transitionPreviewSrc})` : 'none',
          '--flip-preview-opacity': transitionPreviewSrc ? '1' : '0',
        } as React.CSSProperties
      }
      className={`storybook-container relative flex min-h-screen flex-col overflow-hidden bg-[radial-gradient(circle_at_15%_20%,rgba(56,189,248,0.18),transparent_60%),radial-gradient(circle_at_80%_10%,rgba(168,85,247,0.16),transparent_55%),#020015] text-indigo-100 transition-[filter] duration-700 ${
        isFullscreen ? 'brightness-[1.05]' : 'brightness-100'
      }`}
    >
      <StarfieldBackdrop dimmed={isFullscreen} />

      <div className="relative z-10 flex flex-1 flex-col items-center px-6 pb-12 pt-16 text-center md:px-10 lg:px-16 xl:px-24">
        <header className="pb-12">
          <h1 className="text-5xl font-semibold tracking-[0.28em] text-sky-50 drop-shadow-[0_0_35px_rgba(56,189,248,0.55)] md:text-6xl">
            Stellar Stories
          </h1>
        </header>

        <main className="flex w-full flex-1 flex-col items-center justify-center">
          <section className="relative flex w-full flex-col items-center justify-center">
            <div className="storybook-drape absolute inset-x-[-10%] top-[-6%] bottom-[-8%] rounded-[36px] bg-gradient-to-b from-sky-500/8 via-transparent to-purple-500/5 blur-3xl" />
            <div className={`relative flex w-full items-center justify-center ${isFullscreen ? 'scale-[1.08]' : 'scale-100'} transition-transform duration-700`}>
              <HTMLFlipBook
                ref={bookRef}
                {...({ renderOnlyPageLength: 0 } as any)}
                width={520}
                height={680}
                size="stretch"
                minWidth={420}
                maxWidth={700}
                minHeight={540}
                maxHeight={900}
                usePortrait={false}
                drawShadow
                flippingTime={1000}
                startPage={0}
                showCover
                clickEventForward
                startZIndex={1}
                autoSize
                maxShadowOpacity={0.5}
                mobileScrollSupport
                useMouseEvents
                swipeDistance={30}
                showPageCorners
                disableFlipByClick={false}
                className="storybook-book rounded-[42px] shadow-[0_40px_120px_rgba(15,23,89,0.6)]"
                style={{ margin: '0 auto', borderRadius: '42px' }}
              >
                <div
                  data-preview-src=""
                  className="page cover-page flex h-full flex-col items-center justify-center gap-6 bg-gradient-to-br from-[#1b1f4f]/90 via-[#0b112b]/92 to-[#05112a]/95 p-12 text-center text-indigo-100"
                >
                  <p className="font-mono text-xs uppercase tracking-[0.6em] text-indigo-200/80">Starship Atlas</p>
                  <h2 className="text-4xl font-bold tracking-[0.2em]">Mission Codex</h2>
                  <p className="max-w-sm text-sm text-indigo-200/85">
                    Swipe, tap, or use the arrow keys to traverse the expedition timeline.
                  </p>
                  <div className="flex items-center gap-4 text-xs uppercase tracking-[0.35em] text-indigo-200/75">
                    <span className="rounded-full border border-indigo-200/40 px-4 py-2">Crew: 7</span>
                    <span className="rounded-full border border-indigo-200/40 px-4 py-2">Cycle: 42</span>
                  </div>
                </div>

                {segments.map((segment) => {
                  const source = segment.imageSrc ?? '';
                  const isReady = source ? imageReadyMap[source] : true;
                  return (
                    <div
                      key={`${segment.id}-page`}
                      data-preview-src={segment.imageSrc ?? ''}
                      className="page spread-page flex h-full items-center justify-center bg-[#030a1c]/92 p-8 backdrop-blur-xl"
                    >
                      <div className="glass-panel relative h-full w-full overflow-hidden rounded-[36px] border border-sky-500/35 bg-sky-500/10 shadow-[0_35px_90px_rgba(56,189,248,0.25)]">
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(125,211,252,0.18),transparent_60%)] opacity-30" />
                        {!isReady && (
                          <div className="storybook-fallback absolute inset-0 animate-pulse bg-gradient-to-br from-sky-500/15 via-transparent to-fuchsia-500/15" aria-hidden="true" />
                        )}
                        <img
                          src={segment.imageSrc}
                          alt={segment.title}
                          loading="eager"
                          className={`relative z-10 h-full w-full object-cover transition-opacity duration-500 ${
                            isReady ? 'opacity-100' : 'opacity-0'
                          }`}
                          draggable={false}
                        />
                      </div>
                    </div>
                  );
                })}

                <div
                  data-preview-src=""
                  className="page cover-page flex h-full flex-col items-center justify-center gap-6 bg-gradient-to-br from-[#0c1037]/92 via-[#160f54]/92 to-[#2a0c4d]/94 p-12 text-center text-indigo-100"
                >
                  <p className="font-mono text-xs uppercase tracking-[0.5em] text-indigo-200/80">Mission Debrief</p>
                  <h2 className="text-4xl font-bold tracking-[0.18em]">End of Log</h2>
                  <p className="max-w-md text-sm text-indigo-200/80">
                    Compress your findings, Commander. When new discoveries arrive, drop the files into the archive and reopen the codex.
                  </p>
                  <div className="flex items-center gap-4 text-xs uppercase tracking-[0.32em] text-indigo-200/75">
                    <span className="rounded-full border border-indigo-200/40 px-4 py-2">Signal Ready</span>
                    <span className="rounded-full border border-indigo-200/40 px-4 py-2">Await Orders</span>
                  </div>
                </div>
              </HTMLFlipBook>
            </div>

            <div className="pointer-events-auto">
              <div className="mission-pagination mt-12 flex flex-wrap items-center justify-center gap-5 text-xs font-mono uppercase tracking-[0.32em] text-indigo-200/70">
                <button
                  type="button"
                  onClick={prevPage}
                  className="mission-pagination__button mission-pagination__button--prev"
                >
                  <span className="mission-pagination__glow" aria-hidden="true" />
                  <span className="mission-pagination__icon" aria-hidden="true">↩</span>
                  <span className="mission-pagination__label">Previous</span>
                </button>
                <div className="mission-pagination__status">
                  <span className="mission-pagination__status-glow" aria-hidden="true" />
                  <span className="mission-pagination__status-label">Total Segments</span>
                  <span className="mission-pagination__status-count">{segments.length + 2}</span>
                </div>
                <button
                  type="button"
                  onClick={nextPage}
                  className="mission-pagination__button mission-pagination__button--next"
                >
                  <span className="mission-pagination__glow" aria-hidden="true" />
                  <span className="mission-pagination__label">Next</span>
                  <span className="mission-pagination__icon" aria-hidden="true">↪</span>
                </button>
              </div>
            </div>
          </section>
        </main>

        <div className="mt-10 space-y-6">
          <div className="relative h-3 rounded-full border border-sky-500/50 bg-[#040721]/80">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-fuchsia-400 shadow-[0_0_30px_rgba(56,189,248,0.6)] transition-all duration-700"
              style={{ width: `${clamp(progress * 100, 4, 100)}%` }}
            />
            <div
              className="ship-indicator absolute -top-4 h-10 w-10 rounded-full border border-sky-300/80 bg-[#0b1a36] shadow-[0_0_25px_rgba(56,189,248,0.45)]"
              style={{ left: `calc(${clamp(progress * 100, 4, 100)}% - 20px)` }}
            >
              <span className="ship-icon" aria-hidden="true" />
            </div>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-500/30 bg-[#040c25]/80 p-6 text-xs font-mono uppercase tracking-[0.32em] text-indigo-200/80">
            <div>Signal Strength: {telemetry.signal}%</div>
            <div>Data Uplink: {telemetry.uplink}%</div>
            <div>Active Segment: {String(currentSegmentIndex + 1).padStart(2, '0')}</div>
          </footer>
        </div>
      </div>

      <div className="absolute inset-0">
        {LORE_STARS.map((star) => (
          <button
            key={star.id}
            type="button"
            onClick={() => setActiveLore(star.message)}
            className="pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.8)] transition hover:scale-150 focus:scale-150 focus:outline-none"
            style={{ left: `${star.x}%`, top: `${star.y}%` }}
          />
        ))}
      </div>

      {activeLore && (
        <div className="pointer-events-auto fixed bottom-10 left-1/2 z-30 w-[min(90vw,480px)] -translate-x-1/2 rounded-3xl border border-cyan-400/50 bg-[#04112a]/95 p-6 text-center text-sm text-cyan-100 shadow-[0_0_35px_rgba(34,211,238,0.35)]">
          <button
            type="button"
            onClick={() => setActiveLore(null)}
            className="absolute right-4 top-4 text-xs uppercase tracking-[0.3em] text-cyan-200/70 hover:text-cyan-100"
          >
            Close
          </button>
          <p>{activeLore}</p>
        </div>
      )}
    </div>
  );
};

export default StoryBook;
