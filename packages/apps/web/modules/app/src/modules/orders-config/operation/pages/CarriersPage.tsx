import { useEffect, useState } from "react";
import { Link } from "react-router";
import { observer } from "mobx-react-lite";
import {
    AdjustmentsHorizontalIcon,
    ArrowDownTrayIcon,
    ArrowPathIcon,
    ArrowsUpDownIcon,
    CheckCircleIcon,
    CheckIcon,
    FunnelIcon,
    MagnifyingGlassIcon,
    TruckIcon,
    XMarkIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";

import { PageMeta } from "@/shell/meta";
import type { PickupStore } from "../stores/PickupStore";
import {
    PICKUP_NOTE_LIMIT,
    PICKUP_TRANSITIONS,
    PICKUP_STATUS_LABELS,
    PICKUP_STATUSES,
    filterPickups,
    type RecurringPickupInput,
    type PickupInput,
    type PickupStatus,
    type Pickup,
    type PickupType,
} from "../domain/pickupDomain";
import { carrierByName } from "../domain/carrierDirectory";
import { Modal } from "../components/Dialog";
import { Button } from "@/elements/ui/button";
import { PlusIcon } from "@/icons";
import { field } from "../pickupFields";
import { appointmentsCsv, recurringCsv, pickupFilename } from "../pickupCsv";
import { downloadCsv } from "../csv";
import { RecurringPickupCard } from "../components/RecurringPickupCard";
import { PickupSettings } from "../components/PickupSettings";
import type { OrdersStore } from "../stores/OrdersStore";

const TYPES: { key: PickupType; label: string }[] = [
  { key: "occasional", label: "Eventual" },
  { key: "recurring", label: "Fija" },
];

const EMPTY_FILTERS = "No hay recolecciones que coincidan con los filtros.";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return "—";
  const [, year, month, day] = m;
  return `${Number(day)} ${MONTHS[Number(month) - 1] ?? ""} ${year}`;
}

const STATUS_STYLE: Record<PickupStatus, string> = {
  scheduled: "bg-[#EFE6D3] text-[#212121] dark:bg-[#EFE6D3]/15 dark:text-[#EFE6D3]",
  assigned: "bg-[#97D6DF]/25 text-[#190088] dark:bg-[#97D6DF]/15 dark:text-[#97D6DF]",
  completed: "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400",
  incident: "bg-[#FF3F1A]/10 text-[#FF3F1A] dark:bg-[#FF3F1A]/15 dark:text-[#FF3F1A]",
};

const STATUS_DOT: Record<PickupStatus, string> = {
  scheduled: "bg-[#212121]/40",
  assigned: "bg-[#190088]",
  incident: "bg-[#FF3F1A]",
  completed: "bg-success-500",
};

const EMPTY_FORM = (defaultCarrier = ""): PickupInput => ({
  kind: "occasional",
  carrier: defaultCarrier,
  warehouse: "",
  date: "",
  timeSlot: "",
  packages: "",
  dispatcher: "",
});

const EMPTY_SETTINGS = (carrier = ""): RecurringPickupInput => ({
  carrier,
  days: [],
  warehouse: "",
  address: "",
  dispatcherFirstName: "",
  dispatcherLastName: "",
  slot: "morning",
  packages: "",
  notes: "",
});

const PILL =
  "inline-flex h-10 shrink-0 select-none items-center gap-1.5 rounded-xl border border-[#ECECEC] bg-white px-3 text-theme-xs font-medium text-[#212121] shadow-theme-xs transition-colors hover:bg-[#ECECEC]/40 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/85 dark:hover:bg-white/[0.07] cursor-pointer";

const ICON_BUTTON =
  "flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#ECECEC] bg-white text-[#212121] shadow-theme-xs transition-colors hover:bg-[#ECECEC]/40 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/85 dark:hover:bg-white/[0.07] cursor-pointer";

const CHIP =
  "inline-flex h-10 select-none items-center gap-1.5 rounded-xl border border-[#FF3F1A]/45 bg-white px-3 text-theme-xs font-bold text-[#FF3F1A] dark:bg-[#FF3F1A]/10";

