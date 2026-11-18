// Ten milliseconds of silence to unlock the same element that plays replies.
const SILENT_WAV =
  "data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
let roomAudio: HTMLAudioElement | undefined;
let primed = false;
let priming = false;
let stopActivePlayback: (() => void) | undefined;

function getRoomAudio(): HTMLAudioElement {
  // A new Audio constructor (e.g. a replaced Android audio environment or
  // test audio shim) must not reuse a stale element from the previous context.
  if (!roomAudio || !(roomAudio instanceof Audio)) {
    roomAudio = new Audio();
    roomAudio.preload = "auto";
    roomAudio.setAttribute?.("playsinline", "");
    primed = false;
  }
  return roomAudio;
}

export function primeRoomAudio(): void {
  if (primed || priming || stopActivePlayback || typeof Audio === "undefined") return;

  const audio = getRoomAudio();
  audio.src = SILENT_WAV;
  priming = true;
  // Promise.resolve also tolerates minimal platform/test audio shims.
  void Promise.resolve(audio.play())
    .then(() => {
      primed = true;
      if (audio.src === SILENT_WAV) audio.pause();
    })
    .catch(() => {
      // A later tap can prime the element again.
    })
    .finally(() => {
      priming = false;
    });
}

export async function playRoomAudio(blob: Blob, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  stopActivePlayback?.();
  const audio = getRoomAudio();
  const url = URL.createObjectURL(blob);

  return new Promise<void>((resolve, reject) => {
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const finish = (error?: unknown) => {
      if (finished) return;
      finished = true;
      clearTimeout(retryTimer);
      if (stopActivePlayback === abort) stopActivePlayback = undefined;
      signal.removeEventListener("abort", abort);
      audio.removeEventListener?.("ended", ended);
      audio.removeEventListener?.("error", failed);
      audio.pause();
      audio.removeAttribute?.("src");
      audio.load?.();
      URL.revokeObjectURL(url);
      if (error === undefined) resolve();
      else reject(error);
    };
    const ended = () => finish();
    const failed = () => finish(new Error("Voice playback failed"));
    const abort = () => finish(signal.reason ?? new DOMException("Voice stopped", "AbortError"));

    stopActivePlayback = abort;
    signal.addEventListener("abort", abort, { once: true });
    audio.addEventListener?.("ended", ended);
    audio.addEventListener?.("error", failed);
    audio.src = url;
    audio.playbackRate = 1;
    audio.load?.();

    void Promise.resolve(audio.play())
      .then(() => {
        if (stopActivePlayback === abort) primed = true;
      })
      .catch((error: unknown) => {
        if (stopActivePlayback !== abort) return;
        if (!(error instanceof DOMException) || error.name !== "NotAllowedError") {
          finish(error);
          return;
        }
        retryTimer = setTimeout(() => {
          void Promise.resolve(audio.play())
            .then(() => {
              if (stopActivePlayback === abort) primed = true;
            })
            .catch(() => {
              if (stopActivePlayback === abort) finish(error);
            });
        }, 200);
      });
  });
}
