import { observer } from "mobx-react-lite";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Skeleton, SkeletonGroup } from "@/components/skeleton";
import { Input } from "@/elements/form/input";
import { Select } from "@/elements/form/select";
import { Button } from "@/elements/ui/button";
import {
  BusinessCard,
  businessesStore,
  CATEGORIES,
  PAGE_SIZE,
  type BusinessStatus,
  type CategoryId,
} from "@/modules/businesses";
import { BusinessEmptyState } from "./BusinessEmptyState";
import { editBusinessPath } from "../paths";
import { useWorkspaceDetail } from "./WorkspaceDetailContext";

const SEARCH_DELAY_MS = 300;

const ALL = "all";
const INDUSTRY_OPTIONS = [
  { value: ALL, label: "Todas las industrias" },
  ...CATEGORIES.map((category) => ({ value: category.id, label: category.name })),
];
const STATUS_OPTIONS = [
  { value: ALL, label: "Todos los estados" },
  { value: "active", label: "Activos" },
  { value: "paused", label: "En pausa" },
];

interface BusinessDirectoryProps {
  onCreate: () => void;
}

/**
 * Business directory card: header with live count, search/industry/status filter toolbar,
 * paginated business cards, loading skeletons, and empty state. Filtering and paging are server-driven.
 */
