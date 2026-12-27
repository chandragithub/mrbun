import { OrderAlertSoundType } from '../types';

export interface OrderAlertSoundMeta {
  id: Exclude<OrderAlertSoundType, 'custom'>;
  label: string;
  description: string;
}

export const ORDER_ALERT_SOUNDS: OrderAlertSoundMeta[] = [
  {
    id: 'classic_chime',
    label: 'Classic Kitchen Chime',
    description: 'Warm three-note doorbell chime (D5 → A5 → D6)',
  },
  {
    id: 'urgent_bell',
    label: 'Service Counter Bell',
    description: 'Bright metallic triple ring that cuts through kitchen noise',
  },
  {
    id: 'kitchen_buzzer',
    label: 'POS Urgent Alert',
    description: 'Dual attention-grabbing electronic pulse pattern',
  },
  {
    id: 'melody_ping',
    label: 'Upbeat Café Melody',
    description: 'Four-note ascending café chime (C5–E5–G5–C6)',
  },
  {
    id: 'counter_bell',
    label: 'Deep Counter Gong',
    description: 'Resonant low-to-high counter chime with harmonic sparkle',
  },
  {
    id: 'ringing_bell',
    label: 'Loud Ringing Bell',
    description: 'Continuous classic metallic rrring-rrring bell alarm',
  },
];

interface ToneStep {
  freq: number;
  delay: number;
  duration: number;
  type: OscillatorType;
  peakGain?: number;
}

function buildRingingBellSteps(): ToneStep[] {
  const steps: ToneStep[] = [];
  // Two authentic continuous mechanical/brass bell bursts ("rrring — rrring")
  [0, 0.56].forEach((burstOffset) => {
    for (let i = 0; i < 6; i++) {
      const t = burstOffset + i * 0.065;
      steps.push({ freq: 2093, delay: t, duration: 0.075, type: 'triangle', peakGain: 0.85 });
      steps.push({ freq: 3136, delay: t, duration: 0.065, type: 'sine', peakGain: 0.45 });
    }
    steps.push({ freq: 2093, delay: burstOffset + 0.39, duration: 0.22, type: 'sine', peakGain: 0.4 });
  });
  return steps;
}

const SOUND_PATTERNS: Record<Exclude<OrderAlertSoundType, 'custom'>, ToneStep[]> = {
  classic_chime: [
    { freq: 587.33, delay: 0, duration: 0.28, type: 'sine', peakGain: 0.7 },
    { freq: 880, delay: 0.14, duration: 0.3, type: 'sine', peakGain: 0.75 },
    { freq: 1174.66, delay: 0.28, duration: 0.42, type: 'triangle', peakGain: 0.65 },
  ],
  urgent_bell: [
    { freq: 1318.5, delay: 0, duration: 0.22, type: 'triangle', peakGain: 0.85 },
    { freq: 2637, delay: 0, duration: 0.18, type: 'sine', peakGain: 0.35 },
    { freq: 1318.5, delay: 0.2, duration: 0.22, type: 'triangle', peakGain: 0.85 },
    { freq: 2637, delay: 0.2, duration: 0.18, type: 'sine', peakGain: 0.35 },
    { freq: 1567.98, delay: 0.4, duration: 0.45, type: 'triangle', peakGain: 0.9 },
  ],
  kitchen_buzzer: [
    { freq: 920, delay: 0, duration: 0.13, type: 'sawtooth', peakGain: 0.5 },
    { freq: 740, delay: 0.15, duration: 0.13, type: 'sawtooth', peakGain: 0.5 },
    { freq: 920, delay: 0.36, duration: 0.13, type: 'sawtooth', peakGain: 0.55 },
    { freq: 740, delay: 0.51, duration: 0.18, type: 'sawtooth', peakGain: 0.55 },
  ],
  melody_ping: [
    { freq: 523.25, delay: 0, duration: 0.18, type: 'sine', peakGain: 0.65 },
    { freq: 659.25, delay: 0.11, duration: 0.18, type: 'sine', peakGain: 0.7 },
    { freq: 783.99, delay: 0.22, duration: 0.2, type: 'sine', peakGain: 0.75 },
    { freq: 1046.5, delay: 0.33, duration: 0.4, type: 'triangle', peakGain: 0.8 },
  ],
  counter_bell: [
    { freq: 440, delay: 0, duration: 0.45, type: 'sine', peakGain: 0.8 },
    { freq: 880, delay: 0.02, duration: 0.4, type: 'triangle', peakGain: 0.45 },
    { freq: 1320, delay: 0.04, duration: 0.35, type: 'sine', peakGain: 0.25 },
    { freq: 659.25, delay: 0.32, duration: 0.5, type: 'sine', peakGain: 0.75 },
  ],
  ringing_bell: buildRingingBellSteps(),
};

