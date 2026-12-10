import { observer } from "mobx-react-lite";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useNavigate } from "react-router";
import { NectoLogo } from "@/brand/NectoLogo";
import { SUPPORT_WHATSAPP_URL } from "@/brand/supportChannels";
import { HELP_PATH } from "@/modules/help";
import { superAdminSessionStore, useProfilePreferences } from "@/modules/super-admin-auth";
import { cn } from "@/utils";
import {
  appendDictationTranscript,
  composeAssistantMessage,
  formatAssistantTimestamp,
  formatAssistantTitle,
  formatRelativeConversationTime,
  groupAssistantConversations,
  loadAssistantHistory,
  loadAssistantMemoryEnabled,
  saveAssistantHistory,
  saveAssistantMemoryEnabled,
  shouldSubmitComposerKey,
  upsertAssistantConversation,
  type AssistantConversation,
  type AssistantStoredMessage,
} from "../support/assistantPanelHelpers";
import { SUPPORT_QUICK_TOPICS, replyToSupportQuestion } from "../support/supportKnowledge";
import { useAssistantVoice } from "../support/useAssistantVoice";
import type { AssistantPanelAction, AssistantPanelView } from "../support/supportEvents";

const ASSISTANT_REPLY_DELAY_MS = 360;
const COMPOSER_MAX_HEIGHT_PX = 120;

interface PendingReply {
  id: number;
  conversationId: string;
  accountId: string | null;
  question: string;
}

type AssistantVoiceMode = "idle" | "consent" | "listening" | "error";

export interface WorkspaceAssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  pendingQuestion: string | null;
  onPendingQuestionConsumed: () => void;
  requestedView?: AssistantPanelView | null;
  onRequestedViewConsumed?: () => void;
  requestedAction?: AssistantPanelAction | null;
  onRequestedActionConsumed?: () => void;
}

function HistoryIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function ComposeIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.375 2.625a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.375-9.375Z" />
    </svg>
  );
}

function ExpandWidthIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function CollapseWidthIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function TrashMiniIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="4" y1="8" x2="10" y2="8" />
      <line x1="14" y1="8" x2="20" y2="8" />
      <circle cx="12" cy="8" r="2" />
      <line x1="4" y1="16" x2="14" y2="16" />
      <line x1="18" y1="16" x2="20" y2="16" />
      <circle cx="16" cy="16" r="2" />
    </svg>
  );
}

function SendArrowIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function MicIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="21" />
      <line x1="9" y1="21" x2="15" y2="21" />
    </svg>
  );
}

function VoiceWaveIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="4" y1="10" x2="4" y2="14" />
      <line x1="8" y1="7" x2="8" y2="17" />
      <line x1="12" y1="4" x2="12" y2="20" />
      <line x1="16" y1="7" x2="16" y2="17" />
      <line x1="20" y1="10" x2="20" y2="14" />
    </svg>
  );
}

function PaperclipIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function HelpCircleIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.4" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ExternalLinkIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 5h5v5" />
      <path d="M10 14 19 5" />
      <path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4" />
    </svg>
  );
}

function CloseMiniIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/**
 * Integrated right-hand assistant panel docked inside `WorkspaceLayout` via `BaseAppShell`'s
 * `rightPanel` slot. Supports docked desktop mode (`xl+`), mobile/tablet slide-over drawer,
 * full-screen expanded mode (`sm+`), a clean empty start screen, and per-SuperAdmin-account
 * conversation history persisted in `localStorage`.
 */
