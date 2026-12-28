import { isModuleAvailable } from "@/config/moduleAvailability";
import { useState } from "react";
import { categoryLabel, displayId, initialsOf } from "../catalog";
import type { Business } from "../types";
import { OwnerBusinessButton } from "./OwnerBusinessButton";
import { StatusBadge } from "./StatusBadge";

interface BusinessCardProps {
  business: Business;
  onOpen: (business: Business) => void;
  onEdit: () => void;
}

/** Summary card representing one business in the workspace directory. */
export function BusinessCard({ business, onOpen, onEdit }: BusinessCardProps) {
  const [enterError, setEnterError] = useState<string | null>(null);
  const modules = business.modules.filter(isModuleAvailable).length;
  return (
    <article className="ws-business-card">
      <div className="ws-business-card-top">
        <span className="bs-business-avatar" aria-hidden="true">
          {initialsOf(business.name).slice(0, 1)}
        </span>
        <div className="ws-business-card-heading">
          <p className="ws-business-category">{categoryLabel(business.category, business.categoryOther)}</p>
          <h3>{business.name}</h3>
        </div>
        <StatusBadge status={business.status} />
      </div>

      <p className="ws-business-address">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
        <span>{business.address || "Dirección por completar"}</span>
      </p>

      <div className="ws-business-meta">
        <div className="ws-business-owner">
          <span className="ws-business-meta-label">Responsable</span>
          <strong>{business.boss.name}</strong>
        </div>
        <span className="ws-business-modules-pill">
          {modules === 1 ? "1 módulo activo" : `${modules} módulos activos`}
        </span>
      </div>

      <div className="ws-business-card-footer">
        <span className="ws-business-id">{displayId(business.id)}</span>
        <div className="ws-business-card-actions">
          <OwnerBusinessButton
            business={business}
            variant="outline"
            size="sm"
            compact
            className="ws-business-enter-btn"
            onError={(message) => setEnterError(message || null)}
          />
          <button
            type="button"
            className="bs-text-button ws-business-edit"
            aria-label={`Editar ${business.name}`}
            onClick={onEdit}
          >
            Editar
          </button>
          <button
            type="button"
            className="bs-text-button ws-business-open"
            aria-label={`Ver ficha de ${business.name}`}
            onClick={() => onOpen(business)}
          >
            <span>Ver ficha completa</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>

      {enterError && (
        <p className="bs-error ws-business-card-error" role="alert">
          {enterError}
        </p>
      )}
    </article>
  );
}
