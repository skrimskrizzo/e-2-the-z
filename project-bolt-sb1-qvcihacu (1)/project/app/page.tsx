'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase, Track, SiteSettings, fetchSiteSettings, TickerItem, SocialLink, HeaderButton } from '@/lib/supabase';
import AdminPanel from '@/components/AdminPanel';

const AUDIO_PROXY = '/api/proxy-audio?url=';
const VIP_STORAGE_KEY = 'infinium_unlocked';
const ADMIN_CODE = '77373';

type Settings = {
  shuffle: boolean;
  autoplay: boolean;
  isVipUnlocked: boolean;
};

export default function Home() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [activeLibrary, setActiveLibrary] = useState<Track[]>([]);
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusText, setStatusText] = useState('NODE SECURE');
  const [statusAlert, setStatusAlert] = useState(false);
  const [omniValue, setOmniValue] = useState('');
  const [omniPlaceholder, setOmniPlaceholder] = useState(
    'TYPE SEARCH, PASTE URL, OR ENTER //CYPHER...'
  );
  const [trayOpen, setTrayOpen] = useState(false);
  const [vipOpen, setVipOpen] = useState(false);
  const [ingestError, setIngestError] = useState<string | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [tickerItems, setTickerItems] = useState<TickerItem[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [siteName, setSiteName] = useState('Skrizzo\'s Spot');
  const [vipEndpoint, setVipEndpoint] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [headerButtons, setHeaderButtons] = useState<HeaderButton[]>([]);

  const [settings, setSettings] = useState<Settings>({
    shuffle: true,
    autoplay: true,
    isVipUnlocked: false,
  });

  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const animationRef = useRef<number | null>(null);
  const idleAnimationRef = useRef<number | null>(null);

  // Refs that mirror state — updated IMMEDIATELY in the same call, not via useEffect
  const queueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef(-1);
  const isPlayingRef = useRef(false);
  const settingsRef = useRef(settings);
  const tracksRef = useRef<Track[]>([]);
  const initialLoadDoneRef = useRef(false);

  // Keep settingsRef in sync (settings changes are not time-critical for playback)
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { tracksRef.current = tracks; }, [tracks]);

  // ---------- DATA FETCH ----------
  const fetchTracks = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('tracks')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) {
      setIngestError('Failed to load vault catalog.');
      setLoading(false);
      return;
    }
    setTracks((data || []) as Track[]);
    setLoading(false);
  }, []);

  const fetchSettings = useCallback(async () => {
    const s = await fetchSiteSettings();
    if (s) {
      setSiteSettings(s);
      setTickerItems(s.ticker_items || []);
      setSocialLinks(s.social_links || []);
      setSiteName(s.site_name || 'Skrizzo\'s Spot');
      setVipEndpoint(s.vip_formspree_endpoint || '');
      setLogoUrl(s.logo_url || '');
      setHeaderButtons(s.header_buttons || []);
    }
  }, []);

  useEffect(() => {
    const unlocked = localStorage.getItem(VIP_STORAGE_KEY) === 'true';
    setSettings((s) => ({ ...s, isVipUnlocked: unlocked }));
    fetchTracks();
    fetchSettings();
  }, [fetchTracks, fetchSettings]);

  // ---------- LIBRARY BUILD ----------
  const buildLibrary = useCallback(
    (filterQuery: string, allTracks?: Track[], unlocked?: boolean) => {
      const source = allTracks ?? tracksRef.current;
      const vipOk = unlocked ?? settingsRef.current.isVipUnlocked;
      const filtered = source.filter((track) => {
        if (track.vip && !vipOk) return false;
        if (filterQuery) {
          const q = filterQuery.toLowerCase();
          const inTags = track.tags.toLowerCase().includes(q);
          const inTitle = track.title.toLowerCase().includes(q);
          const inMeta = track.meta.toLowerCase().includes(q);
          const inArtist = (track.artist || '').toLowerCase().includes(q);
          if (!inTags && !inTitle && !inMeta && !inArtist) return false;
        }
        return true;
      });
      setActiveLibrary(filtered);
      return filtered;
    },
    []
  );

  // ---------- QUEUE REBUILD (Fisher-Yates) ----------
  const rebuildQueue = useCallback(
    (library: Track[], shuffle: boolean, currentSrcId?: string) => {
      const newQueue = [...library];
      if (shuffle) {
        for (let i = newQueue.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [newQueue[i], newQueue[j]] = [newQueue[j], newQueue[i]];
        }
      }
      let newIndex = -1;
      if (currentSrcId) {
        const idx = newQueue.findIndex((t) => t.id === currentSrcId);
        newIndex = idx !== -1 ? idx : newQueue.length > 0 ? 0 : -1;
      } else {
        newIndex = newQueue.length > 0 ? 0 : -1;
      }
      // Update ref IMMEDIATELY so loadTrack can read it
      queueRef.current = newQueue;
      currentIndexRef.current = newIndex;
      setQueue(newQueue);
      setCurrentQueueIndex(newIndex);
    },
    []
  );

  // When tracks load or VIP changes, rebuild library + queue
  useEffect(() => {
    if (tracks.length === 0) return;
    const wasPlaying = isPlayingRef.current;
    const currentId =
      currentIndexRef.current >= 0 && queueRef.current[currentIndexRef.current]
        ? queueRef.current[currentIndexRef.current].id
        : undefined;
    const lib = buildLibrary('');
    rebuildQueue(lib, settingsRef.current.shuffle, currentId);
    // If nothing was playing, load the first track without auto-start
    if (!wasPlaying && !initialLoadDoneRef.current && queueRef.current.length > 0) {
      initialLoadDoneRef.current = true;
      loadTrack(0, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, settings.isVipUnlocked]);

  // ---------- WEB AUDIO ----------
  const initWebAudio = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (!audioCtxRef.current) {
      try {
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        const ctx = new Ctx();
        const analyser = ctx.createAnalyser();
        const src = ctx.createMediaElementSource(audioEl);
        src.connect(analyser);
        analyser.connect(ctx.destination);
        analyser.fftSize = 256;
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        sourceRef.current = src;
      } catch (e) {
        // createMediaElementSource can throw if already created
      }
    }
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume();
    }
  }, []);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = canvasContainerRef.current;
    if (!canvas || !container) return;
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
  }, []);

  const drawIdleCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    resizeCanvas();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const t = Date.now() / 1000;
    ctx.strokeStyle = 'rgba(0, 255, 157, 0.1)';
    ctx.lineWidth = 1;
    const grid = 40;
    for (let x = 0; x < canvas.width; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 45, 146, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x < canvas.width; x += 2) {
      const y = canvas.height / 2 + Math.sin(x * 0.02 + t) * 15 + Math.sin(x * 0.005 + t * 0.5) * 25;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 255, 157, 0.25)';
    ctx.font = 'bold 14px Courier New';
    ctx.textAlign = 'center';
    ctx.fillText('AWAITING PAYLOAD', canvas.width / 2, canvas.height / 2 - 40);
  }, [resizeCanvas]);

  const drawVisualizer = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Check refs directly — these are updated immediately in loadTrack/togglePlayPause
    if (!isPlayingRef.current) return;
    const currentTrack = queueRef.current[currentIndexRef.current];
    if (!currentTrack || currentTrack.type !== 'audio') return;

    animationRef.current = requestAnimationFrame(drawVisualizer);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);

    ctx.fillStyle = 'rgba(0, 0, 5, 0.22)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const barWidth = (canvas.width / bufferLength) * 2.5;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (dataArray[i] / 255) * canvas.height;
      const intensity = dataArray[i] / 255;

      if (i < bufferLength * 0.35) {
        ctx.fillStyle = `rgba(255, ${Math.floor(45 + intensity * 100)}, ${Math.floor(146 + intensity * 80)}, ${0.7 + intensity * 0.3})`;
      } else if (i < bufferLength * 0.7) {
        ctx.fillStyle = `rgba(0, ${Math.floor(229 + intensity * 26)}, ${Math.floor(255 - intensity * 100)}, ${0.7 + intensity * 0.3})`;
      } else {
        ctx.fillStyle = `rgba(0, ${Math.floor(200 + intensity * 55)}, ${Math.floor(157 - intensity * 100)}, ${0.7 + intensity * 0.3})`;
      }

      ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
      x += barWidth + 1;
    }

    ctx.strokeStyle = 'rgba(0, 255, 157, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  }, []);

  // ---------- PLAYBACK ----------
  const loadTrack = useCallback(
    (queueIndex: number, autoStart = true) => {
      const q = queueRef.current;
      if (q.length === 0 || queueIndex < 0 || queueIndex >= q.length) return;
      const audioEl = audioRef.current;
      const videoEl = videoRef.current;
      const canvas = canvasRef.current;
      if (!audioEl || !videoEl || !canvas) return;

      // Stop current playback and clear sources completely
      audioEl.pause();
      videoEl.pause();
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      // Clear current sources to prevent stale audio
      audioEl.removeAttribute('src');
      videoEl.removeAttribute('src');
      audioEl.load();
      videoEl.load();

      // Update refs IMMEDIATELY
      currentIndexRef.current = queueIndex;
      isPlayingRef.current = false;
      setCurrentQueueIndex(queueIndex);
      setIsPlaying(false);

      const track = q[queueIndex];

      if (track.type === 'video') {
        videoEl.style.display = 'block';
        canvas.style.display = 'none';
        videoEl.src = track.src;
        videoEl.load();
        if (autoStart) {
          videoEl.play().then(() => {
            isPlayingRef.current = true;
            setIsPlaying(true);
          }).catch(() => {
            setStatusText('VIDEO LOAD FAILED');
            setStatusAlert(true);
          });
        }
      } else {
        videoEl.style.display = 'none';
        canvas.style.display = 'block';
        // Cache-bust with timestamp to prevent browser from serving stale audio
        audioEl.src = AUDIO_PROXY + encodeURIComponent(track.src) + '&t=' + Date.now();
        audioEl.load();
        if (autoStart) {
          initWebAudio();
          audioEl.play().then(() => {
            // Update ref BEFORE starting visualizer
            isPlayingRef.current = true;
            setIsPlaying(true);
            drawVisualizer();
          }).catch(() => {
            setStatusText('AUDIO LOAD FAILED');
            setStatusAlert(true);
            drawIdleCanvas();
          });
        } else {
          drawIdleCanvas();
        }
      }
    },
    [drawIdleCanvas, drawVisualizer, initWebAudio]
  );

  const togglePlayPause = useCallback(() => {
    const q = queueRef.current;
    const idx = currentIndexRef.current;
    if (idx === -1 && q.length > 0) {
      loadTrack(0, true);
      return;
    }
    if (idx === -1) return;
    const track = q[idx];
    const targetEl = track.type === 'video' ? videoRef.current : audioRef.current;
    if (!targetEl) return;
    if (isPlayingRef.current) {
      targetEl.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    } else {
      if (track.type === 'audio') {
        initWebAudio();
      }
      targetEl.play().then(() => {
        isPlayingRef.current = true;
        setIsPlaying(true);
        if (track.type === 'audio') {
          drawVisualizer();
        }
      }).catch(() => {});
    }
  }, [drawVisualizer, initWebAudio, loadTrack]);

  const playNext = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    let nextIdx = currentIndexRef.current + 1;
    if (nextIdx >= q.length) nextIdx = 0;
    loadTrack(nextIdx, true);
  }, [loadTrack]);

  const playPrev = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    let prevIdx = currentIndexRef.current - 1;
    if (prevIdx < 0) prevIdx = q.length - 1;
    loadTrack(prevIdx, true);
  }, [loadTrack]);

  const jumpToTrackById = useCallback(
    (id: string) => {
      const idx = queueRef.current.findIndex((t) => t.id === id);
      if (idx !== -1) loadTrack(idx, true);
    },
    [loadTrack]
  );

  // ---------- TOGGLES ----------
  const toggleShuffle = useCallback(() => {
    const newShuffle = !settingsRef.current.shuffle;
    settingsRef.current = { ...settingsRef.current, shuffle: newShuffle };
    setSettings((s) => ({ ...s, shuffle: newShuffle }));
    const currentId =
      currentIndexRef.current >= 0 && queueRef.current[currentIndexRef.current]
        ? queueRef.current[currentIndexRef.current].id
        : undefined;
    rebuildQueue(activeLibrary, newShuffle, currentId);
  }, [activeLibrary, rebuildQueue]);

  const toggleAutoplay = useCallback(() => {
    const newAutoplay = !settingsRef.current.autoplay;
    settingsRef.current = { ...settingsRef.current, autoplay: newAutoplay };
    setSettings((s) => ({ ...s, autoplay: newAutoplay }));
  }, []);

  // ---------- EVENT HANDLERS ----------
  const handleTrackEnd = useCallback(() => {
    if (settingsRef.current.autoplay) {
      playNext();
    } else {
      isPlayingRef.current = false;
      setIsPlaying(false);
    }
  }, [playNext]);

  // ---------- OMNI-BAR ----------
  const ingestTrack = useCallback(
    async (rawUrl: string) => {
      setIngesting(true);
      const lower = rawUrl.toLowerCase();
      const isVid = lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.mov');
      const id = 'INGEST_' + Date.now();
      const newTrack: Track = {
        id,
        title: 'INGESTED_PAYLOAD',
        type: isVid ? 'video' : 'audio',
        meta: 'EXTERNAL // OMNI-BAR',
        src: rawUrl,
        tags: 'ingested external omni-bar',
        vip: false,
      };
      const { error } = await supabase.from('tracks').insert(newTrack);
      if (error) {
        setStatusText('INGEST FAILED');
        setStatusAlert(true);
        setIngestError('Could not write to vault database.');
        setIngesting(false);
        return;
      }
      setStatusText('PAYLOAD PERMANENTLY MOUNTED');
      setStatusAlert(false);
      await fetchTracks();
      setOmniValue('');
      setIngesting(false);
    },
    [fetchTracks]
  );

  const handleOmniInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setOmniValue(val);
      setIngestError(null);
      const trimmed = val.trim();
      const lower = trimmed.toLowerCase();

      if (lower === ADMIN_CODE) {
        setStatusText('ADMIN ACCESS GRANTED');
        setStatusAlert(false);
        return;
      }
      if (lower.startsWith('http')) {
        setStatusText('EXTERNAL PAYLOAD DETECTED');
        setStatusAlert(false);
        return;
      }
      if (lower.startsWith('//')) {
        if (lower === '//blackroom' || lower === '//secret' || lower === '//vip') {
          setStatusText('CYPHER ACCEPTED');
          setStatusAlert(false);
        } else {
          setStatusText('INVALID CYPHER');
          setStatusAlert(true);
        }
        return;
      }
      // Live filter — only filter if there's actual text
      if (trimmed) {
        setStatusText('FILTERING NODE');
        buildLibrary(trimmed);
      } else {
        setStatusText('NODE SECURE');
        buildLibrary('');
      }
      setStatusAlert(false);
    },
    [buildLibrary]
  );

  const handleOmniSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const val = omniValue.trim();
      if (!val) return;
      const lower = val.toLowerCase();

      if (lower === ADMIN_CODE) {
        setAdminOpen(true);
        setOmniValue('');
        setStatusText('NODE SECURE');
        setStatusAlert(false);
        return;
      }
      if (lower.startsWith('http')) {
        await ingestTrack(val);
        return;
      }
      if (lower.startsWith('//')) {
        if (lower === '//blackroom' || lower === '//secret' || lower === '//vip') {
          setVipOpen(true);
          setTrayOpen(false);
        }
        setOmniValue('');
        return;
      }
      // Submit search — rebuild queue from filtered library
      const lib = buildLibrary(lower);
      const currentId =
        currentIndexRef.current >= 0 && queueRef.current[currentIndexRef.current]
          ? queueRef.current[currentIndexRef.current].id
          : undefined;
      rebuildQueue(lib, settingsRef.current.shuffle, currentId);
    },
    [buildLibrary, ingestTrack, omniValue, rebuildQueue]
  );

  // ---------- VIP ----------
  const openVipModal = useCallback(() => {
    setVipOpen(true);
    setTrayOpen(false);
  }, []);

  const closeVipModal = useCallback(() => setVipOpen(false), []);

  const handleVipSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      localStorage.setItem(VIP_STORAGE_KEY, 'true');
      settingsRef.current = { ...settingsRef.current, isVipUnlocked: true };
      setSettings((s) => ({ ...s, isVipUnlocked: true }));
      setVipOpen(false);
      setOmniPlaceholder('VIP ACCESS GRANTED. VAULT EXPANDED.');
      setOmniValue('');
      buildLibrary('');
    },
    [buildLibrary]
  );

  // ---------- EFFECTS ----------
  // Audio/video event listeners
  useEffect(() => {
    const audioEl = audioRef.current;
    const videoEl = videoRef.current;
    if (!audioEl || !videoEl) return;
    const onAudioEnd = () => handleTrackEnd();
    const onVideoEnd = () => handleTrackEnd();
    audioEl.addEventListener('ended', onAudioEnd);
    videoEl.addEventListener('ended', onVideoEnd);
    window.addEventListener('resize', resizeCanvas);
    drawIdleCanvas();
    return () => {
      audioEl.removeEventListener('ended', onAudioEnd);
      videoEl.removeEventListener('ended', onVideoEnd);
      window.removeEventListener('resize', resizeCanvas);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      if (idleAnimationRef.current) cancelAnimationFrame(idleAnimationRef.current);
    };
  }, [drawIdleCanvas, handleTrackEnd, resizeCanvas]);

  // Idle canvas animation — throttled to 30fps, only when not playing
  useEffect(() => {
    let lastTime = 0;
    const animateIdle = (time: number) => {
      if (!isPlayingRef.current && time - lastTime > 33) {
        lastTime = time;
        drawIdleCanvas();
      }
      idleAnimationRef.current = requestAnimationFrame(animateIdle);
    };
    idleAnimationRef.current = requestAnimationFrame(animateIdle);
    return () => {
      if (idleAnimationRef.current) cancelAnimationFrame(idleAnimationRef.current);
    };
  }, [drawIdleCanvas]);



  // ---------- DERIVED ----------
  const currentTrack =
    currentQueueIndex >= 0 && queue[currentQueueIndex] ? queue[currentQueueIndex] : null;

  // Group social links by category
  const socialByCategory = socialLinks.reduce((acc, link) => {
    if (!acc[link.category]) acc[link.category] = [];
    acc[link.category].push(link);
    return acc;
  }, {} as Record<string, SocialLink[]>);

  return (
    <>
      <div className="grid-bg" />
      <div className="crt-overlay" />
      <div className="vignette" />
      <div className="scan-sweep" />

      {/* NEWS TICKER */}
      <div className="news-ticker">
        <div className="news-ticker-label">LIVE FEED</div>
        <div className="news-ticker-content">
          {tickerItems.map((item, i) => (
            <span key={i} className={item.color}>
              {item.text} //{' '}
            </span>
          ))}
        </div>
      </div>

      {/* HEADER */}
      <header className="vault-header">
        <div className="logo">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={siteName} className="logo-img" />
          ) : (
            <>
              <span className="logo-mark" />
              {siteName}
            </>
          )}
        </div>
        <div className="header-buttons">
          {headerButtons.filter(b => b.visible && b.url && b.url !== 'https://').map((btn, i) => (
            <a key={i} href={btn.url} target="_blank" rel="noopener noreferrer" className="header-btn">
              {btn.label}
            </a>
          ))}
        </div>
        <button className="tray-btn" onClick={() => setTrayOpen((v) => !v)}>
          &#8801; Socials &amp; Links
        </button>
      </header>

      {/* SIDE TRAY */}
      <div className={`side-tray ${trayOpen ? 'open' : ''}`}>
        <div className="tray-header">
          <span>INFINIUM COMMS</span>
          <button className="close-tray" onClick={() => setTrayOpen(false)}>
            &#215;
          </button>
        </div>
        {Object.entries(socialByCategory).map(([category, links]) => (
          <div key={category}>
            <div className="tray-category">{category}</div>
            {links.map((link, i) => (
              <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="tray-link">
                <span className="tray-icon" /> {link.label}
              </a>
            ))}
          </div>
        ))}
        <button className="vip-trigger" onClick={openVipModal}>
          [ UNLOCK BLACK ROOM ]
        </button>
      </div>

      {/* MAIN STAGE AREA */}
      <main className="main-stage-area">
        {/* BIG SCREEN */}
        <div className="big-screen-container" ref={canvasContainerRef}>
          <video ref={videoRef} className="stage-video" playsInline />
          <canvas ref={canvasRef} className="stage-canvas" />
          <div className="stage-corner">
            <span className="live-dot" />
            {isPlaying ? 'STREAMING' : 'STANDBY'}
          </div>
          <div className="stage-overlay">
            {currentTrack?.artist && <div className="stage-meta">{currentTrack.artist}</div>}
            <div className="stage-title">{currentTrack ? currentTrack.title : 'AWAITING PAYLOAD'}</div>
          </div>
        </div>

        {/* COMPACT SCROLLABLE VAULT */}
        <section className="vault-dock">
          <div className="vault-dock-header">
            <span className="grid-header">
              Infinium Vault
              <span className="grid-count">{activeLibrary.length} PAYLOADS</span>
            </span>
          </div>
          <div className="vault-scroll">
            {loading ? (
              <div className="vault-empty">LOADING VAULT...</div>
            ) : activeLibrary.length === 0 ? (
              <div className="vault-empty">NO PAYLOADS MATCH FILTER.</div>
            ) : (
              activeLibrary.map((track) => (
                <div
                  key={track.id}
                  className={`vault-item ${currentTrack?.id === track.id ? 'active' : ''}`}
                  onClick={() => jumpToTrackById(track.id)}
                >
                  <div className="vault-item-art">
                    {track.album_art ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={track.album_art} alt="" />
                    ) : (
                      <div className="vault-item-placeholder">
                        {track.type === 'video' ? 'VID' : 'AUD'}
                      </div>
                    )}
                  </div>
                  <div className="vault-item-info">
                    <div className="vault-item-title">{track.title}</div>
                    <div className="vault-item-meta">
                      {track.artist && <span className="vault-item-artist">{track.artist}</span>}
                    </div>
                  </div>
                  <div className="vault-item-badges">
                    <span className={`vault-badge ${track.type === 'video' ? 'vid' : 'aud'}`}>
                      {track.type === 'video' ? 'VID' : 'AUD'}
                    </span>
                    {track.vip && <span className="vault-badge vip">VIP</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>

      {/* VIP MODAL */}
      <div className={`vip-modal ${vipOpen ? 'active' : ''}`}>
        <div className="vip-content">
          <button className="close-vip" onClick={closeVipModal}>&#215;</button>
          <h2>THE BLACK ROOM</h2>
          <p>
            Enter clearance cypher (Email) to unlock private visualizers and unreleased
            studio payloads.
          </p>
          <form
            className="vip-form"
            action={vipEndpoint || 'https://formspree.io/f/YOUR_ENDPOINT_HERE'}
            method="POST"
            onSubmit={handleVipSubmit}
          >
            <input type="email" name="email" placeholder="ENTER DIRECT COMMS EMAIL" required />
            <button type="submit">DECRYPT &amp; UNLOCK</button>
          </form>
        </div>
      </div>

      {/* ADMIN PANEL */}
      <AdminPanel
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        tracks={tracks}
        settings={siteSettings}
        onTracksChanged={fetchTracks}
        onSettingsChanged={fetchSettings}
      />

      {/* GOD-TIER OMNI-BAR FOOTER */}
      <footer className="footer-console">
        <div className="omni-bar-container">
          <form onSubmit={handleOmniSubmit}>
            <div className="omni-input-wrap">
              <span className="omni-prompt">&#9654;</span>
              <input
                type="text"
                className="omni-input"
                placeholder={omniPlaceholder}
                value={omniValue}
                onChange={handleOmniInput}
                autoComplete="off"
                disabled={ingesting}
              />
            </div>
          </form>
          {ingestError && <div className="omni-error">{ingestError}</div>}
          {ingesting && <div className="omni-error" style={{ color: 'var(--neon-green)' }}>INGESTING PAYLOAD...</div>}
        </div>

        <div className="transport-bar">
          <div className="now-playing">
            <span className="np-label">NOW PLAYING</span>
            <span className="np-title">{currentTrack ? currentTrack.title : 'NO SIGNAL'}</span>
            {currentTrack?.artist && <span className="np-artist">{currentTrack.artist}</span>}
          </div>

          <div className="controls">
            <button className="ctrl-btn" onClick={playPrev} aria-label="Previous">
              &#9664;&#9664;
            </button>
            <button className="ctrl-btn play-btn" onClick={togglePlayPause} aria-label="Play/Pause">
              {isPlaying ? '\u2759\u2759' : '\u25B6'}
            </button>
            <button className="ctrl-btn" onClick={playNext} aria-label="Next">
              &#9654;&#9654;
            </button>
          </div>

          <div className="toggles">
            <button
              className={`toggle-btn ${settings.shuffle ? 'active' : ''}`}
              onClick={toggleShuffle}
            >
              SHUFFLE: {settings.shuffle ? 'ON' : 'OFF'}
            </button>
            <button
              className={`toggle-btn ${settings.autoplay ? 'active' : ''}`}
              onClick={toggleAutoplay}
            >
              AUTO: {settings.autoplay ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </footer>

      <audio ref={audioRef} id="audio-engine" />
    </>
  );
}