let sharedAudioCtx: AudioContext | null = null;
let activeCustomAudio: HTMLAudioElement | null = null;
let activeOscillators: OscillatorNode[] = [];
let continuousAlarmTimer: number | null = null;
let activeAlarmSignature: string | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/** Immediately stops all active synthesized or custom order alarm audio and continuous loops. */
export function stopOrderAlertSound(): void {
  if (continuousAlarmTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(continuousAlarmTimer);
    continuousAlarmTimer = null;
  }
  activeAlarmSignature = null;

  if (activeCustomAudio) {
    try {
      activeCustomAudio.loop = false;
      activeCustomAudio.pause();
      activeCustomAudio.currentTime = 0;
    } catch {}
    activeCustomAudio = null;
  }

  activeOscillators.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {}
  });
  activeOscillators = [];
}

/** Unlocks the browser AudioContext during a user gesture. */
export async function unlockOrderAlertAudio(): Promise<boolean> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/** Plays a single shot (or looping custom audio when loopCustom=true) at volumePercent (0-100). */
export async function playOrderAlertSound(
  soundType: OrderAlertSoundType = 'classic_chime',
  volumePercent = 85,
  customSoundUrl?: string,
  loopCustom = false
): Promise<{ played: boolean; blockedByBrowser: boolean; usingCustomAudio?: boolean }> {
  const clampedVol = Math.max(0, Math.min(100, Number(volumePercent) || 0));
  if (clampedVol === 0) {
    return { played: true, blockedByBrowser: false };
  }

  if (activeCustomAudio) {
    try {
      activeCustomAudio.loop = false;
      activeCustomAudio.pause();
      activeCustomAudio.currentTime = 0;
    } catch {}
    activeCustomAudio = null;
  }

  if (soundType === 'custom' && customSoundUrl && customSoundUrl.trim()) {
    try {
      const audio = new Audio(customSoundUrl.trim());
      audio.volume = clampedVol / 100;
      audio.loop = loopCustom;
      activeCustomAudio = audio;
      await audio.play();
      return { played: true, blockedByBrowser: false, usingCustomAudio: true };
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        return { played: false, blockedByBrowser: true };
      }
      // Fall back to loud ringing bell if custom audio URL/format fails
    }
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    return { played: false, blockedByBrowser: false };
  }

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    return { played: false, blockedByBrowser: true };
  }

  if (ctx.state !== 'running') {
    return { played: false, blockedByBrowser: true };
  }

  const masterVol = (clampedVol / 100) * 0.45;
  const resolvedKey: Exclude<OrderAlertSoundType, 'custom'> =
    soundType === 'custom' ? 'ringing_bell' : soundType;
  const steps = SOUND_PATTERNS[resolvedKey] || SOUND_PATTERNS.classic_chime;
  const now = ctx.currentTime;

  steps.forEach((step) => {
    const startAt = now + step.delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = Math.max(0.001, masterVol * (step.peakGain ?? 0.7));

    osc.type = step.type;
    osc.frequency.setValueAtTime(step.freq, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + step.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    activeOscillators.push(osc);
    osc.onended = () => {
      activeOscillators = activeOscillators.filter((n) => n !== osc);
    };
    osc.start(startAt);
    osc.stop(startAt + step.duration + 0.02);
  });

  return { played: true, blockedByBrowser: false, usingCustomAudio: false };
}

/**
 * Starts a continuous ringing alarm loop that does NOT stop until `stopOrderAlertSound()` is called.
 */
export async function startContinuousOrderAlarm(
  soundType: OrderAlertSoundType = 'classic_chime',
  volumePercent = 85,
  customSoundUrl?: string,
  onBlockedChange?: (blocked: boolean) => void
): Promise<void> {
  const sig = `${soundType}|${volumePercent}|${customSoundUrl || ''}`;
  if (activeAlarmSignature === sig && (continuousAlarmTimer !== null || activeCustomAudio)) {
    return;
  }

  stopOrderAlertSound();
  activeAlarmSignature = sig;

  const firstRes = await playOrderAlertSound(soundType, volumePercent, customSoundUrl, true);
  onBlockedChange?.(firstRes.blockedByBrowser);

  // If custom <audio> started looping natively, keep it looping until stopOrderAlertSound()
  if (firstRes.usingCustomAudio && !firstRes.blockedByBrowser) {
    return;
  }

  // For synthesized sounds (or while waiting for unlock), keep ringing continuously every 1.8s
  if (typeof window !== 'undefined') {
    continuousAlarmTimer = window.setInterval(async () => {
      if (activeAlarmSignature !== sig) return;
      const res = await playOrderAlertSound(soundType, volumePercent, customSoundUrl, true);
      onBlockedChange?.(res.blockedByBrowser);
      if (res.usingCustomAudio && !res.blockedByBrowser && continuousAlarmTimer !== null) {
        window.clearInterval(continuousAlarmTimer);
        continuousAlarmTimer = null;
      }
    }, 1800);
  }
}
