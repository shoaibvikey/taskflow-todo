import { useEffect, useRef, useState } from 'react';
import { loadYouTubePlayer } from './youtube-player';
import { playerErrorMessage, videoEmbedUrl } from './video-utils';
import { timerAction } from './music-library';

export function useMusicPlayer(timer, firstTrack, onEnded) {
  const host = useRef(null);
  const player = useRef(null);
  const previous = useRef(timer);
  const requested = useRef(false);
  const resume = useRef(false);
  const ended = useRef(onEnded);
  const volume = useRef(65);
  const [selection, setSelection] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [linked, setLinked] = useState(true);

  useEffect(() => { ended.current = onEnded; }, [onEnded]);

  function play() {
    resume.current = false;
    requested.current = true;
    setError('');
    player.current?.playVideo();
  }

  function pause(byTimer = false) {
    resume.current = byTimer && (requested.current || resume.current);
    requested.current = false;
    player.current?.pauseVideo();
  }

  function select(track) {
    if (track && selection?.id === track.id && player.current && !error) {
      play();
      return;
    }
    setReady(false);
    setPlaying(false);
    setError('');
    requested.current = !!track;
    resume.current = false;
    setSelection(track ? { ...track } : null);
  }

  useEffect(() => {
    const action = timerAction(previous.current, timer);
    previous.current = timer;
    if (!linked) { resume.current = false; return; }
    if (action === 'pause') pause(true);
    if (action === 'resume' && !document.hidden) {
      if (resume.current) {
        host.current?.scrollIntoView?.({ block: 'nearest' });
        play();
      } else if (!selection && firstTrack) select(firstTrack);
    }
  }, [timer, linked, firstTrack, selection]);

  useEffect(() => {
    if (!selection) return;
    const el = host.current;
    el.scrollIntoView?.({ block: 'nearest' });
    let instance, disposed = false;
    const visible = () => {
      const rect = el.getBoundingClientRect();
      return !document.hidden && (!rect.height || (rect.bottom > 0 && rect.top < window.innerHeight));
    };
    const checkVisibility = () => { if (!visible() && requested.current) pause(); };
    document.addEventListener('visibilitychange', checkVisibility);
    const observer = window.IntersectionObserver && new IntersectionObserver(checkVisibility);
    observer?.observe(el);
    function fail(message) {
      if (disposed) return;
      requested.current = false;
      resume.current = false;
      setPlaying(false);
      setError(message);
    }
    const timeout = setTimeout(() => fail('Player timed out. Retry or open on YouTube.'), 25000);
    loadYouTubePlayer().then(YT => {
      if (disposed) return;
      const frame = document.createElement('iframe');
      const src = new URL(videoEmbedUrl(selection.id, 0, 0, 0, window.location.origin));
      src.searchParams.set('autoplay', '0');
      frame.src = src.href;
      frame.title = 'YouTube · ' + selection.title;
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      el.replaceChildren(frame);
      instance = new YT.Player(frame, { events: {
        onReady({ target }) {
          if (disposed) return;
          clearTimeout(timeout);
          player.current = target;
          setReady(true);
          target.setVolume(volume.current);
          if (requested.current && visible()) target.playVideo();
          else requested.current = false;
        },
        onAutoplayBlocked() {
          fail('Tap play in the YouTube player to start.');
        },
        onError({ data }) {
          clearTimeout(timeout);
          fail(playerErrorMessage(data));
        },
        onStateChange({ data }) {
          if (disposed) return;
          if (data === 1) {
            if (!visible()) return pause();
            setError('');
            setPlaying(true);
            requested.current = true;
            resume.current = false;
          } else if (data === 2 || data === 0) {
            setPlaying(false);
            const advance = data === 0 && requested.current && visible();
            requested.current = false;
            if (advance) ended.current();
          }
        },
      } });
    }).catch(() => {
      clearTimeout(timeout);
      fail('Could not load YouTube. Check your connection and retry.');
    });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', checkVisibility);
      observer?.disconnect();
      player.current = null;
      try { instance?.destroy(); } catch { /* YouTube may already have detached the frame. */ }
      el.replaceChildren();
    };
  }, [selection]);

  function setVolume(value) {
    volume.current = value;
    player.current?.unMute();
    player.current?.setVolume(value);
  }
  return { host, selection, playing, ready, error, linked, setLinked, select, setVolume,
    volume: volume.current, toggle: () => playing ? pause() : play() };
}
