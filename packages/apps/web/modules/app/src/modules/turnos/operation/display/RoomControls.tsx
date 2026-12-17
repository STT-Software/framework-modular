import { observer } from "mobx-react-lite";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  EllipsisHorizontalIcon,
  EyeIcon,
  EyeSlashIcon,
  MoonIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  SunIcon,
} from "@heroicons/react/24/outline";
import { Button } from "@/elements/ui/button";
import { uiStore } from "@/stores";
import type { RoomScreen } from "../types";
import type { useCallSound } from "./useCallSound";

function Tool({ label, icon, action, on = false }: { label: string; icon: ReactNode; action: () => void; on?: boolean }) {
  return (
    <span className="tool" title={label}>
      <Button variant="ghost" size="icon" className={on ? "ctl on" : "ctl"} onClick={action}>
        <span className="sr-only">{label}</span>
        {icon}
      </Button>
    </span>
  );
}
interface Props {
  screen: RoomScreen;
  sound: ReturnType<typeof useCallSound>;
  hideNames: boolean;
  toggleNames: () => void;
}
export const RoomControls = observer(({ screen, sound, hideNames, toggleNames }: Props) => {
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const { active, toggle: toggleSound } = sound;
  const toggle = useCallback(() => toggleSound(setNotice), [toggleSound]);
  const menuRef = useRef<HTMLDivElement>(null);
  const expand = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setNotice("Usa la opción de pantalla completa de tu navegador.");
    }
  }, []);
  const closeMenu = useCallback(() => {
    setMenu(false);
    menuRef.current?.querySelector("button")?.focus();
  }, []);
  useEffect(() => {
    const view = () => setFullscreen(!!document.fullscreenElement);
    const outside = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key === "Escape" && menu) return closeMenu();
      if (menu) return;
      if (e.key.toLowerCase() === "f") void expand();
      if (e.key.toLowerCase() === "s") void toggle();
    };
    document.addEventListener("fullscreenchange", view);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("fullscreenchange", view);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [menu, toggle, expand, closeMenu]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const dark = uiStore.isDarkMode;
  return (
    <>
      <Tool
        label={active ? "Silenciar avisos (S)" : "Activar sonido (S)"}
        icon={active ? <SpeakerWaveIcon /> : <SpeakerXMarkIcon />}
        action={toggle}
        on={active}
      />
      <Tool
        label={fullscreen ? "Salir de pantalla completa (F)" : "Pantalla completa (F)"}
        icon={fullscreen ? <ArrowsPointingInIcon /> : <ArrowsPointingOutIcon />}
        action={expand}
      />
      <div
        className="menuBox"
        ref={menuRef}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setMenu(false);
        }}
      >
        <Tool
          label={menu ? "Cerrar opciones" : "Opciones de pantalla"}
          icon={<EllipsisHorizontalIcon />}
          action={() => setMenu((v) => !v)}
          on={menu}
        />
        {menu && (
          <div className="options" role="group" aria-label="Opciones de pantalla">
            <button
              type="button"
              onClick={() => {
                uiStore.toggleTheme();
                closeMenu();
              }}
            >
              {dark ? <SunIcon /> : <MoonIcon />}
              {dark ? "Modo claro" : "Modo oscuro"}
            </button>
            {screen.settings.customerName !== "hidden" && (
              <button
                type="button"
                onClick={() => {
                  toggleNames();
                  closeMenu();
                }}
              >
                {hideNames ? <EyeIcon /> : <EyeSlashIcon />}
                {hideNames ? "Mostrar nombres" : "Ocultar nombres"}
              </button>
            )}
          </div>
        )}
      </div>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
    </>
  );
});
