import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SOUND_PREFERENCES,
  normalizeSoundPreferences,
  SoundManager,
} from "@/lib/sound-manager";

function createAudioContextMock() {
  const sources: AudioBufferSourceNode[] = [];
  const gains: GainNode[] = [];
  const context = {
    currentTime: 0,
    destination: {},
    state: "running",
    createBuffer: vi.fn((_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    })),
    createBufferSource: vi.fn(() => {
      const source = {
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null,
        start: vi.fn(),
        stop: vi.fn(),
      } as unknown as AudioBufferSourceNode;
      sources.push(source);
      return source;
    }),
    createGain: vi.fn(() => {
      const gain = {
        gain: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode;
      gains.push(gain);
      return gain;
    }),
    resume: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
  } as unknown as AudioContext;

  return { context, gains, sources };
}

describe("dashboard sound manager", () => {
  it("uses safe defaults and clamps persisted volume", () => {
    expect(normalizeSoundPreferences(null)).toEqual(DEFAULT_SOUND_PREFERENCES);
    expect(
      normalizeSoundPreferences({ enabled: true, volume: 1.4 }),
    ).toEqual({ enabled: true, volume: 1 });
    expect(
      normalizeSoundPreferences({ enabled: "yes", volume: Number.NaN }),
    ).toEqual(DEFAULT_SOUND_PREFERENCES);
  });

  it("creates audio only when enabled and starts one sound per interaction", () => {
    const { context, gains, sources } = createAudioContextMock();
    const contextFactory = vi.fn(() => context);
    const manager = new SoundManager(contextFactory);

    manager.playFromUserGesture("button");
    expect(contextFactory).not.toHaveBeenCalled();

    manager.setPreferences({ enabled: true, volume: 0.35 });
    manager.play("button");
    expect(contextFactory).not.toHaveBeenCalled();

    manager.playFromUserGesture("button");
    manager.play("button");
    expect(contextFactory).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalledTimes(1);
    expect(gains[0].gain.setValueAtTime).toHaveBeenCalledWith(0.35, 0);

    manager.play("success");
    expect(sources).toHaveLength(1);

    sources[0].onended?.(new Event("ended"));
    manager.playFromUserGesture("success");
    expect(contextFactory).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(2);
  });

  it("immediately stops playback when disabled", () => {
    const { context, gains, sources } = createAudioContextMock();
    const manager = new SoundManager(() => context);
    manager.setPreferences({ enabled: true, volume: 0.5 });

    manager.playFromUserGesture("notification");
    manager.setPreferences({ enabled: false, volume: 0.5 });

    expect(gains[0].gain.setValueAtTime).toHaveBeenLastCalledWith(0, 0);
    expect(sources[0].stop).toHaveBeenCalledTimes(1);
    manager.dispose();
  });
});
