"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  DEFAULT_SOUND_PREFERENCES,
  normalizeSoundPreferences,
  SoundManager,
  type SoundEffect,
  type SoundPreferences,
} from "@/lib/sound-manager";

const SOUND_PREFERENCES_KEY = "stockpilot-ui-sound-preferences";
const SOUND_PREFERENCES_EVENT = "stockpilot-ui-sound-preferences-change";
let memoryPreferencesSnapshot = "";

interface SoundContextValue {
  preferences: SoundPreferences;
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  playSound: (effect: SoundEffect) => void;
}

const EMPTY_SOUND_CONTEXT: SoundContextValue = {
  preferences: { ...DEFAULT_SOUND_PREFERENCES },
  setEnabled: () => undefined,
  setVolume: () => undefined,
  playSound: () => undefined,
};

const SoundContext = createContext<SoundContextValue>(EMPTY_SOUND_CONTEXT);

function getPreferencesSnapshot(): string {
  try {
    return window.localStorage.getItem(SOUND_PREFERENCES_KEY) ?? "";
  } catch {
    return memoryPreferencesSnapshot;
  }
}

function getServerPreferencesSnapshot(): string {
  return "";
}

function subscribeToPreferences(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(SOUND_PREFERENCES_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SOUND_PREFERENCES_EVENT, callback);
  };
}