const MENU_ITEM = "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-theme-xs transition-colors cursor-pointer";

const EmptyIllustration = () => (
  <svg
    viewBox="0 0 160 120"
    className="h-28 w-40 text-[#ECECEC] dark:text-white/15"
    fill="none"
    aria-hidden="true"
  >
    <rect x="52" y="18" width="56" height="52" rx="6" stroke="currentColor" strokeWidth="2.5" />
    <path d="M64 34h32M64 44h22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M30 34h14M24 44h20" stroke="#97D6DF" strokeWidth="2.5" strokeLinecap="round" />
    <rect x="38" y="80" width="84" height="18" rx="9" stroke="currentColor" strokeWidth="2.5" />
    <circle cx="118" cy="26" r="3" fill="#FF3F1A" />
  </svg>
);

function PickupRow({ pickup: r, onChange, disabled }: {
  pickup: Pickup;
  onChange: (pickup: Pickup) => void;
  disabled: boolean;
}) {
  const carrier = carrierByName(r.carrier);
  return (
    <tr className="grid grid-cols-2 gap-3 rounded-2xl border border-[#ECECEC] bg-white p-4 text-gray-700 [overflow-wrap:anywhere] lg:table-row lg:rounded-none lg:border-0 lg:hover:bg-gray-50 dark:border-white/10 dark:bg-gray-900 dark:text-gray-300 dark:lg:hover:bg-gray-800">
      <td className="col-span-2 lg:px-3 lg:py-4">
        <div className="flex items-center gap-2 font-bold text-[#212121] dark:text-white">
          {carrier?.logo && <img src={carrier.logo} alt="" className="h-4 max-w-[54px] object-contain" />}
          {r.carrier}
        </div>
        <span className="mt-1 block font-mono font-semibold text-[#190088] dark:text-[#97D6DF]">{r.code}</span>
      </td>
      <td className="lg:px-3 lg:py-4">
        <span className="block text-gray-500 lg:hidden dark:text-gray-400">Bodega y despacho</span>
        <strong>{r.warehouse}</strong>
        <div>{r.dispatcher}</div>
      </td>
      <td className="lg:px-3 lg:py-4">
        <span className="block text-gray-500 lg:hidden dark:text-gray-400">Fecha y horario</span>
        <strong>{formatDate(r.date)}</strong>
        <div>{r.timeSlot}</div>
      </td>
      <td className="tabular-nums lg:px-3 lg:py-4">
        <span className="block text-gray-500 lg:hidden dark:text-gray-400">Paquetes</span>
        {r.packages}
      </td>
      <td className="lg:max-w-52 lg:px-3 lg:py-4">
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>
          <span className={`size-1.5 rounded-full ${STATUS_DOT[r.status]}`} />
          {PICKUP_STATUS_LABELS[r.status]}
        </span>
        {r.statusNote && <p className="mt-1 whitespace-pre-wrap">{r.statusNote}</p>}
      </td>
      <td className="col-span-2 empty:hidden lg:table-cell lg:px-3 lg:py-4 lg:text-right lg:empty:table-cell">
        {PICKUP_TRANSITIONS[r.status].length > 0 && (
          <Button variant="outline" size="sm" className="w-full whitespace-nowrap lg:w-auto" disabled={disabled} onClick={() => onChange(r)}>
            Cambiar estado
          </Button>
        )}
      </td>
    </tr>
  );
}