export const BusinessDirectory = observer(({ onCreate }: BusinessDirectoryProps) => {
  const store = businessesStore;
  const navigate = useNavigate();
  const { openBusinessDetail } = useWorkspaceDetail();
  const [searchText, setSearchText] = useState(store.filters.q);
  // The Select component is uncontrolled: a new key resets it to the default value.
  const [filterKey, setFilterKey] = useState(0);
  const searchTimer = useRef<number>();

  useEffect(() => {
    void store.load();
    return () => window.clearTimeout(searchTimer.current);
    // Loads once when the directory mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearch(value: string) {
    setSearchText(value);
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => store.setFilters({ q: value }), SEARCH_DELAY_MS);
  }

  function clearFilters() {
    window.clearTimeout(searchTimer.current);
    setSearchText("");
    setFilterKey((key) => key + 1);
    store.clearFilters();
  }

  const loaded = store.state === "ready" || store.items.length > 0;
  const noBusinesses = store.state === "ready" && store.total === 0 && !store.hasFilters;
  const noMatches = store.state === "ready" && store.total === 0 && store.hasFilters;
  const filtersDisabled = !loaded || noBusinesses;
  const shown = store.items.length;

  return (
    <section className="ws-directory" aria-labelledby="ws-directory-title">
      <header className="ws-directory-header">
        <h2 id="ws-directory-title">
          {store.hasFilters ? "Negocios filtrados" : "Todos los negocios"} <span className="ws-directory-count">{store.total}</span>
        </h2>
        {store.hasFilters && (
          <button type="button" className="ws-directory-clear" onClick={clearFilters}>
            Limpiar filtros
          </button>
        )}
      </header>

      <div className="ws-filterbar" aria-describedby="ws-filter-hint">
        <label className="ws-search">
          <span className="ws-sr-only">Buscar negocio, responsable o dirección</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <Input
            type="search"
            name="search"
            placeholder="Buscar negocio, responsable o dirección…"
            value={searchText}
            onChange={(event) => handleSearch(event.target.value)}
            disabled={filtersDisabled}
            maxLength={100}
          />
        </label>
        <div className="ws-filter-select">
          <Select
            key={`industry-${filterKey}`}
            name="industry"
            aria-label="Industria"
            options={INDUSTRY_OPTIONS}
            defaultValue={store.filters.category || ALL}
            onChange={(value) => store.setFilters({ category: value === ALL ? "" : (value as CategoryId) })}
            disabled={filtersDisabled}
          />
        </div>
        <div className="ws-filter-select">
          <Select
            key={`status-${filterKey}`}
            name="status"
            aria-label="Estado"
            options={STATUS_OPTIONS}
            defaultValue={store.filters.status || ALL}
            onChange={(value) => store.setFilters({ status: value === ALL ? "" : (value as BusinessStatus) })}
            disabled={filtersDisabled}
          />
        </div>
        <p id="ws-filter-hint" className="ws-sr-only">
          {filtersDisabled
            ? "Los filtros estarán disponibles cuando haya negocios en este workspace."
            : "Filtra los negocios por nombre, responsable, dirección, industria o estado."}
        </p>
      </div>

      {store.state === "error" && store.items.length === 0 && (
        <div className="bs-state" role="alert">
          <p>{store.error}</p>
          <Button variant="outline" className="ws-secondary" onClick={() => void store.load()}>
            Intentar de nuevo
          </Button>
        </div>
      )}

      {(store.state === "idle" || (store.state === "loading" && store.items.length === 0)) && (
        <SkeletonGroup className="ws-business-grid" label="Cargando tus negocios">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="ws-business-card ws-business-card-skeleton" aria-hidden="true">
              <div className="ws-business-card-top">
                <Skeleton width={44} height={44} radius={12} />
                <div className="sk-stack" style={{ ["--sk-gap" as string]: "8px", flex: 1 }}>
                  <Skeleton width={92} height={11} />
                  <Skeleton width="66%" height={18} />
                </div>
                <Skeleton width={64} height={24} radius={999} />
              </div>
              <Skeleton width="78%" height={14} style={{ margin: "18px 0 18px" }} />
              <div className="ws-business-meta">
                <div className="sk-stack" style={{ ["--sk-gap" as string]: "6px", flex: 1 }}>
                  <Skeleton width={76} height={11} />
                  <Skeleton width={132} height={14} />
                </div>
                <Skeleton width={110} height={26} radius={999} />
              </div>
              <div className="ws-business-card-footer">
                <Skeleton width={76} height={13} />
                <Skeleton width={124} height={14} />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      )}

      {noBusinesses && <BusinessEmptyState onCreate={onCreate} />}

      {noMatches && (
        <div className="bs-state">
          <p>No encontramos negocios con esos filtros.</p>
          <Button variant="outline" className="ws-secondary" onClick={clearFilters}>
            Limpiar filtros
          </Button>
        </div>
      )}

      {shown > 0 && (
        <>
          {store.state === "error" && (
            <div className="bs-error-banner ws-directory-inline-error" role="alert">
              <span>{store.error}</span>
              <button type="button" className="bs-text-button" onClick={() => void store.load()}>
                Reintentar
              </button>
            </div>
          )}
          <div
            className={`ws-business-grid${store.state === "loading" ? " bs-business-grid-busy" : ""}`}
            aria-busy={store.state === "loading"}
          >
            {store.items.map((business) => (
              <BusinessCard
                key={business.id}
                business={business}
                onOpen={openBusinessDetail}
                onEdit={() => navigate(editBusinessPath(business.id))}
              />
            ))}
          </div>
          {store.pageCount > 1 && (
            <nav className="bs-pager" aria-label="Páginas del directorio">
              <button
                type="button"
                onClick={() => store.goToPage(store.page - 1)}
                disabled={store.page <= 1 || store.state === "loading"}
              >
                ← Anterior
              </button>
              <span>
                Página {store.page} de {store.pageCount}
              </span>
              <button
                type="button"
                onClick={() => store.goToPage(store.page + 1)}
                disabled={store.page >= store.pageCount || store.state === "loading"}
              >
                Siguiente →
              </button>
            </nav>
          )}
        </>
      )}

      <footer className="ws-directory-footer">
        <span>
          Mostrando <b>{shown}</b> de <b>{store.total}</b> negocios
          {store.pageCount > 1 ? ` (${PAGE_SIZE} por página)` : ""}
        </span>
      </footer>
    </section>
  );
});
