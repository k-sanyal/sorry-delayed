const BASE = `${import.meta.env.BASE_URL}audio/`;
const MUSIC_VOLUME = 0.15;
const DRYER_VOLUME = 0.25;
const DRYER_FADE_SECONDS = 0.15;
const MUTE_KEY = 'sorry-delayed:muted';

/**
 * Background theme and the hairdryer hum. Browsers block sound until the
 * player interacts, so the music starts on the first click or key press.
 */
export function createSound(muteButton) {
  const music = new Audio(`${BASE}theme.mp3`);
  music.loop = true;
  music.volume = MUSIC_VOLUME;
  const hum = new Audio(`${BASE}hairdryer.mp3`);
  hum.loop = true;
  hum.volume = 0;

  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { }
  let started = false;
  let humLevel = 0;

  const show = () => {
    muteButton.textContent = muted ? 'Sound off' : 'Sound on';
    muteButton.setAttribute('aria-pressed', String(!muted));
  };

  const start = () => {
    if (started || muted) return;
    started = true;
    music.play().catch(() => { started = false; });
  };

  muteButton.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { }
    if (muted) { music.pause(); hum.pause(); started = false; } else start();
    show();
  });
  window.addEventListener('pointerdown', start);
  window.addEventListener('keydown', start);
  show();

  return {
    /** Call every frame: fades the hum in while the dryer blows. */
    update(dt, blowing) {
      const target = blowing && !muted ? DRYER_VOLUME : 0;
      const step = (dt / DRYER_FADE_SECONDS) * DRYER_VOLUME;
      humLevel = target > humLevel ? Math.min(target, humLevel + step) : Math.max(target, humLevel - step);
      hum.volume = humLevel;
      if (humLevel > 0 && hum.paused) hum.play().catch(() => {});
      if (humLevel === 0 && !hum.paused) hum.pause();
    },
  };
}
