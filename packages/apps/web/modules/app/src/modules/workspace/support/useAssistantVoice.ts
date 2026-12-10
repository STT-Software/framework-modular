import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadProfilePreferences, superAdminSessionStore } from "@/modules/super-admin-auth";

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike | undefined;
}

interface SpeechRecognitionEventLike {
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
}

export interface UseAssistantVoiceResult {
  isDictationSupported: boolean;
  isListening: boolean;
  voiceError: string | null;
  clearVoiceError: () => void;
  startDictation: (
    onTranscript: (text: string, isFinal: boolean) => void,
    onEnd?: (finalText: string) => void,
  ) => void;
  stopDictation: () => void;
  requestMicrophoneAccess: () => Promise<boolean>;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapSpeechError(errorCode: string): string | null {
  switch (errorCode) {
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "No se concedió permiso para usar el micrófono. Habilítalo en la configuración de tu navegador.";
    case "audio-capture":
      return "No se detectó ningún micrófono disponible en tu dispositivo.";
    case "no-speech":
      return "No escuchamos voz. Inténtalo de nuevo hablando cerca del micrófono.";
    case "network":
      return "Hubo un problema de conexión con el servicio de voz. Inténtalo de nuevo.";
    default:
      return "No fue posible completar el reconocimiento de voz. Inténtalo de nuevo.";
  }
}

/**
 * Browser Web Speech API dictation and microphone permission helper for the Necto Assistant.
 * Uses local structural types for SpeechRecognition and cleans up active sessions on unmount.
 */
export function useAssistantVoice(): UseAssistantVoiceResult {
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const isMountedRef = useRef(true);
  const intentionalStopRef = useRef(false);

  const isDictationSupported = useMemo(
    () => getSpeechRecognitionConstructor() !== null,
    [],
  );

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  const stopDictation = useCallback(() => {
    intentionalStopRef.current = true;
    const active = recognitionRef.current;
    if (active) {
      active.onresult = null;
      active.onerror = null;
      active.onend = null;
      try {
        active.abort();
      } catch {
        // Ignore abort errors when recognition has already ended.
      }
      recognitionRef.current = null;
    }
    if (isMountedRef.current) {
      setIsListening(false);
    }
  }, []);

  const startDictation = useCallback(
    (
      onTranscript: (text: string, isFinal: boolean) => void,
      onEnd?: (finalText: string) => void,
    ) => {
      stopDictation();
      setVoiceError(null);

      const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) {
        setVoiceError(
          "El dictado por voz no está disponible en este navegador. Prueba con Chrome o Edge.",
        );
        return;
      }

      const recognition = new SpeechRecognitionCtor();
      recognition.lang = loadProfilePreferences(superAdminSessionStore.superAdmin?.id).language;
      recognition.interimResults = true;
      recognition.continuous = false;

      let latestTranscript = "";
      intentionalStopRef.current = false;

      recognition.onresult = (event) => {
        if (!isMountedRef.current || recognitionRef.current !== recognition) return;

        let combined = "";
        let isFinal = false;

        for (let index = 0; index < event.results.length; index += 1) {
          const result = event.results[index];
          const alternative = result?.[0];
          if (alternative?.transcript) {
            combined += alternative.transcript;
          }
          if (result?.isFinal) {
            isFinal = true;
          }
        }

        const normalized = combined.trim();
        latestTranscript = normalized;
        if (normalized) {
          onTranscript(normalized, isFinal);
        }
      };

      recognition.onerror = (event) => {
        if (!isMountedRef.current || recognitionRef.current !== recognition) return;
        const message = mapSpeechError(event.error);
        if (message) {
          setVoiceError(message);
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (isMountedRef.current) {
          setIsListening(false);
        }
        if (!intentionalStopRef.current) {
          onEnd?.(latestTranscript);
        }
      };

      recognitionRef.current = recognition;

      try {
        recognition.start();
        setIsListening(true);
      } catch {
        recognitionRef.current = null;
        setIsListening(false);
        setVoiceError("No pudimos iniciar el micrófono. Inténtalo de nuevo.");
      }
    },
    [stopDictation],
  );

  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    setVoiceError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setVoiceError(
        "Tu navegador no permite solicitar acceso al micrófono desde esta sesión.",
      );
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return true;
    } catch (error) {
      const errorName = error instanceof DOMException ? error.name : "";
      if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
        setVoiceError(
          "Permiso de micrófono denegado. Habilítalo en la configuración de tu navegador para usar el modo voz.",
        );
      } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
        setVoiceError("No se encontró un micrófono conectado en tu dispositivo.");
      } else {
        setVoiceError(
          "No pudimos acceder a tu micrófono. Verifica los permisos del navegador e inténtalo de nuevo.",
        );
      }
      return false;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      const active = recognitionRef.current;
      if (active) {
        active.onresult = null;
        active.onerror = null;
        active.onend = null;
        try {
          active.abort();
        } catch {
          // Ignore abort errors during unmount.
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  return {
    isDictationSupported,
    isListening,
    voiceError,
    clearVoiceError,
    startDictation,
    stopDictation,
    requestMicrophoneAccess,
  };
}
