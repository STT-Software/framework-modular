import { observer } from "mobx-react-lite";
import { categoryLabel } from "@/modules/businesses";
import { initialsOf } from "../initials";
import { dayText } from "../schedule";
import { businessSetupStore } from "../stores/businessSetup.store";
import { WEEK_DAYS } from "../types";
import { ModuleIcon } from "./ModuleIcon";

const trimValue = (value: string) => value.trim();

function ArrowUpRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 17 17 7m0 0H9m8 0v8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Step 4: Clean summary of business identity, base weekly schedule, and assigned modules
 * with quick links to edit any section before completing base setup.
 */
export const ReviewPanel = observer(
  ({
    onEdit,
    onViewModule,
  }: {
    onEdit: (step: "data" | "schedule") => void;
    onViewModule: (moduleId: string) => void;
  }) => {
    const store = businessSetupStore;
    const state = store.state;
    const base = store.baseDraft;
    if (!state || !base) return null;

    const f = store.form;
    const name = trimValue(f.name) || state.profile.name;
    const category = store.categoryDraft
      ? categoryLabel(
          store.categoryDraft,
          store.categoryDraft === "other" ? store.categoryOther.trim() : null,
        )
      : "";

    const details: Array<[string, string]> = [
      ["Teléfono del negocio", trimValue(f.phone)],
      ["Correo de contacto", trimValue(f.supportEmail)],
      ["Dirección", trimValue(f.address)],
      ["Razón social", trimValue(f.legalName)],
      ["NIT / ID fiscal", trimValue(f.taxId)],
      ["Sitio web", trimValue(f.website)],
      ["Moneda", state.business.currency],
    ];

    return (
      <section className="bs-step-panel" aria-label="Revisión de la configuración base">
        {/* Identity Summary Card */}
        <div className="bs-card">
          <div className="bs-review-identity-head">
            <div className="bs-review-identity-main">
              <div className="bs-review-avatar">
                {store.logoUrl ? (
                  <img src={store.logoUrl} alt="Logo del negocio" />
                ) : (
                  <span>{initialsOf(name)}</span>
                )}
              </div>

              <div className="bs-review-identity-copy">
                <div className="bs-review-name-row">
                  <h2>{name}</h2>
                  {category && <span className="bs-category-pill">{category}</span>}
                </div>
                <p>
                  {trimValue(f.description) ||
                    "La identidad de tu negocio está lista para operar en Necto."}
                </p>
              </div>
            </div>

            <button type="button" className="bs-edit-link" onClick={() => onEdit("data")}>
              <span>Editar</span>
              <ArrowUpRightIcon />
            </button>
          </div>

          <dl className="bs-review-dl">
            {details.map(([label, value]) => (
              <div key={label} className="bs-review-dl-item">
                <dt>{label}</dt>
                <dd className={value ? undefined : "is-empty"}>{value || "Sin registrar"}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Base Schedule Summary Card */}
        <div className="bs-card">
          <div className="bs-card-head">
            <div>
              <h2>Horario del negocio</h2>
              <p>Zona horaria: {state.schedule.timezone.replaceAll("_", " ")}</p>
            </div>
            <button type="button" className="bs-edit-link" onClick={() => onEdit("schedule")}>
              <span>Editar</span>
              <ArrowUpRightIcon />
            </button>
          </div>

          <div className="bs-week-preview">
            {WEEK_DAYS.map(([day, label]) => (
              <div
                key={day}
                className={`bs-week-preview-row${base[day].open ? "" : " is-closed"}`}
              >
                <strong>{label}</strong>
                <span>{dayText(base[day])}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Assigned Modules Summary Card */}
        <div className="bs-card">
          <div className="bs-card-head">
            <div>
              <h2>Módulos asignados</h2>
              <p>Estado de horario y preparación de cada módulo habilitado para este negocio.</p>
            </div>
            <span className="bs-count-pill">
              {state.modules.length} {state.modules.length === 1 ? "asignado" : "asignados"}
            </span>
          </div>

          {state.modules.length > 0 ? (
            <div className="bs-review-modules">
              {state.modules.map((mod) => {
                const inherits = store.moduleDrafts[mod.id]?.inherit ?? true;
                return (
                  <div key={mod.id} className="bs-review-module-row">
                    <ModuleIcon id={mod.id} />
                    <div className="bs-review-module-copy">
                      <strong>{mod.name}</strong>
                      <p>
                        {inherits ? "Horario del negocio" : "Horario propio"} ·{" "}
                        {mod.settings.status === "ready"
                          ? "Configuración lista"
                          : "Ajustes pendientes"}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="bs-edit-link"
                      aria-label={`Ver horario de ${mod.name}`}
                      onClick={() => onViewModule(mod.id)}
                    >
                      <span>Ver horario</span>
                      <ArrowUpRightIcon />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="bs-footnote">Este negocio aún no tiene módulos asignados.</p>
          )}
        </div>

        {/* Pending Next Step Callout */}
        <div className="bs-next-step-callout">
          <span className="bs-next-step-badge" aria-hidden="true">
            Siguiente etapa
          </span>
          <div className="bs-next-step-copy">
            <strong>Configura cada módulo desde tu directorio</strong>
            <p>
              Al guardar esta base podrás volver a tus módulos para ajustar reglas, servicios y
              operadores de cada funcionalidad.
            </p>
          </div>
        </div>
      </section>
    );
  },
);
