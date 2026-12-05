// Gentle vibrations for key moments. Android phones support this; elsewhere it quietly does nothing.
// She can switch it off from the home screen.

const KEY = 'demixi-haptics'

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setHaptics(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // storage unavailable: setting just won't be remembered
  }
  if (on) buzz(18)
}

function buzz(pattern: number | number[]) {
  if (!hapticsOn() || typeof navigator === 'undefined' || !navigator.vibrate) return
  try {
    navigator.vibrate(pattern)
  } catch {
    // some browsers block vibration until the first tap; that's fine
  }
}

export const haptic = {
  /** Any button press: barely there. */
  tap: () => buzz(8),
  /** Recording starts: two soft pulses, like "go". */
  start: () => buzz([18, 60, 18]),
  /** Pause or resume. */
  pause: () => buzz(14),
  /** Recording finished. */
  stop: () => buzz(30),
  /** Feedback is ready: a warm double pulse. */
  ready: () => buzz([12, 80, 24]),
  /** Something went wrong. */
  warn: () => buzz([40, 60, 40]),
}
