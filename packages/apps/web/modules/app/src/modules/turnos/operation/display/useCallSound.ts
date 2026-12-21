import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomScreen } from "../types";
import { shouldAnnounce } from "./room";

export function chime(context: AudioContext) {
  [659.25, 880].forEach((frequency, index) => {
    const at = context.currentTime + index * 0.16;
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.115, at + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.98);
    tone.connect(gain).connect(context.destination);
    tone.start(at);
    tone.stop(at + 1);
  });
}

export function useCallSound(screen: RoomScreen | null) {
  const context = useRef<AudioContext | null>(null);
  const [active, setActive] = useState(false);
  const last = useRef<string>();
  const allowed = !!screen && screen.available && screen.settings.enabled && screen.settings.playSound;
  const toggle = useCallback(async (warn: (message: string) => void) => {
    if (!allowed) return warn("El sonido está desactivado en los ajustes de la sala.");
    if (active) return setActive(false);
    try {
      const audio = (context.current ??= new AudioContext());
      await audio.resume();
      chime(audio);
      setActive(true);
    } catch {
      warn("No se pudo activar el sonido en este navegador.");
    }
  }, [active, allowed]);

  useEffect(
    () => () => {
      void context.current?.close();
    },
    [],
  );
  useEffect(() => {
    // Keep the user's audio permission across temporary connection failures.
    if (!screen) return;
    const { current, calls } = screen;
    if (!allowed) setActive(false);
    if (active && allowed && context.current && shouldAnnounce(last.current, current)) {
      chime(context.current);
    }
    last.current = [last.current ?? "", current?.calledAt ?? "", calls[0]?.calledAt ?? ""].sort().at(-1);
  }, [active, allowed, screen]);
  return { active: active && allowed, toggle };
}
