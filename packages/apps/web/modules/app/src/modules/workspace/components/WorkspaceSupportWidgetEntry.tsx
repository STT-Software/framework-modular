import { lazy } from "react";

const FloatingSupportWidget = lazy(() => import("./WorkspaceSupportWidget"));

/** The route's Suspense boundary mounts the shell and its support listener together. */
export function WorkspaceSupportWidget() {
  return <FloatingSupportWidget />;
}
