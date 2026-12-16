import { lazy, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/dm-sans/latin-300.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@/index.css";
import App from "@/app/App";
import { AppMetaProvider } from "@/shell/meta";
import { ShellProvider } from "@/shell/ShellContext";

/**
 * App entry point - Clean starter application
 * 
 * Run with: npm run dev
 */
// Resource optimization: pause CSS animations when tab is hidden to save GPU/CPU cycles
if (typeof document !== "undefined") {
  const syncVisibility = () => {
    document.documentElement.classList.toggle("is-page-hidden", document.hidden);
  };
  document.addEventListener("visibilitychange", syncVisibility);
  syncVisibility();
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppMetaProvider>
      <ShellProvider>
        <App />
      </ShellProvider>
    </AppMetaProvider>
  </StrictMode>
);

// Re-exports for library usage
export { AppShell } from "@/app/App";
export const AppSidebar = lazy(() => import("./AppSidebar").then(({ AppSidebar }) => ({ default: AppSidebar })));