function PickupStatusDialog({ pickup, store, saving, onClose, onSaved }: {
  pickup: Pickup;
  store: PickupStore;
  saving: boolean;
  onClose: () => void;
  onSaved: (updated: Pickup) => void;
}) {
  const [status, setStatus] = useState<PickupStatus | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!status || saving) return;
    const result = await store.updateStatus(pickup.id, status, note);
    if (result.ok) onSaved(result.value);
    else setError(result.error);
  };

  return (
    <Modal isOpen label="Cambiar estado" onClose={() => !saving && onClose()} className="max-w-md p-6">
      <h2 className="text-xl font-bold text-[#190088] dark:text-white">Cambiar estado</h2>
      <p className="mt-1 text-theme-sm">{pickup.code} · {pickup.carrier} · {PICKUP_STATUS_LABELS[pickup.status]}</p>
      <fieldset disabled={saving} className="mt-5 grid gap-4 text-theme-sm">
        <label className="grid gap-1.5">
          Nuevo estado
          <select className={field} value={status} onChange={event => setStatus(event.target.value as PickupStatus)}>
            <option value="" disabled>Elige un estado…</option>
            {PICKUP_TRANSITIONS[pickup.status].map(next => (
              <option key={next} value={next}>{PICKUP_STATUS_LABELS[next]}</option>
            ))}
          </select>
        </label>
        {status === "completed" && <p role="status">Una vez completada, la recolección ya no podrá cambiar de estado.</p>}
        {status === "scheduled" && <p role="status">Se conservarán la fecha y el horario originales.</p>}
        <label className="grid gap-1.5">
          Nota (opcional)
          <textarea className={`${field} min-h-24 py-2`} value={note} maxLength={PICKUP_NOTE_LIMIT} onChange={event => setNote(event.target.value)} />
        </label>
        <div className="-mt-2 flex justify-between gap-2 text-theme-xs text-gray-500 dark:text-gray-400">
          <span>{pickup.statusNote && "Al guardar se reemplazará la nota anterior."}</span>
          <span>{note.length}/{PICKUP_NOTE_LIMIT}</span>
        </div>
        {error && <p role="alert" className="text-error-600 dark:text-error-400">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button size="sm" onClick={save} disabled={!status || saving}>{saving ? "Guardando…" : "Guardar estado"}</Button>
        </div>
      </fieldset>
    </Modal>
  );
}

export interface CarriersPageProps {
  store: PickupStore;
  ordersStore: OrdersStore;
  configurationPath?: string;
}

