import type { OrderOperatorStage } from "../../types";

/** Mirrors the server's stage permissions; the API revalidates every mutation. */
export function getOrderPermissions(isAdmin: boolean, stages: readonly OrderOperatorStage[], canCollectCash = false) {
  const confirmation = isAdmin || stages.includes("confirmation");
  const dispatch = isAdmin || stages.includes("dispatch");
  return {
    canCreateOrder: confirmation,
    canSchedule: confirmation,
    canCancel: confirmation,
    canReportIncident: dispatch,
    canDispatch: dispatch,
    canEditLogistics: dispatch,
    canSaveAddress: confirmation || dispatch,
    canOpenChat: confirmation,
    canCollectCash: isAdmin || canCollectCash,
  };
}
