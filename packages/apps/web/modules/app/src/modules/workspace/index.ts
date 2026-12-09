import { lazy } from "react";
import type { AppModule } from "@/app/module";

/**
 * Public entry point of the workspace module: the only file imported from outside.
 * Routes: /workspace (workspace home / overview), /workspace/businesses (business directory),
 * /workspace/businesses/new and /workspace/businesses/:id/edit (create and edit a business via
 * the businesses module wizard), and /workspace/profile (user profile). The app guards all routes
 * behind SuperAdmin authentication and completed onboarding (`requiresSuperAdmin` and
 * `requiresOnboardingCompleted`).
 */
/**
 * Preloads the Workspace Home page chunk without mounting it. Onboarding loading screens call this
 * while animating so entering `/workspace` is instant. Uses the same dynamic import as the route.
 */
export const preloadWorkspacePage = () => import("./pages/WorkspaceHomePage");

export const workspaceModule: AppModule = {
  id: "workspace",
  requiresSuperAdmin: true,
  requiresOnboardingCompleted: true,
  routes: [
    { path: "/workspace", component: lazy(preloadWorkspacePage) },
    { path: "/workspace/businesses", component: lazy(() => import("./pages/WorkspacePage")) },
    { path: "/workspace/businesses/new", component: lazy(() => import("./pages/BusinessSetupPage")) },
    { path: "/workspace/businesses/:id/edit", component: lazy(() => import("./pages/BusinessSetupPage")) },
    { path: "/workspace/profile", component: lazy(() => import("./pages/ProfilePage")) },
  ],
};
export * from "./public";