export const CarriersPage = observer(({
  store: pickupStore,
  ordersStore,
  configurationPath,
}: CarriersPageProps) => {
  const { enabledCarriers, favoriteCarrier, defaultCarrier } = ordersStore;
  const { loading, saving, loaded } = pickupStore;
  useEffect(() => {
    void pickupStore.load();
  }, [pickupStore]);
  const [notice, setNotice] = useState<string | null>(null);

  const [kind, setType] = useState<PickupType>("occasional");
  const [statuses, setStatuses] = useState<PickupStatus[]>([]);
  const [carrier, setCarrier] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState<"statuses" | "carrier" | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [descending, setDescending] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Pickup | null>(null);
  const [formData, setFormData] = useState<PickupInput | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingSettings, setEditingSettings] = useState<{
    id?: string;
    data: RecurringPickupInput;
  } | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const selectedCarrier = enabledCarriers.find(item => item.name === carrier);
  const initialCarrier = selectedCarrier?.name ?? defaultCarrier?.name ?? "";
  useEffect(() => {
    if (carrier && !selectedCarrier) setCarrier(null);
  }, [carrier, selectedCarrier]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleReload = async () => {
    const [updated] = await Promise.all([pickupStore.load(), ordersStore.loadFromServer()]);
    if (updated) showNotice("Recolecciones actualizadas.");
  };

  const isRecurring = kind === "recurring";

  const query = search.trim().toLocaleLowerCase("es");
  const matches = (fields: (string | number | undefined)[]) =>
    !query || fields.join(" ").toLocaleLowerCase("es").includes(query);

  const filteredAppointments = filterPickups(pickupStore.pickups, {
    kind: "occasional",
    statuses,
    carrier,
  }).filter((r) => matches([r.code, r.carrier, r.warehouse, r.dispatcher, r.timeSlot]));

  const appointments = descending ? [...filteredAppointments].reverse() : filteredAppointments;

  const recurring = pickupStore.schedules
    .filter((c) => !carrier || c.carrier === carrier)
    .filter((c) =>
      matches([c.carrier, c.warehouse, c.address, c.dispatcherFirstName, c.dispatcherLastName]),
    );

  const hasFilters = statuses.length > 0 || carrier !== null || query.length > 0;

  const toggleStatus = (status: PickupStatus) =>
    setStatuses((prev) => (prev.includes(status) ? prev.filter((e) => e !== status) : [...prev, status]));

  const clearFilters = () => {
    setStatuses([]);
    setCarrier(null);
    setSearch("");
  };

  const downloadFile = () => {
    if (isRecurring) {
      downloadCsv(recurringCsv(recurring), pickupFilename("recurring"));
      return;
    }
    downloadCsv(appointmentsCsv(appointments), pickupFilename("occasional"));
  };

  const countStatus = (status: PickupStatus) =>
    pickupStore.pickups.filter((r) => r.kind === "occasional" && r.status === status).length;

  const openForm = () => {
    setError(null);
    setFormData(EMPTY_FORM(initialCarrier));
  };

  const save = async () => {
    if (!formData) return;
    if (!enabledCarriers.some(item => item.name === formData.carrier)) {
      setError("Selecciona una transportadora habilitada.");
      return;
    }
    const result = await pickupStore.create(formData);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFormData(null);
    setError(null);
  };

  const openSettings = (id?: string) => {
    setSettingsError(null);
    const existing = id ? pickupStore.schedules.find((c) => c.id === id) : undefined;
    setEditingSettings({
      id,
      data: existing
        ? {
            carrier: existing.carrier,
            days: [...existing.days],
            warehouse: existing.warehouse,
            address: existing.address,
            dispatcherFirstName: existing.dispatcherFirstName,
            dispatcherLastName: existing.dispatcherLastName,
            slot: existing.slot,
            packages: String(existing.packages),
            notes: existing.notes,
          }
        : EMPTY_SETTINGS(initialCarrier),
    });
  };

  const saveSchedule = async (data: RecurringPickupInput) => {
    const previousCarrier = editingSettings?.id ? editingSettings.data.carrier : undefined;
    if (data.carrier !== previousCarrier && !enabledCarriers.some(item => item.name === data.carrier)) {
      setSettingsError("Selecciona una transportadora habilitada.");
      return;
    }
    const result = await pickupStore.saveSchedule(data, editingSettings?.id);
    if (!result.ok) {
      setSettingsError(result.error);
      return;
    }

    setType("recurring");
    setEditingSettings(null);
    setSettingsError(null);
  };

  if (editingSettings) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-5 font-sans">
        <PageMeta
          title="Configurar Recogida"
          description="Días, bodega y datos de quien despacha de una recolección fija"
        />
        <PickupSettings
          key={editingSettings.id ?? "newSchedule"}
          initial={editingSettings.data}
          editing={Boolean(editingSettings.id)}
          error={settingsError}
          availableCarriers={enabledCarriers}
          favoriteCarrierName={favoriteCarrier?.name ?? null}
          onEdit={() => setSettingsError(null)}
          onCancel={() => {
            setEditingSettings(null);
            setSettingsError(null);
          }}
          saving={saving}
          onSave={saveSchedule}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5 font-sans">
      <PageMeta
        title="Envíos y recolecciones"
        description="Recolecciones de tus pedidos con cada transportadora"
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#190088] lg:text-title-md dark:text-white">
            Envíos y recolecciones
          </h1>
          <p className="mt-1 max-w-2xl text-theme-sm font-light text-[#212121]/70 dark:text-white/60">
            En este módulo podrás gestionar las recolecciones de tus pedidos con cada transportadora.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {configurationPath && (
            <Link
              to={configurationPath}
              title="Abre Envíos y tiempos para guardar y publicar las transportadoras del negocio"
              className={PILL}
            >
              <AdjustmentsHorizontalIcon className="size-4 text-[#212121]/60 dark:text-white/60" aria-hidden="true" />
              <span>Configurar transportadoras</span>
            </Link>
          )}

          <button
            type="button"
            disabled={saving || loading || !loaded || !defaultCarrier}
            onClick={() => (isRecurring ? openSettings() : openForm())}
            className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#FF3F1A] px-4 text-theme-sm font-bold text-white transition-colors hover:bg-[#FF3F1A]/90 cursor-pointer"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            {isRecurring ? "Configurar recolección" : "Nueva recolección"}
          </button>
        </div>
      </div>

      {!defaultCarrier && !ordersStore.loading && (
        <p role="status" className="text-sm text-gray-700 dark:text-gray-300">
          {ordersStore.error
            ? "No se pudieron cargar las transportadoras. Pulsa Actualizar para volver a intentarlo."
            : "No hay transportadoras habilitadas en la configuración publicada de Pedidos."}
        </p>
      )}

      <div className="necto-view-switcher inline-flex w-fit items-center gap-1 rounded-xl border border-gray-200/80 bg-gray-100/90 p-1 dark:border-gray-800 dark:bg-gray-900">
        {TYPES.map((t) => {
          const active = kind === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setType(t.key)}
              aria-pressed={active}
              className={`inline-flex h-8 items-center rounded-lg px-4 text-theme-xs transition-all cursor-pointer ${
                active
                  ? "necto-view-active"
                  : "text-gray-600 hover:text-ink-body dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {searchOpen && (
          <div className="relative flex w-full shrink-0 items-center sm:w-64">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Transportadora, bodega, código…"
              aria-label="Buscar recolecciones"
              className="h-10 w-full rounded-xl border border-[#ECECEC] bg-white pl-3.5 pr-8 text-theme-xs text-[#212121] shadow-theme-xs outline-none transition-colors placeholder:text-gray-400 focus:border-[#97D6DF] focus:ring-2 focus:ring-[#97D6DF]/25 dark:border-white/15 dark:bg-gray-900 dark:text-white dark:placeholder:text-white/30"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Limpiar búsqueda"
                title="Limpiar búsqueda"
                className="absolute right-2 flex size-6 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 cursor-pointer dark:hover:bg-white/10 dark:hover:text-white"
              >
                <XMarkIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (searchOpen) setSearch("");
            setSearchOpen((v) => !v);
          }}
          aria-expanded={searchOpen}
          aria-label={searchOpen ? "Ocultar el buscador" : "Buscar recolecciones"}
          title={searchOpen ? "Ocultar el buscador" : "Buscar recolecciones"}
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
            searchOpen
              ? "border-[#212121]/25 bg-[#ECECEC] text-[#212121] dark:border-white/25 dark:bg-white/15 dark:text-white"
              : "border-[#ECECEC] bg-white text-[#212121] shadow-theme-xs hover:bg-[#ECECEC]/40 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/85 dark:hover:bg-white/[0.07]"
          }`}
        >
          <MagnifyingGlassIcon className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={loading || saving}
          onClick={handleReload}
          aria-label="Actualizar recolecciones"
          title="Actualizar recolecciones"
          className={ICON_BUTTON}
        >
          <ArrowPathIcon className={`size-4 ${loading ? "animate-spin text-[#FF3F1A]" : ""}`} aria-hidden="true" />
        </button>

        {!isRecurring && (
          <div className="relative inline-block shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => (v === "statuses" ? null : "statuses"))}
              aria-expanded={menuOpen === "statuses"}
              aria-haspopup="true"
              className={PILL}
            >
              <FunnelIcon className="size-3.5 text-[#212121]/50 dark:text-white/50" aria-hidden="true" />
              <span>Estados</span>
              {statuses.length > 0 && (
                <span className="flex size-4.5 items-center justify-center rounded-full bg-[#FF3F1A] text-[10px] font-bold text-white">
                  {statuses.length}
                </span>
              )}
            </button>

            {menuOpen === "statuses" && (
              <div className="absolute -left-20 top-full z-50 mt-1.5 w-60 sm:left-0 rounded-xl border border-[#ECECEC] bg-white p-1.5 shadow-xl shadow-black/10 dark:border-white/10 dark:bg-gray-900">
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#212121]/40 dark:text-white/40">
                  Filtrar por estado
                </div>
                {PICKUP_STATUSES.map((status) => {
                  const checked = statuses.includes(status);
                  return (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleStatus(status)}
                      className={`${MENU_ITEM} ${
                        checked
                          ? "bg-[#ECECEC]/70 font-bold text-[#212121] dark:bg-white/10 dark:text-white"
                          : "text-[#212121]/75 hover:bg-[#ECECEC]/40 dark:text-white/70 dark:hover:bg-white/5"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`flex size-4 items-center justify-center rounded border ${
                            checked
                              ? "border-[#FF3F1A] bg-[#FF3F1A] text-white"
                              : "border-[#212121]/25 dark:border-white/25"
                          }`}
                        >
                          {checked && <CheckIcon className="size-3 stroke-[3]" aria-hidden="true" />}
                        </span>
                        {PICKUP_STATUS_LABELS[status]}
                      </span>
                      <span className="text-[11px] font-medium text-[#212121]/35 dark:text-white/35">
                        {countStatus(status)}
                      </span>
                    </button>
                  );
                })}

                {hasFilters && (
                  <>
                    <div className="my-1 border-t border-[#ECECEC] dark:border-white/10" />
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="flex w-full items-center justify-center rounded-lg py-1 text-[11px] font-medium text-[#212121]/50 hover:bg-[#ECECEC]/40 hover:text-[#FF3F1A] dark:text-white/45 dark:hover:bg-white/5 dark:hover:text-[#FF3F1A] cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {!isRecurring && (
          <button
            type="button"
            onClick={() => setDescending((v) => !v)}
            title={descending ? "Orden: fecha más lejana primero" : "Orden: fecha más próxima primero"}
            aria-label={descending ? "Orden: fecha más lejana primero" : "Orden: fecha más próxima primero"}
            className={PILL}
          >
            <ArrowsUpDownIcon className="size-3.5 text-[#212121]/50 dark:text-white/50" aria-hidden="true" />
            <span>Ordenar</span>
          </button>
        )}

        <div className="relative inline-block shrink-0">
          <button
            type="button"
            disabled={!defaultCarrier}
            onClick={() => setMenuOpen((v) => (v === "carrier" ? null : "carrier"))}
            aria-expanded={menuOpen === "carrier"}
            aria-haspopup="true"
            className={PILL}
          >
            <TruckIcon className="size-3.5 text-[#212121]/50 dark:text-white/50" aria-hidden="true" />
            <span>Transportadora</span>
            {carrier && (
              <span className="flex size-4.5 items-center justify-center rounded-full bg-[#FF3F1A] text-[10px] font-bold text-white">
                1
              </span>
            )}
          </button>

          {menuOpen === "carrier" && (
            <div className="absolute left-0 top-full z-50 mt-1.5 w-60 rounded-xl border border-[#ECECEC] bg-white p-1.5 shadow-xl shadow-black/10 dark:border-white/10 dark:bg-gray-900">
              <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#212121]/40 dark:text-white/40">
                Filtrar por transportadora
              </div>
              {enabledCarriers.map((t) => {
                const enabled = carrier === t.name;
                const isFavorite = favoriteCarrier?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setCarrier(enabled ? null : t.name);
                      setMenuOpen(null);
                    }}
                    className={`${MENU_ITEM} ${
                      enabled
                        ? "bg-[#ECECEC]/70 font-bold text-[#212121] dark:bg-white/10 dark:text-white"
                        : "text-[#212121]/75 hover:bg-[#ECECEC]/40 dark:text-white/70 dark:hover:bg-white/5"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {t.logo ? (
                        <img src={t.logo} alt="" className="h-3.5 max-w-[44px] object-contain" />
                      ) : (
                        <span className="size-3.5 rounded-full border border-[#ECECEC] dark:border-white/20" />
                      )}
                      <span className="truncate">{t.name}</span>
                      {isFavorite && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                          <StarSolidIcon className="size-2.5 text-amber-500" aria-hidden="true" />
                          Favorita
                        </span>
                      )}
                    </span>
                    {enabled && <CheckIcon className="size-3.5 shrink-0 text-[#FF3F1A]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={downloadFile}
          title={isRecurring ? "Descargar las recolecciones fijas (CSV)" : "Descargar las recolecciones (CSV)"}
          className={PILL}
        >
          <ArrowDownTrayIcon className="size-3.5 text-[#212121]/50 dark:text-white/50" aria-hidden="true" />
          <span>Descargar</span>
        </button>

        {hasFilters && <div className="mx-0.5 h-4 w-px bg-[#ECECEC] dark:bg-white/15" />}

        {statuses.map((status) => (
          <span key={status} className={CHIP}>
            {PICKUP_STATUS_LABELS[status]}
            <button
              type="button"
              onClick={() => toggleStatus(status)}
              title={`Quitar ${PICKUP_STATUS_LABELS[status]}`}
              aria-label={`Quitar ${PICKUP_STATUS_LABELS[status]}`}
              className="ml-0.5 cursor-pointer rounded p-0.5 text-[#FF3F1A]/70 hover:text-[#FF3F1A]"
            >
              <XMarkIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            </button>
          </span>
        ))}

        {carrier && (
          <span className={CHIP}>
            {carrier}
            <button
              type="button"
              onClick={() => setCarrier(null)}
              title={`Quitar ${carrier}`}
              aria-label={`Quitar ${carrier}`}
              className="ml-0.5 cursor-pointer rounded p-0.5 text-[#FF3F1A]/70 hover:text-[#FF3F1A]"
            >
              <XMarkIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            </button>
          </span>
        )}

        {query && (
          <span className={CHIP}>
            «{search.trim()}»
            <button
              type="button"
              onClick={() => setSearch("")}
              title="Quitar la búsqueda"
              aria-label="Quitar la búsqueda"
              className="ml-0.5 cursor-pointer rounded p-0.5 text-[#FF3F1A]/70 hover:text-[#FF3F1A]"
            >
              <XMarkIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
            </button>
          </span>
        )}

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-theme-xs font-bold text-[#212121]/45 underline-offset-2 transition-colors hover:text-[#212121] hover:underline dark:text-white/40 dark:hover:text-white cursor-pointer"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {pickupStore.error && !formData && !statusTarget && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-50 p-4 text-theme-sm text-error-700">
          {pickupStore.error}
          <Button size="sm" variant="outline" disabled={loading || saving} onClick={handleReload}>
            Volver a cargar
          </Button>
        </div>
      )}

      {loading || (!loaded && !pickupStore.error) ? (
        <p role="status" className="animate-pulse rounded-xl bg-gray-100 p-5 text-theme-sm dark:bg-gray-800">
          Cargando recolecciones…
        </p>
      ) : !loaded ? null : isRecurring ? (
        recurring.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#ECECEC] bg-white px-5 py-16 text-center dark:border-white/10 dark:bg-gray-900">
            <EmptyIllustration />
            <p className="text-theme-sm font-normal text-[#212121]/45 dark:text-white/40">
              {hasFilters ? EMPTY_FILTERS : "Aún no tienes recolecciones fijas configuradas"}
            </p>
            {!hasFilters && defaultCarrier && (
              <button
                type="button"
                onClick={() => openSettings()}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#FF3F1A] px-3 text-theme-xs font-bold text-[#FF3F1A] transition-colors hover:bg-[#FF3F1A]/10"
              >
                <PlusIcon className="size-3.5" aria-hidden="true" />
                Configurar recolección
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {recurring.map((c) => (
              <RecurringPickupCard
                key={c.id}
                settings={c}
                onEdit={() => openSettings(c.id)}
                disabled={saving}
                onToggle={() => void pickupStore.toggleActive(c.id)}
              />
            ))}
          </div>
        )
      ) : appointments.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-gray-200 px-5 py-16 text-center dark:border-white/10">
          <EmptyIllustration />
          <p className="text-theme-sm text-gray-600 dark:text-gray-300">
            {hasFilters ? EMPTY_FILTERS : "Aún no tienes recolecciones eventuales programadas."}
          </p>
        </div>
      ) : (
        <div className="min-w-0 max-w-full lg:overflow-x-auto lg:rounded-2xl lg:border lg:border-[#ECECEC] lg:bg-white lg:shadow-sm dark:lg:border-white/10 dark:lg:bg-gray-900">
          <table className="block w-full text-left text-theme-xs lg:table">
            <thead className="hidden lg:table-header-group">
              <tr className="border-b border-[#ECECEC] font-bold text-[#190088] dark:border-white/10 dark:text-white/80">
                <th className="px-3 py-4">Transportadora e ID</th>
                <th className="px-3 py-4">Bodega y despacho</th>
                <th className="px-3 py-4">Fecha y horario</th>
                <th className="px-3 py-4">Paquetes</th>
                <th className="px-3 py-4">Estado</th>
                <th className="px-3 py-4"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody className="grid gap-3 lg:table-row-group lg:divide-y lg:divide-[#ECECEC] dark:lg:divide-white/10">
              {appointments.map(r => <PickupRow key={r.id} pickup={r} onChange={setStatusTarget} disabled={saving} />)}
            </tbody>
          </table>
        </div>
      )}

      {statusTarget && (
        <PickupStatusDialog
          pickup={statusTarget}
          store={pickupStore}
          saving={saving}
          onClose={() => setStatusTarget(null)}
          onSaved={updated => {
            setStatusTarget(null);
            showNotice(`${updated.code} · ${PICKUP_STATUS_LABELS[updated.status]}`);
          }}
        />
      )}

      {formData && (
        <Modal isOpen onClose={() => !saving && setFormData(null)} className="max-h-[90dvh] max-w-lg overflow-y-auto p-6">
          <h2 className="text-2xl font-bold text-[#190088] dark:text-white">Nueva recolección</h2>
          <p className="mt-1 text-theme-xs font-light text-[#212121]/60 dark:text-white/50">
            La recolección se guardará como <strong>Programada</strong>. Cuando la transportadora confirme,
            cambia el estado a <strong>Asignada</strong>.
          </p>

          <fieldset disabled={saving} className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">Transportadora</span>
              <select
                value={formData.carrier}
                onChange={(e) => setFormData({ ...formData, carrier: e.target.value })}
                className={field}
              >
                <option value="">Elige una…</option>
                {enabledCarriers.map(t => (
                  <option key={t.id} value={t.name}>
                    {t.name}{favoriteCarrier?.id === t.id ? " ★ Favorita" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">Bodega</span>
              <input
                value={formData.warehouse}
                onChange={(e) => setFormData({ ...formData, warehouse: e.target.value })}
                placeholder="Ej: Bodega Principal"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">
                Fecha programada
              </span>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className={field}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">
                Horario de recolección
              </span>
              <input
                value={formData.timeSlot}
                onChange={(e) => setFormData({ ...formData, timeSlot: e.target.value })}
                placeholder="Ej: 14:00 - 16:00"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">
                N° de paquetes
              </span>
              <input
                type="number"
                min={1}
                value={formData.packages}
                onChange={(e) => setFormData({ ...formData, packages: e.target.value })}
                placeholder="Ej: 24"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-theme-xs font-bold text-[#212121] dark:text-white/80">
                Persona que despacha
              </span>
              <input
                value={formData.dispatcher}
                onChange={(e) => setFormData({ ...formData, dispatcher: e.target.value })}
                placeholder="Quién entrega los paquetes en la puerta"
                className={field}
              />
            </label>
          </fieldset>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-[#FF3F1A]/10 px-3 py-2 text-theme-xs font-bold text-[#FF3F1A]"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
            <Button size="sm" variant="outline" disabled={saving} onClick={() => setFormData(null)}>
              Cancelar
            </Button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="flex h-9 items-center rounded-lg bg-[#FF3F1A] px-4 text-theme-xs font-bold text-white transition-colors hover:bg-[#FF3F1A]/90 cursor-pointer"
            >
              {saving ? "Guardando…" : "Programar recolección"}
            </button>
          </div>
        </Modal>
      )}

      {notice && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-gray-100 bg-white px-3.5 py-2.5 text-theme-xs text-ink-body shadow-theme-lg dark:border-gray-800 dark:bg-gray-900 dark:text-gray-100">
            <CheckCircleIcon className="size-4 text-success-500" aria-hidden="true" />
            {notice}
          </div>
        </div>
      )}
    </div>
  );
});

export default CarriersPage;
