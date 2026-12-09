import { observer } from "mobx-react-lite";
import { useEffect, useRef } from "react";
import { moduleInfo } from "@/modules/businesses";
import { dayText } from "../schedule";
import { businessSetupStore, type HoursScope } from "../stores/businessSetup.store";
import { WEEK_DAYS } from "../types";

function zoneLabel(timezone: string): string {
  return timezone.replaceAll("_", " ");
}

function GlobeMiniIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const WeekPreview = ({
  schedule,
}: {
  schedule: NonNullable<typeof businessSetupStore.baseDraft>;
}) => (
  <div className="bs-week-preview">
    {WEEK_DAYS.map(([day, label]) => (
      <div key={day} className={`bs-week-preview-row${schedule[day].open ? "" : " is-closed"}`}>
        <strong>{label}</strong>
        <span>{dayText(schedule[day])}</span>
      </div>
    ))}
  </div>
);

/**
 * Step 2: Business base weekly schedule and per-module inheritance or custom schedule exceptions.
 * Preserves exact `#no-time-${scope}-${day}-${idx}-(start|end)` focus IDs and tablist keyboard navigation.
 */
export const SchedulePanel = observer(() => {
  const store = businessSetupStore;
  const state = store.state;
  const tablistRef = useRef<HTMLDivElement>(null);
  const lastError = useRef<string>("");
  const scope = store.hoursScope;
  const schedule = store.scopeSchedule;
  const inherits = store.scopeInherits;
  const isModule = scope !== "business";
  const errorKey = store.hoursErrors.map((e) => `${e.scope}.${e.day}.${e.index}`).join("|");

  // Move focus directly to the first invalid closing time field when validation reports an error.
  useEffect(() => {
    if (!errorKey || errorKey === lastError.current) return;
    lastError.current = errorKey;
    const first = store.hoursErrors.find((problem) => problem.scope === scope);
    if (first) {
      document.getElementById(`no-time-${scope}-${first.day}-${first.index}-end`)?.focus();
    }
  }, [errorKey, scope, store]);

  useEffect(() => {
    if (!errorKey) lastError.current = "";
  }, [errorKey]);

  if (!state || !store.baseDraft) return null;

  const scopes: Array<[HoursScope, string]> = [
    ["business", "Negocio"],
    ...state.modules.map((mod): [HoursScope, string] => [mod.id, mod.name]),
  ];
  const scopeName = scope === "business" ? "Horario del negocio" : (moduleInfo(scope)?.name ?? scope);
  const problemsOf = (day: string) =>
    store.hoursErrors.filter((problem) => problem.scope === scope && problem.day === day);

  const moveTab = (index: number, key: string) => {
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? scopes.length - 1
          : (index + (key === "ArrowRight" ? 1 : -1) + scopes.length) % scopes.length;
    store.setHoursScope(scopes[next][0]);
    requestAnimationFrame(() =>
      (tablistRef.current?.children[next] as HTMLElement | undefined)?.focus(),
    );
  };

  return (
    <section className="bs-step-panel" aria-label="Horarios de atención">
      <div className="bs-card">
        <div className="bs-card-head">
          <div>
            <h2>Disponibilidad semanal</h2>
            <p>Aplica a {scopeName.toLowerCase()} según la zona horaria del negocio.</p>
          </div>
          <span className="bs-meta-pill">
            <GlobeMiniIcon />
            <span>{zoneLabel(state.schedule.timezone)}</span>
          </span>
        </div>

        {/* Segmented Scope Tabs */}
        <div
          ref={tablistRef}
          className="bs-scope-tabs"
          role="tablist"
          aria-label="Horario del negocio o de un módulo"
        >
          {scopes.map(([key, label], index) => {
            const isSelected = scope === key;
            return (
              <button
                key={key}
                type="button"
                id={`no-scope-${key}`}
                role="tab"
                className="bs-scope-tab"
                aria-controls="no-schedule-content"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => store.setHoursScope(key)}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  moveTab(index, event.key);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div
          id="no-schedule-content"
          className="bs-schedule-panel"
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`no-scope-${scope}`}
        >
          {isModule && (
            <label className="bs-inherit-card">
              <input
                type="checkbox"
                checked={inherits}
                onChange={(event) => store.setInherit(event.target.checked)}
              />
              <span className="bs-switch" aria-hidden="true" />
              <span className="bs-inherit-copy">
                <strong>Usar el horario del negocio</strong>
                <span>
                  Los cambios en el horario base se reflejarán automáticamente en este módulo.
                </span>
              </span>
            </label>
          )}

          {inherits && store.baseDraft ? (
            <WeekPreview schedule={store.baseDraft} />
          ) : (
            schedule && (
              <div className="bs-schedule-editor">
                <div className="bs-shortcuts-bar">
                  <span className="bs-shortcuts-label">Atajos rápidos</span>
                  <div className="bs-shortcuts-pills">
                    <button
                      type="button"
                      className="bs-shortcut-pill"
                      onClick={() => store.applyShortcut("weekdays")}
                    >
                      Lu–Vi · 08–18
                    </button>
                    <button
                      type="button"
                      className="bs-shortcut-pill"
                      onClick={() => store.applyShortcut("everyday")}
                    >
                      Todos · 08–18
                    </button>
                    <button
                      type="button"
                      className="bs-shortcut-pill"
                      onClick={() => store.applyShortcut("weekend")}
                    >
                      Cerrar fin de semana
                    </button>
                  </div>
                </div>

                <div className="bs-days-list">
                  {WEEK_DAYS.map(([day, label]) => {
                    const value = schedule[day];
                    const problems = problemsOf(day);
                    return (
                      <div key={day} className={`bs-day-row${value.open ? "" : " is-closed"}`}>
                        <div className="bs-day-header">
                          <label className="bs-day-toggle">
                            <input
                              type="checkbox"
                              checked={value.open}
                              aria-label={`${label} abierto`}
                              onChange={(event) => store.toggleDay(day, event.target.checked)}
                            />
                            <span className="bs-switch" aria-hidden="true" />
                            <span className="bs-day-name">{label}</span>
                          </label>
                          <span className={`bs-day-pill${value.open ? " is-open" : ""}`}>
                            {value.open ? "Abierto" : "Cerrado"}
                          </span>
                        </div>

                        {value.open ? (
                          <div className="bs-day-content">
                            <div className="bs-ranges-list">
                              {value.ranges.map((range, index) => (
                                <div key={index} className="bs-range-row">
                                  {(["start", "end"] as const).map((edge) => (
                                    <span key={edge} className="bs-range-group">
                                      {edge === "end" && (
                                        <span className="bs-range-dash" aria-hidden="true">
                                          –
                                        </span>
                                      )}
                                      <label className="bs-time-box">
                                        <span className="bs-time-label">
                                          {edge === "start" ? "Abre" : "Cierra"}
                                        </span>
                                        <input
                                          type="time"
                                          step={60}
                                          className="bs-time-input"
                                          id={`no-time-${scope}-${day}-${index}-${edge}`}
                                          value={range[edge]}
                                          aria-label={`${edge === "start" ? "Apertura" : "Cierre"} de ${label}, franja ${index + 1}`}
                                          aria-describedby={`no-day-error-${day}`}
                                          aria-invalid={
                                            problems.some((problem) => problem.index === index) &&
                                            edge === "end"
                                              ? true
                                              : undefined
                                          }
                                          onChange={(event) =>
                                            store.setTime(day, index, edge, event.target.value)
                                          }
                                        />
                                      </label>
                                    </span>
                                  ))}

                                  <button
                                    type="button"
                                    className="bs-remove-range"
                                    aria-label={`Eliminar franja ${index + 1} de ${label}`}
                                    title="Eliminar franja"
                                    onClick={() => store.removeRange(day, index)}
                                  >
                                    <TrashIcon />
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="bs-day-actions">
                              <button
                                type="button"
                                className="bs-day-action-btn"
                                aria-label={`Agregar franja para ${label}`}
                                onClick={() => {
                                  store.addRange(day);
                                  requestAnimationFrame(() =>
                                    document
                                      .getElementById(
                                        `no-time-${scope}-${day}-${
                                          store.scopeSchedule?.[day].ranges.length
                                            ? store.scopeSchedule[day].ranges.length - 1
                                            : 0
                                        }-start`,
                                      )
                                      ?.focus(),
                                  );
                                }}
                              >
                                + Franja
                              </button>
                              <button
                                type="button"
                                className="bs-day-action-btn"
                                aria-label={`Copiar horario de ${label} a días abiertos`}
                                onClick={() => store.copyDayToOpenDays(day)}
                              >
                                Copiar a días abiertos
                              </button>
                            </div>

                            <p
                              id={`no-day-error-${day}`}
                              className="bs-field-error"
                              role="status"
                              hidden={problems.length === 0}
                            >
                              {problems[0]?.message}
                            </p>
                          </div>
                        ) : (
                          <span className="bs-closed-text">Sin atención este día</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </div>
      </div>

      <p className="bs-footnote">
        Puedes añadir varias franjas horarias por día y desactivar los días sin atención.
      </p>
    </section>
  );
});
