import { useState } from "react";
import { toastStore } from "@/modules/business-dashboard/public";
import { operationApi, type TicketQuery } from "../api/operationApi";
import { operationErrorMessage } from "../messages";
import { operationStore } from "../stores/operation.store";

export function useReport() {
  const [exporting, setExporting] = useState(false);
  async function download(filters: TicketQuery) {
    setExporting(true);
    try {
      const { blob, truncated } = await operationStore.run((token, _role, id) => operationApi.report(token, id, filters));
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = filters.from && filters.to ? `turnos-${filters.from}_${filters.to}.csv` : "turnos-hoy.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toastStore.announce(truncated ? "Reporte parcial. Descarga períodos más cortos desde Estadísticas." : "Reporte de turnos descargado.");
    } catch (error) {
      toastStore.announce(operationErrorMessage(error));
    } finally {
      setExporting(false);
    }
  }
  return { download, exporting };
}