function parsePreferencesSnapshot(snapshot: string): SoundPreferences {
  if (!snapshot) return { ...DEFAULT_SOUND_PREFERENCES };
  try {
    return normalizeSoundPreferences(JSON.parse(snapshot));
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

function storePreferences(preferences: SoundPreferences): void {
  const snapshot = JSON.stringify(preferences);
  memoryPreferencesSnapshot = snapshot;
  try {
    window.localStorage.setItem(SOUND_PREFERENCES_KEY, snapshot);
  } catch {
    // Audio preferences remain active for this page even when storage is unavailable.
  }
  window.dispatchEvent(new Event(SOUND_PREFERENCES_EVENT));
}

function soundForInteraction(
  target: EventTarget | null,
  event: Event,
): SoundEffect | null {
  if (!(target instanceof Element)) return null;
  const interactive = target.closest<HTMLElement>(
    'a[href], button, select, [role="button"], [role="menuitem"], [role="combobox"]',
  );
  if (!interactive || interactive.closest("[data-ui-sound-ignore]")) return null;
  if (
    interactive.hasAttribute("disabled") ||
    interactive.getAttribute("aria-disabled") === "true"
  ) {
    return null;
  }

  if (event.type === "pointerdown") {
    const pointerEvent = event as PointerEvent;
    if (
      pointerEvent.button !== 0 ||
      pointerEvent.ctrlKey ||
      pointerEvent.metaKey ||
      pointerEvent.shiftKey ||
      pointerEvent.altKey
    ) {
      return null;
    }
  }

  const explicitEffect = interactive.dataset.uiSound;
  if (explicitEffect === "off") return null;
  if (
    explicitEffect === "navigation" ||
    explicitEffect === "button" ||
    explicitEffect === "dropdown" ||
    explicitEffect === "modal" ||
    explicitEffect === "success" ||
    explicitEffect === "error" ||
    explicitEffect === "warning" ||
    explicitEffect === "notification"
  ) {
    return explicitEffect;
  }

  if (interactive instanceof HTMLAnchorElement) {
    if (interactive.target === "_blank") return null;
    try {
      const destination = new URL(interactive.href, window.location.href);
      if (destination.origin !== window.location.origin) return null;
      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search &&
        destination.hash === window.location.hash
      ) {
        return null;
      }
      return "navigation";
    } catch {
      return null;
    }
  }

  if (interactive.matches("select, [role='combobox']")) return "dropdown";
  if (interactive.getAttribute("aria-haspopup") === "dialog") return "modal";
  if (
    interactive.hasAttribute("aria-expanded") ||
    interactive.hasAttribute("aria-haspopup")
  ) {
    return "dropdown";
  }
  if (interactive.closest('[role="dialog"], [aria-modal="true"]')) return "modal";
  return "button";
}

export function useDashboardSound(): SoundContextValue {
  return useContext(SoundContext);
}

export function SoundManagerProvider({ children }: { children: ReactNode }) {
  const storedPreferences = useSyncExternalStore(
    subscribeToPreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot,
  );
  const preferences = useMemo(
    () => parsePreferencesSnapshot(storedPreferences),
    [storedPreferences],
  );
  const managerRef = useRef<SoundManager | null>(null);
  const preferencesRef = useRef(preferences);
  const rootRef = useRef<HTMLDivElement>(null);

  const updatePreferences = useCallback((next: SoundPreferences) => {
    const normalized = normalizeSoundPreferences(next);
    preferencesRef.current = normalized;
    managerRef.current?.setPreferences(normalized);
    storePreferences(normalized);
  }, []);

  const setEnabled = useCallback(
    (enabled: boolean) =>
      updatePreferences({ ...preferencesRef.current, enabled }),
    [updatePreferences],
  );

  const setVolume = useCallback(
    (volume: number) =>
      updatePreferences({ ...preferencesRef.current, volume }),
    [updatePreferences],
  );

  const playSound = useCallback((effect: SoundEffect) => {
    managerRef.current?.play(effect);
  }, []);

  useEffect(() => {
    const manager = new SoundManager();
    managerRef.current = manager;

    const root = rootRef.current;
    const pointerEventsSupported = "PointerEvent" in window;
    let lastPointerTarget: HTMLElement | null = null;
    let lastPointerTime = 0;
    const handlePointerInteraction = (event: PointerEvent) => {
      if (!event.isTrusted) return;
      const effect = soundForInteraction(event.target, event);
      if (!effect) return;
      lastPointerTarget =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(
              'a[href], button, select, [role="button"], [role="menuitem"], [role="combobox"]',
            )
          : null;
      lastPointerTime = Date.now();
      manager.playFromUserGesture(effect);
    };
    const handleClickInteraction = (event: MouseEvent) => {
      if (!event.isTrusted) return;
      if (event.detail > 0 && pointerEventsSupported) {
        lastPointerTarget = null;
        return;
      }
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(
              'a[href], button, select, [role="button"], [role="menuitem"], [role="combobox"]',
            )
          : null;
      if (
        target &&
        target === lastPointerTarget &&
        Date.now() - lastPointerTime < 800
      ) {
        lastPointerTarget = null;
        return;
      }
      const effect = soundForInteraction(event.target, event);
      if (effect) manager.playFromUserGesture(effect);
    };
    if (pointerEventsSupported) {
      root?.addEventListener("pointerdown", handlePointerInteraction, true);
    }
    root?.addEventListener("click", handleClickInteraction, true);

    return () => {
      if (pointerEventsSupported) {
        root?.removeEventListener("pointerdown", handlePointerInteraction, true);
      }
      root?.removeEventListener("click", handleClickInteraction, true);
      managerRef.current = null;
      manager.dispose();
    };
  }, []);

  useEffect(() => {
    preferencesRef.current = preferences;
    managerRef.current?.setPreferences(preferences);
  }, [preferences]);

  const contextValue = useMemo(
    () => ({ preferences, setEnabled, setVolume, playSound }),
    [preferences, setEnabled, setVolume, playSound],
  );

  return (
    <SoundContext.Provider value={contextValue}>
      <div ref={rootRef} className="contents">
        {children}
        <DashboardSoundSettings />
      </div>
    </SoundContext.Provider>
  );
}

function DashboardSoundSettings() {
  const { preferences, setEnabled, setVolume } = useDashboardSound();
  const [open, setOpen] = useState(false);
  const controlRef = useRef<HTMLDivElement>(null);
  const panelId = "dashboard-sound-settings";

  useEffect(() => {
    if (!open) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!controlRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div
      ref={controlRef}
      className="fixed bottom-4 right-4 z-40 text-[#1A120B]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close sound settings" : "Open sound settings"}
        onClick={() => setOpen((current) => !current)}
        data-ui-sound-ignore
        className="flex items-center gap-2 rounded-full border border-[#D5CEA3] bg-[#FAF8F2] px-3 py-2 text-xs font-medium shadow-md transition-colors hover:bg-[#EFEBD6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3C2A21] motion-reduce:transition-none"
      >
        {preferences.enabled ? (
          <Volume2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4" aria-hidden="true" />
        )}
        <span>Sound {preferences.enabled ? "on" : "off"}</span>
      </button>

      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="Dashboard sound settings"
          data-ui-sound-ignore
          className="absolute bottom-12 right-0 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-[#D5CEA3] bg-[#FAF8F2] p-4 shadow-xl"
        >
          <h2 className="text-sm font-semibold">Sound settings</h2>
          <p className="mt-1 text-xs text-[#6E5D53]">
            Sound effects are muted until you turn them on.
          </p>

          <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
            <span>Enable sound effects</span>
            <input
              type="checkbox"
              checked={preferences.enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-4 w-4 accent-[#3C2A21]"
            />
          </label>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="dashboard-sound-volume" className="text-xs font-medium">
                Volume
              </label>
              <output htmlFor="dashboard-sound-volume" className="text-xs tabular-nums">
                {Math.round(preferences.volume * 100)}%
              </output>
            </div>
            <input
              id="dashboard-sound-volume"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={preferences.volume}
              onChange={(event) => setVolume(Number(event.target.value))}
              className="mt-2 w-full accent-[#3C2A21]"
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
