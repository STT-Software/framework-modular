import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { NectoLogo } from "@/brand/NectoLogo";
import { cn } from "@/utils";
import { appendDictationTranscript, composeAssistantMessage } from "../support/assistantPanelHelpers";
import { useAssistantVoice } from "../support/useAssistantVoice";
import { openSupportWidget } from "../support/supportEvents";

export interface WorkspaceAssistantDockProps {
  visible: boolean;
  onOpenPanel: () => void;
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.9" />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function VoiceWaveIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RightPanelIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M15.5 4.5v15" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function SendArrowIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 19V5m-6 6 6-6 6 6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PaperclipMiniIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseMiniIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6 6 18M6 6l12 12"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Sleek bottom-center floating Necto Assistant pill launcher.
 * Automatically stays hidden while the right-hand Assistant panel is open or while the inline
 * Home assistant bar is already visible in the viewport, so there is never more than one active
 * chat input on screen at a time.
 */
export function WorkspaceAssistantDock({ visible, onOpenPanel }: WorkspaceAssistantDockProps) {
  const [query, setQuery] = useState("");
  const [attachedFile, setAttachedFile] = useState<{ name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dictationBaseRef = useRef("");

  const {
    isListening,
    voiceError,
    clearVoiceError,
    startDictation,
    stopDictation,
  } = useAssistantVoice();

  useEffect(() => {
    if (!visible) {
      stopDictation();
      clearVoiceError();
    }
  }, [visible, stopDictation, clearVoiceError]);

  if (!visible) {
    return null;
  }

  const canSubmit = query.trim().length > 0 || attachedFile !== null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    stopDictation();
    clearVoiceError();

    const composed = composeAssistantMessage(query, attachedFile?.name);
    if (composed) {
      openSupportWidget("chat", { question: composed });
      setQuery("");
      setAttachedFile(null);
      return;
    }

    onOpenPanel();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setAttachedFile({ name: file.name });
    }
    event.target.value = "";
  };

  const handleToggleDictation = () => {
    if (isListening) {
      stopDictation();
      return;
    }
    clearVoiceError();
    dictationBaseRef.current = query;
    startDictation((transcript) => {
      setQuery(appendDictationTranscript(dictationBaseRef.current, transcript));
    });
  };

  return (
    <div className="ws-assistant-dock-wrap pointer-events-none sticky bottom-4 z-30 mx-auto mt-6 flex w-full max-w-[468px] flex-col items-center gap-2 px-2">
      {/* Compact attachment or voice feedback pill floating just above the bar */}
      {(attachedFile || voiceError) && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          {attachedFile && (
            <span className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full border border-gray-200/90 bg-white/95 px-2.5 py-1 text-xs font-normal text-[#212121] shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-gray-900/95 dark:text-[#ececec]">
              <PaperclipMiniIcon />
              <span className="truncate">{attachedFile.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-[#212121] dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Quitar archivo adjunto"
                title="Quitar archivo adjunto"
              >
                <CloseMiniIcon />
              </button>
            </span>
          )}

          {voiceError && (
            <span
              role="status"
              className="inline-flex max-w-[340px] items-center gap-2 rounded-full border border-amber-200/90 bg-amber-50/95 px-3 py-1 text-xs font-normal text-amber-900 shadow-sm backdrop-blur-md dark:border-amber-500/30 dark:bg-amber-950/90 dark:text-amber-200"
            >
              <span className="truncate">{voiceError}</span>
              <button
                type="button"
                onClick={clearVoiceError}
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full opacity-75 hover:opacity-100"
                aria-label="Cerrar aviso"
              >
                <CloseMiniIcon />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Floating pill composer */}
      <form
        onSubmit={handleSubmit}
        aria-label="Acceso rápido al Asistente Necto"
        className="ws-assistant-dock pointer-events-auto flex w-full items-center gap-1.5 rounded-full border border-gray-200/90 bg-white/95 py-1.5 pr-2 pl-2.5 shadow-[0_12px_32px_-12px_rgba(16,24,40,0.22)] backdrop-blur-md transition-all focus-within:border-[#190088]/45 focus-within:shadow-[0_14px_34px_-10px_rgba(25,0,136,0.22)] dark:border-white/10 dark:bg-gray-900/95 dark:shadow-[0_16px_38px_-12px_rgba(0,0,0,0.7)] dark:focus-within:border-[#97d6df]/50"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.txt,.csv"
          className="ws-sr-only"
          tabIndex={-1}
          onChange={handleFileChange}
          aria-hidden="true"
        />

        <span
          className="ws-assistant-brand-mark flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-200/80 bg-gray-50 dark:border-white/10 dark:bg-white/[0.05]"
          aria-hidden="true"
        >
          <NectoLogo variant="mark" width={15} height={15} />
        </span>

        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Pregunta al Asistente Necto…"
          aria-label="Pregunta al Asistente Necto"
          className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm text-[#212121] placeholder:text-[#212121]/50 focus:outline-hidden dark:text-[#ececec] dark:placeholder:text-[#ececec]/50"
        />

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Adjuntar archivo"
            title="Adjuntar archivo"
          >
            <PlusIcon />
          </button>

          <button
            type="button"
            onClick={handleToggleDictation}
            aria-pressed={isListening}
            aria-label={isListening ? "Detener dictado por voz" : "Dictar por voz"}
            title={isListening ? "Detener dictado" : "Dictar por voz"}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors",
              isListening
                ? "ws-voice-listening bg-[#ff3f1a]/15 text-[#ff3f1a]"
                : "text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white",
            )}
          >
            <MicIcon />
          </button>

          {canSubmit ? (
            <button
              type="submit"
              aria-label="Enviar pregunta al Asistente Necto"
              title="Enviar pregunta"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#ff3f1a] text-white shadow-xs transition-all hover:bg-[#e5351a] active:scale-95"
            >
              <SendArrowIcon />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openSupportWidget("chat", { view: "chat", action: "voice" })}
              aria-label="Conversación por voz"
              title="Conversación por voz"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <VoiceWaveIcon />
            </button>
          )}

          <span
            className="mx-1 h-4 w-px shrink-0 bg-gray-200 dark:bg-white/10"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onOpenPanel}
            aria-label="Abrir panel del Asistente Necto"
            title="Abrir panel lateral"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <RightPanelIcon />
          </button>
        </div>
      </form>
    </div>
  );
}

export default WorkspaceAssistantDock;
