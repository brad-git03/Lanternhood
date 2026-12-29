/** Keep muted login and camp video independent of OS animation preferences.
 * Some WebViews require a real gesture even for silent inline playback. */
export function playLoopingBackdrop(video: HTMLVideoElement, url: string): () => void {
  const controller = new AbortController();
  const options = { signal: controller.signal };
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  const showPoster = () => video.classList.remove('is-playing');
  const resume = () => {
    if (video.paused && !document.hidden && video.isConnected && !video.error) {
      void video.play().catch(showPoster);
    }
  };
  video.addEventListener('playing', () => video.classList.add('is-playing'), options);
  video.addEventListener('error', showPoster, options);
  document.addEventListener('visibilitychange', resume, options);
  window.addEventListener('pageshow', resume, options);
  window.addEventListener('click', resume, options);
  window.addEventListener('keydown', resume, options);
  video.src = url;
  resume();
  return () => {
    controller.abort();
    video.pause();
  };
}
