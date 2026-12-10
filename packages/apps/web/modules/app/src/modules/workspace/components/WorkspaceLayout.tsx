import "../styles/workspace.css";
import { observer } from "mobx-react-lite";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { BusinessDetailDialog, businessesApi, businessesStore, businessErrorMessage, type Business, type BusinessDetailTab } from "@/modules/businesses";
import { BaseAppShell } from "@/shell";
import { cn } from "@/utils";
import { BUSINESSES_PATH, editBusinessPath } from "../paths";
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
  onBusinessDeleted?: (business: Business) => void;
  onSignOut?: () => void;
  /** Extra classes for the root: `ws-enter` plays the entrance animations, for example. */
  className?: string;
  /** Text for screen readers, announced when it changes. */
  announcement?: string;
  children: ReactNode;
}

/** The frame of every workspace screen: built on BaseAppShell (floating sidebar, floating header and floating panel). */
export const WorkspaceLayout = observer(({ section, className, announcement = "", children, onSignOut, onBusinessDeleted }: WorkspaceLayoutProps) => {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  const inDirectory = pathname === BUSINESSES_PATH;
  const historyDetail: { id: string; initialTab: BusinessDetailTab } | undefined = inDirectory ? state?.workspaceDetail : undefined;
  const [detail, setDetail] = useState<{ business: Business; initialTab: BusinessDetailTab } | null>(null);
  const historyDetailId = historyDetail?.id;
  const inspectedBusiness = inDirectory
    ? businessesStore.items.find((item) => item.id === historyDetailId)
      ?? businessesStore.switcherItems.find((item) => item.id === historyDetailId)
      ?? (detail && detail.business.id === historyDetailId ? detail.business : null)
    : detail?.business ?? null;
  const initialTab = historyDetail?.initialTab ?? detail?.initialTab;

  useEffect(() => {
    if (!historyDetailId || inspectedBusiness) return;
    let active = true;
    businessesApi.get(historyDetailId).then((business) => {
      if (active) setDetail({ business, initialTab: initialTab ?? "summary" });
    }).catch((error: unknown) => {
      if (!active) return;
      businessesStore.setNotice(businessErrorMessage(error));
      navigate({ pathname, search, hash }, { replace: true, state: null });
    });
    return () => { active = false; };
  }, [historyDetailId, inspectedBusiness, initialTab, navigate, pathname, search, hash]);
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
    if (inDirectory) {
      navigate({ pathname, search, hash }, {
        state: { ...state, workspaceDetail: { id: business.id, initialTab } },
        replace: Boolean(historyDetailId),
      });
    }
  }, [inDirectory, pathname, search, hash, state, historyDetailId, navigate]);

  const closeBusinessDetail = useCallback(() => {
    setDetail(null);
    if (historyDetailId) navigate(-1);
  }, [historyDetailId, navigate]);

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
        sidebar={<WorkspaceSidebar businessCount={businessCount} onSignOut={onSignOut} />}
        header={
          <WorkspaceTopbar
            section={section}
            onSignOut={onSignOut}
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
          initialTab={initialTab}
          onTabChange={historyDetailId && inspectedBusiness
            ? (tab) => openBusinessDetail(inspectedBusiness, tab)
            : undefined}
          onClose={closeBusinessDetail}
          onEdit={(business) => {
            setDetail(null);
            navigate(editBusinessPath(business.id), { replace: Boolean(historyDetailId) });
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
            onBusinessDeleted?.(deleted);
          }}
        />
      </BaseAppShell>
    </WorkspaceDetailProvider>
  );
});

export default WorkspaceLayout;