export const WorkspaceAssistantPanel = observer(
  ({
    isOpen,
    onClose,
    pendingQuestion,
    onPendingQuestionConsumed,
    requestedView = null,
    onRequestedViewConsumed,
    requestedAction = null,
    onRequestedActionConsumed,
  }: WorkspaceAssistantPanelProps) => {
    const navigate = useNavigate();
    const accountId = superAdminSessionStore.superAdmin?.id ?? null;
    const preferences = useProfilePreferences(accountId);

    const [conversations, setConversations] = useState<AssistantConversation[]>(() =>
      loadAssistantHistory(accountId),
    );
    const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
    const [messages, setMessages] = useState<AssistantStoredMessage[]>([]);
    const [pendingReply, setPendingReply] = useState<PendingReply | null>(null);
    const [inputText, setInputText] = useState("");
    const [attachedFile, setAttachedFile] = useState<{ name: string } | null>(null);
    const [isAttachMenuOpen, setIsAttachMenuOpen] = useState(false);
    const [voiceMode, setVoiceMode] = useState<AssistantVoiceMode>("idle");
    const [isRequestingMic, setIsRequestingMic] = useState(false);
    const [voiceLiveTranscript, setVoiceLiveTranscript] = useState("");
    const [voiceCardError, setVoiceCardError] = useState<string | null>(null);
    const [view, setView] = useState<AssistantPanelView>("chat");
    const [isExpanded, setIsExpanded] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [memoryEnabled, setMemoryEnabled] = useState<boolean>(() =>
      loadAssistantMemoryEnabled(accountId),
    );
    const [threadStartedAt, setThreadStartedAt] = useState<Date>(() => new Date());

    const {
      isDictationSupported,
      isListening,
      voiceError,
      clearVoiceError,
      startDictation,
      stopDictation,
      requestMicrophoneAccess,
    } = useAssistantVoice();

    const prevAccountIdRef = useRef<string | null>(accountId);
    const accountIdRef = useRef<string | null>(accountId);
    accountIdRef.current = accountId;

    const memoryEnabledRef = useRef<boolean>(memoryEnabled);
    memoryEnabledRef.current = memoryEnabled;

    const settingsContainerRef = useRef<HTMLDivElement>(null);
    const settingsButtonRef = useRef<HTMLButtonElement>(null);
    const attachMenuRef = useRef<HTMLDivElement>(null);
    const attachButtonRef = useRef<HTMLButtonElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const dictationBaseTextRef = useRef("");
    const voiceSentRef = useRef(false);
    const voiceLiveTranscriptRef = useRef("");
    voiceLiveTranscriptRef.current = voiceLiveTranscript;

    const conversationsRef = useRef<AssistantConversation[]>(conversations);
    conversationsRef.current = conversations;

    const activeConversationIdRef = useRef<string | null>(activeConversationId);
    activeConversationIdRef.current = activeConversationId;

    const messagesRef = useRef<AssistantStoredMessage[]>(messages);
    messagesRef.current = messages;

    const threadStartedAtRef = useRef<Date>(threadStartedAt);
    threadStartedAtRef.current = threadStartedAt;

    const conversationSeqRef = useRef(0);
    const messageSeqRef = useRef(0);
    const replySeqRef = useRef(0);
    const consumedPendingRef = useRef<string | null>(null);
    const wasOpenRef = useRef(isOpen);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const isReplying = pendingReply !== null;
    const hasUserMessages = messages.length > 0;
    const hasComposerContent = inputText.trim().length > 0 || attachedFile !== null;
    const canSend = hasComposerContent && !isReplying;

    const conversationTitle = useMemo(() => formatAssistantTitle(messages), [messages]);
    const formattedTimestamp = useMemo(
      () => formatAssistantTimestamp(threadStartedAt, preferences),
      [threadStartedAt, preferences],
    );

    const historyReferenceDate = useMemo(() => new Date(), [conversations, view, isOpen]);
    const historyGroups = useMemo(
      () => groupAssistantConversations(conversations, historyReferenceDate),
      [conversations, historyReferenceDate],
    );

    const focusComposer = useCallback(() => {
      window.requestAnimationFrame(() => {
        textareaRef.current?.focus({ preventScroll: true });
      });
    }, []);

    const persistConversation = useCallback(
      (
        targetAccountId: string | null,
        conversationId: string,
        nextMessages: AssistantStoredMessage[],
        createdAtIso: string,
      ) => {
        if (!memoryEnabledRef.current) {
          return;
        }
        const nowIso = new Date().toISOString();
        const entry: AssistantConversation = {
          id: conversationId,
          title: formatAssistantTitle(nextMessages),
          createdAt: createdAtIso,
          updatedAt: nowIso,
          messages: nextMessages,
        };
        const nextConversations = upsertAssistantConversation(conversationsRef.current, entry);
        conversationsRef.current = nextConversations;
        setConversations(nextConversations);
        saveAssistantHistory(targetAccountId, nextConversations);
      },
      [],
    );

    // Reload history and reset the active conversation cleanly whenever the SuperAdmin account changes.
    useEffect(() => {
      if (prevAccountIdRef.current === accountId) return;
      prevAccountIdRef.current = accountId;

      const loaded = loadAssistantHistory(accountId);
      conversationsRef.current = loaded;
      setConversations(loaded);

      const loadedMemory = loadAssistantMemoryEnabled(accountId);
      memoryEnabledRef.current = loadedMemory;
      setMemoryEnabled(loadedMemory);
      setIsSettingsOpen(false);

      activeConversationIdRef.current = null;
      setActiveConversationId(null);

      messagesRef.current = [];
      setMessages([]);

      setPendingReply(null);
      setInputText("");
      setAttachedFile(null);
      setIsAttachMenuOpen(false);
      stopDictation();
      clearVoiceError();
      setVoiceMode("idle");
      setVoiceLiveTranscript("");
      setVoiceCardError(null);
      setView("chat");

      const now = new Date();
      threadStartedAtRef.current = now;
      setThreadStartedAt(now);
    }, [accountId, stopDictation, clearVoiceError]);

    // Reset full-screen expansion, popovers, and voice state whenever the panel closes.
    useEffect(() => {
      if (!isOpen) {
        setIsExpanded(false);
        setIsSettingsOpen(false);
        setIsAttachMenuOpen(false);
        stopDictation();
        clearVoiceError();
        setVoiceMode("idle");
        setVoiceLiveTranscript("");
        setVoiceCardError(null);
      }
    }, [isOpen, stopDictation, clearVoiceError]);

    // Dismiss popovers and active voice capture when switching away from chat view.
    useEffect(() => {
      if (view !== "chat") {
        setIsSettingsOpen(false);
        setIsAttachMenuOpen(false);
        stopDictation();
        clearVoiceError();
        setVoiceMode("idle");
        setVoiceLiveTranscript("");
        setVoiceCardError(null);
      }
    }, [view, stopDictation, clearVoiceError]);

    useEffect(() => {
      if (!isAttachMenuOpen) return;

      const handlePointerDown = (event: MouseEvent) => {
        const target = event.target as Node | null;
        if (!target) return;
        if (
          attachMenuRef.current?.contains(target) ||
          attachButtonRef.current?.contains(target)
        ) {
          return;
        }
        setIsAttachMenuOpen(false);
      };

      document.addEventListener("mousedown", handlePointerDown);
      return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [isAttachMenuOpen]);

    useEffect(() => {
      if (!isSettingsOpen) return;

      const handlePointerDown = (event: MouseEvent) => {
        const target = event.target as Node | null;
        if (!target) return;
        if (
          settingsContainerRef.current?.contains(target) ||
          settingsButtonRef.current?.contains(target)
        ) {
          return;
        }
        setIsSettingsOpen(false);
      };

      document.addEventListener("mousedown", handlePointerDown);
      return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [isSettingsOpen]);

    const enqueueQuestion = useCallback(
      (rawQuestion: string) => {
        const trimmed = rawQuestion.trim();
        if (!trimmed) return;

        setView("chat");

        let convId = activeConversationIdRef.current;
        let createdAtIso: string;

        if (!convId) {
          conversationSeqRef.current += 1;
          convId = `conv-${Date.now()}-${conversationSeqRef.current}`;
          activeConversationIdRef.current = convId;
          setActiveConversationId(convId);

          const started = new Date();
          threadStartedAtRef.current = started;
          setThreadStartedAt(started);
          createdAtIso = started.toISOString();
        } else {
          const existing = conversationsRef.current.find((item) => item.id === convId);
          createdAtIso = existing?.createdAt ?? threadStartedAtRef.current.toISOString();
        }

        messageSeqRef.current += 1;
        const userMessage: AssistantStoredMessage = {
          id: `ws-asst-${Date.now()}-${messageSeqRef.current}`,
          role: "user",
          text: trimmed,
        };

        const nextMessages = [...messagesRef.current, userMessage];
        messagesRef.current = nextMessages;
        setMessages(nextMessages);

        const currentAccountId = accountIdRef.current;
        persistConversation(currentAccountId, convId, nextMessages, createdAtIso);

        replySeqRef.current += 1;
        setPendingReply({
          id: replySeqRef.current,
          conversationId: convId,
          accountId: currentAccountId,
          question: trimmed,
        });
      },
      [persistConversation],
    );

    // Refresh timestamp when opening a fresh chat and gently focus the composer.
    useEffect(() => {
      const justOpened = isOpen && !wasOpenRef.current;
      wasOpenRef.current = isOpen;

      if (!justOpened) return;

      if (messagesRef.current.length === 0) {
        const now = new Date();
        threadStartedAtRef.current = now;
        setThreadStartedAt(now);
      }

      if (view === "chat" && requestedView !== "history" && requestedAction !== "voice") {
        focusComposer();
      }
    }, [isOpen, view, requestedView, requestedAction, focusComposer]);

    // Consume external view requests (e.g., "Recientes" chip on WorkspaceHomePage).
    useEffect(() => {
      if (!requestedView || !isOpen) return;
      setView(requestedView);
      onRequestedViewConsumed?.();
    }, [isOpen, requestedView, onRequestedViewConsumed]);

    const openComposerAction = useCallback((action: AssistantPanelAction) => {
      setView("chat");
      setIsSettingsOpen(false);
      if (action === "attach") {
        setVoiceMode("idle");
        setIsAttachMenuOpen(true);
        return;
      }
      stopDictation();
      clearVoiceError();
      setIsAttachMenuOpen(false);
      setVoiceCardError(null);
      setVoiceLiveTranscript("");
      setVoiceMode("consent");
    }, [stopDictation, clearVoiceError]);

    useEffect(() => {
      if (!requestedAction || !isOpen) return;
      openComposerAction(requestedAction);
      onRequestedActionConsumed?.();
    }, [isOpen, requestedAction, onRequestedActionConsumed, openComposerAction]);

    // Consume external pending questions exactly once, StrictMode-safe.
    useEffect(() => {
      if (!pendingQuestion) {
        consumedPendingRef.current = null;
        return;
      }
      if (!isOpen) return;
      if (consumedPendingRef.current === pendingQuestion) return;

      consumedPendingRef.current = pendingQuestion;
      onPendingQuestionConsumed();
      enqueueQuestion(pendingQuestion);
    }, [isOpen, pendingQuestion, onPendingQuestionConsumed, enqueueQuestion]);

    // Produce deterministic local Necto replies attached strictly to the originating conversation.
    useEffect(() => {
      if (!pendingReply) return;

      const timerId = window.setTimeout(() => {
        if (
          activeConversationIdRef.current !== pendingReply.conversationId ||
          accountIdRef.current !== pendingReply.accountId
        ) {
          return;
        }

        const answer = replyToSupportQuestion(pendingReply.question);
        messageSeqRef.current += 1;
        const assistantMessage: AssistantStoredMessage = {
          id: `ws-asst-${Date.now()}-${messageSeqRef.current}`,
          role: "assistant",
          text: answer,
        };

        const nextMessages = [...messagesRef.current, assistantMessage];
        messagesRef.current = nextMessages;
        setMessages(nextMessages);

        const existing = conversationsRef.current.find(
          (item) => item.id === pendingReply.conversationId,
        );
        const createdAtIso = existing?.createdAt ?? threadStartedAtRef.current.toISOString();
        persistConversation(
          pendingReply.accountId,
          pendingReply.conversationId,
          nextMessages,
          createdAtIso,
        );

        setPendingReply(null);
      }, ASSISTANT_REPLY_DELAY_MS);

      return () => window.clearTimeout(timerId);
    }, [pendingReply, persistConversation]);

    // Dismiss open popovers or voice mode first on Escape, otherwise close the assistant panel.
    useEffect(() => {
      if (!isOpen) return;

      const handleKeyDown = (event: globalThis.KeyboardEvent) => {
        if (event.key === "Escape") {
          if (isAttachMenuOpen) {
            setIsAttachMenuOpen(false);
            return;
          }
          if (isSettingsOpen) {
            setIsSettingsOpen(false);
            return;
          }
          if (voiceMode !== "idle") {
            stopDictation();
            clearVoiceError();
            setVoiceMode("idle");
            setVoiceLiveTranscript("");
            setVoiceCardError(null);
            focusComposer();
            return;
          }
          onClose();
        }
      };

      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen, isAttachMenuOpen, isSettingsOpen, voiceMode, stopDictation, clearVoiceError, focusComposer, onClose]);

    // Keep the newest message or typing indicator scrolled into view.
    useEffect(() => {
      if (!isOpen || view !== "chat" || messages.length === 0) return;
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, [messages.length, isReplying, isOpen, view]);

    // Auto-resize composer textarea cleanly for multi-line messages.
    useEffect(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(textarea.scrollHeight, COMPOSER_MAX_HEIGHT_PX)}px`;
    }, [inputText, view, isExpanded, voiceMode]);

    const handleNewConversation = () => {
      setPendingReply(null);
      activeConversationIdRef.current = null;
      setActiveConversationId(null);
      messagesRef.current = [];
      setMessages([]);
      setInputText("");
      setAttachedFile(null);
      setIsAttachMenuOpen(false);
      stopDictation();
      clearVoiceError();
      setVoiceMode("idle");
      setVoiceLiveTranscript("");
      setVoiceCardError(null);

      const now = new Date();
      threadStartedAtRef.current = now;
      setThreadStartedAt(now);

      setView("chat");
      focusComposer();
    };

    const handleSelectConversation = (conversation: AssistantConversation) => {
      setPendingReply(null);
      activeConversationIdRef.current = conversation.id;
      setActiveConversationId(conversation.id);

      const restoredMessages = [...conversation.messages];
      messagesRef.current = restoredMessages;
      setMessages(restoredMessages);

      const parsedDate = new Date(conversation.createdAt);
      const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      threadStartedAtRef.current = validDate;
      setThreadStartedAt(validDate);

      setInputText("");
      setView("chat");
      focusComposer();
    };

    const handleDeleteConversation = (conversationId: string) => {
      const nextConversations = conversationsRef.current.filter(
        (item) => item.id !== conversationId,
      );
      conversationsRef.current = nextConversations;
      setConversations(nextConversations);
      saveAssistantHistory(accountIdRef.current, nextConversations);

      if (activeConversationIdRef.current === conversationId) {
        setPendingReply(null);
        activeConversationIdRef.current = null;
        setActiveConversationId(null);
        messagesRef.current = [];
        setMessages([]);
        const now = new Date();
        threadStartedAtRef.current = now;
        setThreadStartedAt(now);
      }
    };

    const handleSubmit = (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (isReplying) return;
      const composed = composeAssistantMessage(inputText, attachedFile?.name);
      if (!composed) return;
      stopDictation();
      clearVoiceError();
      setIsAttachMenuOpen(false);
      setInputText("");
      setAttachedFile(null);
      enqueueQuestion(composed);
    };

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        setAttachedFile({ name: file.name });
      }
      event.target.value = "";
      focusComposer();
    };

    const handleToggleDictation = () => {
      if (isListening && voiceMode === "idle") {
        stopDictation();
        return;
      }
      clearVoiceError();
      setIsAttachMenuOpen(false);
      dictationBaseTextRef.current = inputText;
      startDictation((transcript) => {
        setInputText(appendDictationTranscript(dictationBaseTextRef.current, transcript));
      });
    };

    const toggleAttachMenu = () => {
      if (isAttachMenuOpen) setIsAttachMenuOpen(false);
      else openComposerAction("attach");
    };

    const handleExitVoiceMode = () => {
      stopDictation();
      clearVoiceError();
      setVoiceMode("idle");
      setVoiceLiveTranscript("");
      setVoiceCardError(null);
      focusComposer();
    };

    const handleStopVoiceListening = () => {
      const partialTranscript = voiceLiveTranscriptRef.current.trim();
      stopDictation();
      clearVoiceError();
      setVoiceMode("idle");
      setVoiceLiveTranscript("");
      setVoiceCardError(null);
      if (partialTranscript) {
        setInputText((prev) => appendDictationTranscript(prev, partialTranscript));
      }
      focusComposer();
    };

    const handleContinueVoiceConsent = async () => {
      setIsRequestingMic(true);
      setVoiceCardError(null);
      clearVoiceError();

      const granted = await requestMicrophoneAccess();
      setIsRequestingMic(false);

      if (!granted) {
        setVoiceMode("error");
        return;
      }

      if (!isDictationSupported) {
        setVoiceCardError(
          "Tu navegador concedió acceso al micrófono, pero no admite reconocimiento de voz en vivo. Puedes escribir tu consulta con el teclado.",
        );
        setVoiceMode("error");
        return;
      }

      voiceSentRef.current = false;
      setVoiceLiveTranscript("");
      setVoiceMode("listening");

      startDictation(
        (transcript) => {
          setVoiceLiveTranscript(transcript);
        },
        (finalText) => {
          if (voiceSentRef.current) return;
          const trimmedFinal = finalText.trim();
          if (trimmedFinal) {
            voiceSentRef.current = true;
            setVoiceMode("idle");
            setVoiceLiveTranscript("");
            setVoiceCardError(null);
            enqueueQuestion(trimmedFinal);
            return;
          }
          setVoiceMode("error");
        },
      );
    };

    const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        shouldSubmitComposerKey({
          key: event.key,
          shiftKey: event.shiftKey,
          isComposing: event.nativeEvent.isComposing,
        })
      ) {
        event.preventDefault();
        handleSubmit();
      }
    };

    const handleQuickTopicClick = (question: string) => {
      if (isReplying) return;
      enqueueQuestion(question);
    };

    const handleNavigateHelpCenter = () => {
      setIsExpanded(false);
      onClose();
      navigate(HELP_PATH);
    };

    const handleToggleMemory = () => {
      setMemoryEnabled((prev) => {
        const next = !prev;
        memoryEnabledRef.current = next;
        saveAssistantMemoryEnabled(accountIdRef.current, next);
        return next;
      });
    };

    const expandButtonLabel = isExpanded ? "Contraer panel" : "Expandir a pantalla completa";
    const showExpandedBackdrop = isOpen && isExpanded;
    const showMobileBackdrop = isOpen && !isExpanded;

    return (
      <>
        {/* Full-screen expanded backdrop */}
        {showExpandedBackdrop && (
          <div
            className="ws-assistant-backdrop fixed inset-0 z-[55] bg-gray-950/40 backdrop-blur-[2px]"
            onClick={() => setIsExpanded(false)}
            aria-hidden="true"
          />
        )}

        {/* Mobile and tablet docked drawer backdrop */}
        {showMobileBackdrop && (
          <div
            className="ws-assistant-backdrop fixed inset-0 z-40 bg-gray-950/35 backdrop-blur-[2px] xl:hidden"
            onClick={onClose}
            aria-hidden="true"
          />
        )}

        {/* Docked desktop side pane / mobile slide-over drawer / full-screen expanded overlay */}
        <aside
          aria-label="Asistente Necto"
          aria-hidden={!isOpen}
          data-state={isOpen ? "open" : "closed"}
          data-expanded={isExpanded ? "true" : "false"}
          className={
            isOpen && isExpanded
              ? "ws-assistant-pane ws-assistant-pane--expanded fixed inset-3 z-[60] flex w-auto max-w-none flex-col opacity-100"
              : cn(
                  "ws-assistant-pane fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col xl:sticky xl:top-0 xl:z-auto xl:h-screen xl:max-w-none xl:shrink-0 xl:translate-x-0 xl:overflow-hidden",
                  isOpen
                    ? "translate-x-0 opacity-100 xl:w-[388px]"
                    : "translate-x-full opacity-0 pointer-events-none xl:w-0",
                )
          }
        >
          <div
            className={
              isExpanded
                ? "ws-assistant-card flex h-full w-full flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white text-gray-900 shadow-2xl dark:border-white/10 dark:bg-gray-900 dark:text-gray-100"
                : "ws-assistant-card flex h-full w-full flex-col overflow-hidden border-l border-gray-200/80 bg-white text-gray-900 shadow-2xl dark:border-white/10 dark:bg-gray-900 dark:text-gray-100 xl:my-4 xl:mr-4 xl:h-[calc(100vh-2rem)] xl:w-[372px] xl:rounded-2xl xl:border xl:border-gray-200/80 xl:shadow-theme-xs dark:xl:border-white/10"
            }
          >
            {/* Header */}
            <header
              className={cn(
                "relative flex shrink-0 items-center justify-between gap-2 border-b border-gray-200/80 dark:border-white/10",
                isExpanded ? "px-5 py-3.5" : "px-4 py-3",
              )}
            >
              {/* Left header slot */}
              {view === "history" ? (
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setView("chat")}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200/80 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Volver al chat"
                    title="Volver al chat"
                  >
                    <ChevronLeftIcon />
                  </button>
                  <h2 className="truncate text-[14px] font-semibold tracking-tight text-gray-900 dark:text-white">
                    Conversaciones
                  </h2>
                </div>
              ) : !hasUserMessages ? (
                <button
                  type="button"
                  onClick={() => setView("history")}
                  className="ws-assistant-recents-pill inline-flex items-center gap-1.5 rounded-full border border-gray-200/90 bg-white px-3 py-1.5 text-[12px] font-medium text-gray-700 shadow-2xs transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:bg-white/[0.08] dark:hover:text-white"
                  aria-label="Ver conversaciones recientes"
                >
                  <HistoryIcon size={14} />
                  <span>Recientes</span>
                  {conversations.length > 0 && (
                    <span className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-gray-100 px-1.5 text-[10px] font-semibold tabular-nums text-gray-600 dark:bg-white/10 dark:text-gray-300">
                      {conversations.length}
                    </span>
                  )}
                </button>
              ) : (
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setView("history")}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Conversaciones recientes"
                    title="Conversaciones recientes"
                  >
                    <HistoryIcon size={16} />
                  </button>
                  <h2
                    className="truncate text-[13px] font-semibold tracking-tight text-gray-900 dark:text-white"
                    title={conversationTitle}
                  >
                    {conversationTitle}
                  </h2>
                </div>
              )}

              {/* Right header controls */}
              <div className="flex shrink-0 items-center gap-1.5">
                {(view === "history" || hasUserMessages) && (
                  <button
                    type="button"
                    onClick={handleNewConversation}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200/80 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label="Nueva conversación"
                    title="Nueva conversación"
                  >
                    <ComposeIcon />
                  </button>
                )}

                {view === "chat" && (
                  <button
                    ref={settingsButtonRef}
                    type="button"
                    onClick={() => setIsSettingsOpen((prev) => !prev)}
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors",
                      isSettingsOpen
                        ? "border-[#190088]/30 bg-gray-100 text-[#190088] dark:border-[#b7adff]/40 dark:bg-white/15 dark:text-white"
                        : "border-gray-200/80 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white",
                    )}
                    aria-label="Configuración del asistente"
                    title="Configuración del asistente"
                    aria-expanded={isSettingsOpen}
                    aria-haspopup="dialog"
                  >
                    <SlidersIcon />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="hidden h-8 w-8 items-center justify-center rounded-full border border-gray-200/80 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white sm:inline-flex"
                  aria-label={expandButtonLabel}
                  title={expandButtonLabel}
                  aria-pressed={isExpanded}
                >
                  {isExpanded ? <CollapseWidthIcon /> : <ExpandWidthIcon />}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-gray-200/80 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                  aria-label="Cerrar asistente"
                  title="Cerrar asistente"
                >
                  <CloseIcon />
                </button>
              </div>

              {/* Assistant settings popover ("Memoria") */}
              {isSettingsOpen && view === "chat" && (
                <div
                  ref={settingsContainerRef}
                  role="dialog"
                  aria-label="Configuración del asistente"
                  className="ws-assistant-msg absolute right-4 top-[calc(100%+8px)] z-30 w-[min(324px,calc(100%-2rem))] rounded-2xl border border-gray-200/90 bg-white p-4 shadow-[0_12px_32px_-8px_rgba(16,24,40,0.16)] dark:border-white/10 dark:bg-gray-900 dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.55)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      id="ws-assistant-memory-label"
                      className="text-[14px] font-semibold tracking-tight text-gray-900 dark:text-white"
                    >
                      Memoria
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={memoryEnabled}
                      aria-labelledby="ws-assistant-memory-label"
                      onClick={handleToggleMemory}
                      className={cn(
                        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#190088]",
                        memoryEnabled
                          ? "bg-[#190088] dark:bg-[#ff3f1a]"
                          : "bg-gray-200 dark:bg-white/15",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-200",
                          memoryEnabled ? "translate-x-[22px]" : "translate-x-0.5",
                        )}
                      />
                    </button>
                  </div>
                  <p className="mt-2 text-[13px] leading-relaxed text-gray-600 dark:text-gray-400">
                    Permite que el Asistente Necto recuerde tus conversaciones y preferencias en este espacio.
                  </p>
                </div>
              )}
            </header>

            {/* Scrollable body */}
            <div className="custom-scrollbar flex flex-1 min-h-0 flex-col overflow-y-auto">
              <div
                className={cn(
                  "flex flex-1 flex-col",
                  isExpanded ? "mx-auto w-full max-w-[680px] px-5 py-6" : "px-4 py-4",
                )}
              >
                {/* ── HISTORY VIEW ── */}
                {view === "history" ? (
                  conversations.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                      <span
                        className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gray-200/80 bg-gray-50 text-gray-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-500"
                        aria-hidden="true"
                      >
                        <HistoryIcon size={22} />
                      </span>
                      <h3 className="mt-4 text-[15px] font-semibold text-gray-900 dark:text-white">
                        Aún no tienes conversaciones recientes
                      </h3>
                      <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
                        Tus consultas con el asistente de Necto aparecerán aquí.
                      </p>
                      <button
                        type="button"
                        onClick={handleNewConversation}
                        className="mt-5 inline-flex items-center justify-center rounded-xl border border-gray-200/90 bg-white px-4 py-2 text-[12px] font-semibold text-gray-800 shadow-2xs transition-colors hover:border-[#190088]/35 hover:bg-gray-50 hover:text-[#190088] dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-100 dark:hover:border-[#b7adff]/40 dark:hover:bg-white/[0.08]"
                      >
                        Iniciar conversación
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-5">
                      {historyGroups.map((group) => (
                        <section key={group.label} aria-label={group.label}>
                          <h3 className="mb-1.5 px-3 text-[12px] font-medium text-gray-500 dark:text-gray-400">
                            {group.label}
                          </h3>
                          <ul className="flex flex-col gap-0.5">
                            {group.items.map((conversation) => {
                              const isActive = conversation.id === activeConversationId;
                              return (
                                <li
                                  key={conversation.id}
                                  className={cn(
                                    "ws-assistant-history-row group flex items-center gap-1 rounded-xl px-2 py-1 transition-colors hover:bg-gray-50 dark:hover:bg-white/[0.04]",
                                    isActive && "bg-gray-50/90 dark:bg-white/[0.05]",
                                  )}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSelectConversation(conversation)}
                                    className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left"
                                  >
                                    <span
                                      className={cn(
                                        "truncate text-[13px]",
                                        isActive
                                          ? "font-semibold text-[#190088] dark:text-[#b7adff]"
                                          : "font-medium text-gray-800 dark:text-gray-100",
                                      )}
                                      title={conversation.title}
                                    >
                                      {conversation.title}
                                    </span>
                                    <span className="shrink-0 text-[12px] tabular-nums text-gray-400 dark:text-gray-500">
                                      {formatRelativeConversationTime(
                                        conversation.updatedAt,
                                        historyReferenceDate,
                                      )}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteConversation(conversation.id)}
                                    aria-label="Eliminar conversación"
                                    title="Eliminar conversación"
                                    className="ws-assistant-history-delete inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-gray-400 opacity-0 transition-all hover:bg-gray-200/70 hover:text-gray-700 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 dark:text-gray-500 dark:hover:bg-white/10 dark:hover:text-gray-200"
                                  >
                                    <TrashMiniIcon />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      ))}
                    </div>
                  )
                ) : !hasUserMessages ? (
                  /* ── CLEAN CENTERED EMPTY STATE ── */
                  <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                    <span
                      className="ws-assistant-brand-mark flex h-12 w-12 items-center justify-center rounded-2xl border border-gray-200/80 bg-gray-50 shadow-2xs dark:border-white/10 dark:bg-white/[0.05]"
                      aria-hidden="true"
                    >
                      <NectoLogo variant="mark" width={26} height={26} />
                    </span>

                    <h3 className="mt-4 text-[21px] font-semibold tracking-tight text-gray-900 dark:text-white">
                      ¿Por dónde empezamos?
                    </h3>

                    <div
                      className={cn(
                        "mt-5 flex flex-wrap justify-center gap-2",
                        isExpanded ? "max-w-[480px]" : "max-w-[360px]",
                      )}
                      role="group"
                      aria-label="Temas rápidos"
                    >
                      {SUPPORT_QUICK_TOPICS.map((topic) => (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => handleQuickTopicClick(topic.question)}
                          disabled={isReplying}
                          className="ws-assistant-topic rounded-full border border-gray-200/90 bg-white px-3.5 py-1.5 text-[12px] font-medium text-gray-700 shadow-2xs transition-colors hover:border-[#190088]/35 hover:bg-gray-50 hover:text-[#190088] dark:border-white/10 dark:bg-white/[0.03] dark:text-gray-200 dark:hover:border-[#b7adff]/40 dark:hover:bg-white/[0.08] dark:hover:text-white"
                        >
                          {topic.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* ── ACTIVE CONVERSATION THREAD ── */
                  <div className="flex flex-col gap-3">
                    <div className="flex justify-center pb-1">
                      <time className="text-[11px] font-medium tabular-nums text-gray-400 dark:text-gray-500">
                        {formattedTimestamp}
                      </time>
                    </div>

                    {messages.map((message) => (
                      <div
                        key={message.id}
                        className={cn(
                          "ws-assistant-msg whitespace-pre-wrap break-words px-3.5 py-2.5 text-[13px] leading-relaxed",
                          message.role === "user"
                            ? "ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gray-100 text-gray-900 dark:bg-white/10 dark:text-white"
                            : "mr-auto max-w-[90%] rounded-2xl rounded-bl-md border border-gray-200/60 bg-gray-50/90 text-gray-800 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-100",
                        )}
                      >
                        {message.text}
                      </div>
                    ))}

                    {isReplying && (
                      <div
                        role="status"
                        aria-label="El asistente está escribiendo"
                        className="ws-assistant-msg mr-auto inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-gray-200/60 bg-gray-50/90 px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]"
                      >
                        <span className="ws-assistant-dot" />
                        <span className="ws-assistant-dot" />
                        <span className="ws-assistant-dot" />
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </div>

            {/* Sticky bottom composer or Voice Mode card (shown in chat view only) */}
            {view === "chat" && (
              <div
                className={cn(
                  "shrink-0 bg-white dark:bg-gray-900",
                  isExpanded
                    ? "px-5 pb-5 pt-2"
                    : "border-t border-gray-200/80 p-3.5 dark:border-white/10",
                )}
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

                <div className={cn(isExpanded && "mx-auto w-full max-w-[680px]")}>
                  {voiceMode === "consent" ? (
                    <div
                      role="region"
                      aria-label="Comparte tu micrófono"
                      className="ws-assistant-msg rounded-2xl border border-gray-200/90 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#190088]/10 text-[#190088] dark:bg-[#ff3f1a]/15 dark:text-[#ff785c]"
                          aria-hidden="true"
                        >
                          <MicIcon size={18} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[14px] font-semibold tracking-tight text-gray-900 dark:text-white">
                            Comparte tu micrófono
                          </h3>
                          <p className="mt-1 text-[13px] leading-relaxed text-gray-600 dark:text-gray-300">
                            Para ofrecerte una mejor ayuda por voz, el Asistente Necto necesita acceder a tu micrófono.
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={handleExitVoiceMode}
                          disabled={isRequestingMic}
                          className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-200/90 bg-white px-3 text-[13px] font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-gray-200 dark:hover:bg-white/10 dark:hover:text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleContinueVoiceConsent();
                          }}
                          disabled={isRequestingMic}
                          className="inline-flex h-9 items-center justify-center rounded-xl bg-[#101828] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#1d2939] disabled:opacity-60 dark:bg-white dark:text-[#101828] dark:hover:bg-gray-100"
                        >
                          {isRequestingMic ? "Solicitando…" : "Continuar"}
                        </button>
                      </div>
                    </div>
                  ) : voiceMode === "listening" ? (
                    <div
                      role="status"
                      aria-live="polite"
                      aria-label="Escuchando consulta por voz"
                      className="ws-assistant-msg rounded-2xl border border-[#ff3f1a]/30 bg-gray-50/80 p-4 shadow-xs dark:border-[#ff3f1a]/35 dark:bg-white/[0.04]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="ws-voice-wave" aria-hidden="true">
                            <span className="ws-voice-wave-bar" />
                            <span className="ws-voice-wave-bar" />
                            <span className="ws-voice-wave-bar" />
                            <span className="ws-voice-wave-bar" />
                            <span className="ws-voice-wave-bar" />
                          </span>
                          <span className="text-[13px] font-semibold text-gray-900 dark:text-white">
                            Escuchando…
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleStopVoiceListening}
                          className="inline-flex h-8 items-center justify-center rounded-xl border border-gray-200/90 bg-white px-3 text-[12px] font-semibold text-gray-700 transition-colors hover:border-[#ff3f1a]/40 hover:text-[#ff3f1a] dark:border-white/15 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:border-[#ff785c]/50 dark:hover:text-[#ff785c]"
                        >
                          Detener
                        </button>
                      </div>

                      <p
                        className={cn(
                          "mt-2.5 min-h-[20px] text-[13px] leading-relaxed",
                          voiceLiveTranscript
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-500 dark:text-gray-400",
                        )}
                      >
                        {voiceLiveTranscript ||
                          "Habla ahora para hacer tu pregunta al Asistente Necto…"}
                      </p>
                    </div>
                  ) : voiceMode === "error" ? (
                    <div
                      role="alert"
                      className="ws-assistant-msg rounded-2xl border border-red-200/80 bg-red-50/70 p-4 dark:border-red-500/25 dark:bg-red-500/10"
                    >
                      <p className="text-[13px] leading-relaxed text-red-800 dark:text-red-200">
                        {voiceCardError ??
                          voiceError ??
                          "No escuchamos voz. Inténtalo de nuevo o vuelve al teclado."}
                      </p>
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleExitVoiceMode}
                          className="inline-flex h-8 items-center justify-center rounded-xl border border-gray-200/90 bg-white px-3 text-[12px] font-medium text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:border-white/15 dark:bg-transparent dark:text-gray-200 dark:hover:bg-white/10"
                        >
                          Volver al teclado
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleContinueVoiceConsent();
                          }}
                          disabled={isRequestingMic}
                          className="inline-flex h-8 items-center justify-center rounded-xl bg-[#101828] px-3 text-[12px] font-semibold text-white transition-colors hover:bg-[#1d2939] disabled:opacity-60 dark:bg-white dark:text-[#101828] dark:hover:bg-gray-100"
                        >
                          Reintentar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit}>
                      {voiceError && (
                        <div
                          role="alert"
                          className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-[12px] text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200"
                        >
                          <span className="min-w-0 leading-snug">{voiceError}</span>
                          <button
                            type="button"
                            onClick={clearVoiceError}
                            aria-label="Cerrar aviso de voz"
                            title="Cerrar aviso"
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-amber-700 transition-colors hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-400/20"
                          >
                            <CloseMiniIcon />
                          </button>
                        </div>
                      )}

                      <div className="rounded-2xl border border-gray-200/90 bg-gray-50/60 px-3 pt-2.5 pb-2 shadow-2xs transition-colors focus-within:border-[#190088] focus-within:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:focus-within:border-[#b7adff] dark:focus-within:bg-gray-900">
                        {attachedFile && (
                          <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200/90 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 shadow-2xs dark:border-white/10 dark:bg-white/[0.06] dark:text-gray-200">
                              <PaperclipIcon size={12} />
                              <span className="truncate">{attachedFile.name}</span>
                              <button
                                type="button"
                                onClick={() => setAttachedFile(null)}
                                aria-label="Quitar archivo adjunto"
                                title="Quitar archivo adjunto"
                                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"
                              >
                                <CloseMiniIcon />
                              </button>
                            </span>
                          </div>
                        )}

                        <textarea
                          ref={textareaRef}
                          rows={1}
                          value={inputText}
                          onChange={(event) => setInputText(event.target.value)}
                          onKeyDown={handleComposerKeyDown}
                          placeholder="Escribe tu pregunta sobre Necto…"
                          aria-label="Escribe tu pregunta sobre Necto"
                          className="block max-h-[120px] w-full resize-none bg-transparent text-[13px] leading-relaxed text-gray-900 placeholder:text-gray-400 focus:outline-hidden dark:text-gray-100 dark:placeholder:text-gray-500"
                        />

                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-gray-200/70 pt-2 dark:border-white/[0.07]">
                          <span
                            className="ws-assistant-brand-mark inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-gray-200/80 bg-white dark:border-white/10 dark:bg-white/[0.05]"
                            aria-hidden="true"
                          >
                            <NectoLogo variant="mark" width={13} height={13} />
                          </span>

                          <div className="relative flex items-center gap-1">
                            {isAttachMenuOpen && (
                              <div
                                ref={attachMenuRef}
                                role="menu"
                                aria-label="Opciones y accesos rápidos"
                                className="ws-assistant-msg absolute right-0 bottom-[calc(100%+10px)] z-30 w-[228px] rounded-2xl border border-gray-200/90 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(16,24,40,0.18)] dark:border-white/10 dark:bg-gray-900 dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.6)]"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setIsAttachMenuOpen(false);
                                    fileInputRef.current?.click();
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-gray-700 transition-colors hover:bg-gray-100/90 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                  <PaperclipIcon size={14} />
                                  <span>Adjuntar archivo o imagen</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setIsAttachMenuOpen(false);
                                    handleNavigateHelpCenter();
                                  }}
                                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-gray-700 transition-colors hover:bg-gray-100/90 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                  <HelpCircleIcon />
                                  <span>Ir al Centro de ayuda</span>
                                </button>
                                <a
                                  role="menuitem"
                                  href={SUPPORT_WHATSAPP_URL}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => setIsAttachMenuOpen(false)}
                                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-gray-700 transition-colors hover:bg-gray-100/90 hover:text-gray-900 dark:text-gray-200 dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                  <ExternalLinkIcon />
                                  <span>Contactar por WhatsApp</span>
                                </a>
                              </div>
                            )}

                            <button
                              ref={attachButtonRef}
                              type="button"
                              onClick={toggleAttachMenu}
                              aria-label="Adjuntar archivo o abrir accesos rápidos"
                              title="Adjuntar o accesos rápidos"
                              aria-expanded={isAttachMenuOpen}
                              aria-haspopup="menu"
                              className={cn(
                                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                                isAttachMenuOpen
                                  ? "bg-gray-200/80 text-gray-900 dark:bg-white/15 dark:text-white"
                                  : "text-gray-500 hover:bg-gray-200/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white",
                              )}
                            >
                              <PlusIcon />
                            </button>

                            <button
                              type="button"
                              onClick={handleToggleDictation}
                              aria-label={isListening ? "Detener dictado" : "Dictar por voz"}
                              title={isListening ? "Detener dictado" : "Dictar por voz"}
                              aria-pressed={isListening}
                              className={cn(
                                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                                isListening
                                  ? "ws-voice-listening bg-[#ff3f1a]/12 text-[#ff3f1a] dark:bg-[#ff3f1a]/20 dark:text-[#ff785c]"
                                  : "text-gray-500 hover:bg-gray-200/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white",
                              )}
                            >
                              <MicIcon />
                            </button>

                            {hasComposerContent ? (
                              <button
                                type="submit"
                                disabled={!canSend}
                                aria-label="Enviar pregunta"
                                title="Enviar pregunta"
                                className={cn(
                                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all",
                                  canSend
                                    ? "bg-[#ff3f1a] text-white shadow-xs hover:bg-[#e5351a] active:scale-95"
                                    : "bg-gray-200/80 text-gray-400 dark:bg-white/10 dark:text-gray-500",
                                )}
                              >
                                <SendArrowIcon />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openComposerAction("voice")}
                                aria-label="Modo voz"
                                title="Conversación por voz"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gray-200/80 text-gray-700 transition-all hover:bg-gray-300/80 hover:text-gray-900 active:scale-95 dark:bg-white/10 dark:text-gray-200 dark:hover:bg-white/15 dark:hover:text-white"
                              >
                                <VoiceWaveIcon />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </>
    );
  },
);

export default WorkspaceAssistantPanel;
