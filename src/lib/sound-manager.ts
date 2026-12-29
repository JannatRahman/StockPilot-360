export const SOUND_EFFECTS = [
  "navigation",
  "button",
  "dropdown",
  "modal",
  "success",
  "error",
  "warning",
  "notification",
] as const;

export type SoundEffect = (typeof SOUND_EFFECTS)[number];

export interface SoundPreferences {
  enabled: boolean;
  volume: number;
}

export const DEFAULT_SOUND_PREFERENCES: Readonly<SoundPreferences> = {
  enabled: false,
  volume: 0.2,
};

const SAMPLE_RATE = 48_000;

const SOUND_PROFILES: Record<
  SoundEffect,
  { startFrequency: number; endFrequency: number; duration: number }
> = {
  navigation: { startFrequency: 560, endFrequency: 700, duration: 0.045 },
  button: { startFrequency: 480, endFrequency: 560, duration: 0.035 },
  dropdown: { startFrequency: 600, endFrequency: 720, duration: 0.045 },
  modal: { startFrequency: 430, endFrequency: 540, duration: 0.055 },
  success: { startFrequency: 680, endFrequency: 900, duration: 0.085 },
  error: { startFrequency: 360, endFrequency: 230, duration: 0.095 },
  warning: { startFrequency: 500, endFrequency: 390, duration: 0.07 },
  notification: { startFrequency: 760, endFrequency: 880, duration: 0.065 },
};

function createToneSamples(
  profile: (typeof SOUND_PROFILES)[SoundEffect],
): Float32Array {
  const sampleCount = Math.ceil(SAMPLE_RATE * profile.duration);
  const samples = new Float32Array(sampleCount);
  let phase = 0;

  for (let index = 0; index < sampleCount; index += 1) {
    const progress = index / sampleCount;
    const frequency =
      profile.startFrequency +
      (profile.endFrequency - profile.startFrequency) * progress;
    const attack = Math.min(1, progress / 0.12);
    const release = Math.pow(1 - progress, 2);
    phase += (2 * Math.PI * frequency) / SAMPLE_RATE;
    samples[index] = Math.sin(phase) * attack * release * 0.24;
  }

  return samples;
}

const TONE_SAMPLES = Object.fromEntries(
  SOUND_EFFECTS.map((effect) => [effect, createToneSamples(SOUND_PROFILES[effect])]),
) as Record<SoundEffect, Float32Array>;

export function normalizeSoundPreferences(value: unknown): SoundPreferences {
  if (typeof value !== "object" || value === null) {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }

  const candidate = value as Partial<SoundPreferences>;
  return {
    enabled:
      typeof candidate.enabled === "boolean"
        ? candidate.enabled
        : DEFAULT_SOUND_PREFERENCES.enabled,
    volume:
      typeof candidate.volume === "number" && Number.isFinite(candidate.volume)
        ? Math.min(1, Math.max(0, candidate.volume))
        : DEFAULT_SOUND_PREFERENCES.volume,
  };
}

type AudioContextFactory = () => AudioContext | null;

function createBrowserAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  const contextConstructor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  return contextConstructor ? new contextConstructor() : null;
}

export class SoundManager {
  private context: AudioContext | null = null;
  private contextUnavailable = false;
  private readonly buffers = new Map<SoundEffect, AudioBuffer>();
  private readonly activeSources = new Map<
    AudioBufferSourceNode,
    GainNode
  >();
  private preferences = { ...DEFAULT_SOUND_PREFERENCES };

  constructor(
    private readonly contextFactory: AudioContextFactory = createBrowserAudioContext,
  ) {}

  setPreferences(preferences: SoundPreferences): void {
    this.preferences = normalizeSoundPreferences(preferences);

    if (!this.preferences.enabled || this.preferences.volume === 0) {
      this.stopActiveSounds();
      return;
    }

    if (this.context) {
      const now = this.context.currentTime;
      for (const gain of this.activeSources.values()) {
        gain.gain.setValueAtTime(this.preferences.volume, now);
      }
    }
  }

  play(effect: SoundEffect): void {
    if (!this.context) return;
    this.playWithContext(effect, this.context);
  }

  playFromUserGesture(effect: SoundEffect): void {
    if (!this.preferences.enabled || this.preferences.volume === 0) return;
    const context = this.getContext();
    if (context) this.playWithContext(effect, context);
  }

  private playWithContext(effect: SoundEffect, context: AudioContext): void {
    if (!this.preferences.enabled || this.preferences.volume === 0) return;
    if (this.activeSources.size > 0) return;
    const buffer = this.buffers.get(effect);
    if (!buffer) return;

    try {
      if (context.state === "suspended") {
        void context.resume().catch(() => this.stopActiveSounds());
      }

      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(this.preferences.volume, context.currentTime);
      source.connect(gain);
      gain.connect(context.destination);
      source.onended = () => this.releaseSource(source, gain);
      this.activeSources.set(source, gain);
      source.start(context.currentTime);
    } catch {
      this.stopActiveSounds();
    }
  }

  dispose(): void {
    this.stopActiveSounds();
    this.buffers.clear();
    const context = this.context;
    this.context = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => undefined);
    }
  }

  private getContext(): AudioContext | null {
    if (this.context || this.contextUnavailable) return this.context;

    try {
      const context = this.contextFactory();
      if (!context) {
        this.contextUnavailable = true;
        return null;
      }

      this.context = context;
      for (const effect of SOUND_EFFECTS) {
        const samples = TONE_SAMPLES[effect];
        const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
        buffer.getChannelData(0).set(samples);
        this.buffers.set(effect, buffer);
      }
      return context;
    } catch {
      this.contextUnavailable = true;
      return null;
    }
  }

  private stopActiveSounds(): void {
    const now = this.context?.currentTime ?? 0;
    for (const [source, gain] of [...this.activeSources]) {
      try {
        gain.gain.setValueAtTime(0, now);
        source.stop();
      } catch {
        // Audio nodes can already be stopped when the browser fires `ended`.
      }
      this.releaseSource(source, gain);
    }
  }

  private releaseSource(source: AudioBufferSourceNode, gain: GainNode): void {
    if (!this.activeSources.delete(source)) return;
    source.disconnect();
    gain.disconnect();
  }
}
