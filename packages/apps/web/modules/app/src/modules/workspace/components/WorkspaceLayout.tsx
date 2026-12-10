import "../styles/workspace.css";
import { observer } from "mobx-react-lite";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { BusinessDetailDialog, businessesStore, type Business, type BusinessDetailTab } from "@/modules/businesses";
import { BaseAppShell } from "@/shell";
import { cn } from "@/utils";
import { editBusinessPath } from "../paths";
import { WorkspaceAssistantDock } from "./WorkspaceAssistantDock";
import { WorkspaceAssistantPanel } from "./WorkspaceAssistantPanel";
import { WorkspaceDetailProvider } from "./WorkspaceDetailContext";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import {
  SUPPORT_WIDGET_EVENT,
  type AssistantPanelAction,
  type AssistantPanelView,
  type OpenSupportWidgetEventDetail,
} from "../support/supportEvents";
import { WorkspaceTopbar } from "./WorkspaceTopbar";

interface WorkspaceLayoutProps {
  /** Name of the current section, shown in the breadcrumb ("Negocios", "Mi perfil"). */
  section: string;
  /** Extra classes for the root: `ws-enter` plays the entrance animations, for example. */
  className?: string;
  /** Text for screen readers, announced when it changes. */
  announcement?: string;
  children: ReactNode;
}

/** The frame of every workspace screen: built on BaseAppShell (floating sidebar, floating header and floating panel). */
export const WorkspaceLayout = observer(({ section, className, announcement = "", children }: WorkspaceLayoutProps) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [detail, setDetail] = useState<{ business: Business; initialTab: BusinessDetailTab } | null>(null);
  const inspectedBusiness = detail?.business ?? null;
  const [liveAnnouncement, setLiveAnnouncement] = useState(announcement);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isHomeAssistantInView, setIsHomeAssistantInView] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [requestedView, setRequestedView] = useState<AssistantPanelView | null>(null);
  const [requestedAction, setRequestedAction] = useState<AssistantPanelAction | null>(null);
  const businessCount = businessesStore.count;

  useEffect(() => {
    setDetail(null);
    setIsHomeAssistantInView(false);
  }, [pathname]);

  useEffect(() => {
    if (businessCount === null) {
      void businessesStore.ensureCount();
    }
  }, [businessCount]);

  useEffect(() => {
    setLiveAnnouncement(announcement);
  }, [announcement]);

  useEffect(() => {
    const handleOpenAssistant = (event: Event) => {
      const customEvent = event as CustomEvent<OpenSupportWidgetEventDetail>;
      const question = customEvent.detail?.question?.trim() ?? "";
      setIsAssistantOpen(true);
      if (question) {
        setPendingQuestion(question);
        setRequestedView("chat");
        setRequestedAction(null);
      } else {
        if (customEvent.detail?.view === "history") {
          setRequestedView("history");
        } else if (customEvent.detail?.view === "chat") {
          setRequestedView("chat");
        }
        if (customEvent.detail?.action === "voice" || customEvent.detail?.action === "attach") {
          setRequestedAction(customEvent.detail.action);
          setRequestedView("chat");
        }
      }
    };

    window.addEventListener(SUPPORT_WIDGET_EVENT, handleOpenAssistant);
    return () => window.removeEventListener(SUPPORT_WIDGET_EVENT, handleOpenAssistant);
  }, []);

  const openAssistant = useCallback(() => {
    setIsAssistantOpen(true);
  }, []);

  const toggleAssistant = useCallback(() => {
    setIsAssistantOpen((prev) => !prev);
  }, []);

  const closeAssistant = useCallback(() => {
    setIsAssistantOpen(false);
  }, []);

  const clearPendingQuestion = useCallback(() => {
    setPendingQuestion(null);
  }, []);

  const clearRequestedView = useCallback(() => {
    setRequestedView(null);
  }, []);

  const clearRequestedAction = useCallback(() => {
    setRequestedAction(null);
  }, []);

  const openBusinessDetail = useCallback((business: Business, initialTab: BusinessDetailTab = "summary") => {
    setDetail({ business, initialTab });
  }, []);

  const closeBusinessDetail = useCallback(() => {
    setDetail(null);
  }, []);

  const detailContextValue = useMemo(
    () => ({
      inspectedBusiness,
      openBusinessDetail,
      closeBusinessDetail,
      isAssistantOpen,
      setHomeAssistantInView: setIsHomeAssistantInView,
    }),
    [inspectedBusiness, openBusinessDetail, closeBusinessDetail, isAssistantOpen],
  );

  return (
    <WorkspaceDetailProvider value={detailContextValue}>
      <BaseAppShell
        className={cn("ws", className)}
        sidebar={<WorkspaceSidebar businessCount={businessCount} />}
        header={
          <WorkspaceTopbar
            section={section}
            isAssistantOpen={isAssistantOpen}
            onToggleAssistant={toggleAssistant}
          />
        }
        rightPanel={
          <WorkspaceAssistantPanel
            isOpen={isAssistantOpen}
            onClose={closeAssistant}
            pendingQuestion={pendingQuestion}
            onPendingQuestionConsumed={clearPendingQuestion}
            requestedView={requestedView}
            onRequestedViewConsumed={clearRequestedView}
            requestedAction={requestedAction}
            onRequestedActionConsumed={clearRequestedAction}
          />
        }
      >
        <div className="ws-shell-inner flex-1 flex flex-col">
          {children}
        </div>

        <WorkspaceAssistantDock
          visible={!isAssistantOpen && !isHomeAssistantInView}
          onOpenPanel={openAssistant}
        />

        <p className="ws-sr-only" role="status" aria-live="polite">
          {liveAnnouncement}
        </p>

        <BusinessDetailDialog
          key={inspectedBusiness?.id ?? "closed"}
          business={inspectedBusiness}
          initialTab={detail?.initialTab}
          onClose={closeBusinessDetail}
          onEdit={(business) => {
            closeBusinessDetail();
            navigate(editBusinessPath(business.id));
          }}
          onChanged={(updated) => {
            businessesStore.replace(updated);
            setDetail((current) => current?.business.id === updated.id ? { ...current, business: updated } : current);
          }}
          onAnnounce={setLiveAnnouncement}
          onDeleted={(deleted) => {
            closeBusinessDetail();
            businessesStore.remove(deleted.id);
            businessesStore.setNotice(`Se eliminó "${deleted.name}" y se revocaron sus accesos.`);
            setLiveAnnouncement(`Se eliminó ${deleted.name}.`);
          }}
        />
      </BaseAppShell>
    </WorkspaceDetailProvider>
  );
});

export default WorkspaceLayout;
