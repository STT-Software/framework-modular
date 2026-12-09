import { observer } from "mobx-react-lite";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { businessSetupStore } from "../stores/businessSetup.store";
import { CATEGORY_CARDS } from "./categories";
import { ModuleIcon } from "./ModuleIcon";

function CheckIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.79175 8.02075L10.0001 13.2291L15.2084 8.02075"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function InfoMiniIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 10.8v5.2m0-8.2h.01"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Step 3: Business category confirmation/selection, custom category input when "other" is selected,
 * and Turnos service profile selector with suggested queue pills when the Turnos module is assigned.
 */
export const CategoryPanel = observer(() => {
  const store = businessSetupStore;
  const turnos = store.state?.turnos ?? null;
  const selectedTurnosProfileId = store.turnosProfileDraft ?? turnos?.profile ?? "";
  const chosenTurnosProfile =
    turnos?.profiles.find((profile) => profile.id === selectedTurnosProfileId) ?? null;

  return (
    <section className="bs-step-panel" aria-label="Tipo de negocio">
      <div className="bs-card">
        <div className="bs-card-head">
          <div>
            <h2>Categoría principal</h2>
            <p>
              Partimos de la categoría registrada al crear el negocio. Confírmala o elige la que
              mejor describa tu operación.
            </p>
          </div>
        </div>

        <fieldset className="bs-category-fieldset">
          <legend className="bs-sr-only">Categoría del negocio</legend>
          <div className="bs-category-grid">
            {CATEGORY_CARDS.map((category) => (
              <label key={category.id} className="bs-category-card">
                <input
                  type="radio"
                  name="no-category"
                  value={category.id}
                  aria-label={category.name}
                  checked={store.categoryDraft === category.id}
                  onChange={() => store.chooseCategory(category.id)}
                />
                <span className="bs-category-face">
                  <span className="bs-category-top">
                    <ModuleIcon color={category.color} icon={category.icon} />
                    <span className="bs-category-check" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  </span>
                  <strong className="bs-category-name">{category.name}</strong>
                  <span className="bs-category-desc">{category.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {store.categoryDraft === "other" && (
          <div
            className={`bs-field bs-category-other${store.categoryError ? " has-error" : ""}`}
          >
            <Label htmlFor="no-category-custom" className="bs-label">
              ¿Cuál es el tipo de negocio?{" "}
              <span className="bs-req" aria-hidden="true">
                *
              </span>
            </Label>
            <Input
              id="no-category-custom"
              value={store.categoryOther}
              maxLength={60}
              placeholder="Ej. Centro de experiencias, coworking o academia"
              error={Boolean(store.categoryError)}
              aria-describedby="no-category-error"
              onChange={(event) => store.setCategoryOther(event.target.value)}
            />
          </div>
        )}

        <p id="no-category-error" className="bs-field-error" role="status" hidden={!store.categoryError}>
          {store.categoryError}
        </p>
      </div>

      {turnos && (
        <div className="bs-card bs-turnos-card">
          <div className="bs-card-head">
            <div>
              <h2>Perfil de atención de Turnos</h2>
              <p>
                Sugiere las filas iniciales en el módulo de Turnos. Podrás editarlas o crear nuevas
                al configurar ese módulo sin perder cambios previos.
              </p>
            </div>
          </div>

          <div className="bs-field">
            <Label htmlFor="no-turnos-profile" className="bs-label">
              Perfil sugerido
            </Label>
            <div className="bs-select-wrap">
              <select
                id="no-turnos-profile"
                className="bs-select"
                value={selectedTurnosProfileId}
                onChange={(event) => store.chooseTurnosProfile(event.target.value)}
              >
                {turnos.profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </select>
              <span className="bs-select-chevron" aria-hidden="true">
                <ChevronDownIcon />
              </span>
            </div>
          </div>

          {chosenTurnosProfile && (
            <div className="bs-turnos-preview">
              {chosenTurnosProfile.description && (
                <p className="bs-turnos-desc">{chosenTurnosProfile.description}</p>
              )}

              {chosenTurnosProfile.suggestedQueues.length > 0 ? (
                <div className="bs-queues-wrap">
                  <span className="bs-queues-label">Filas sugeridas</span>
                  <div className="bs-queues-list">
                    {chosenTurnosProfile.suggestedQueues.map((queue) => (
                      <span key={queue} className="bs-queue-pill">
                        {queue}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="bs-turnos-empty">
                  Empieza sin filas sugeridas. Podrás crear tus propias filas al configurar Turnos.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="bs-callout">
        <span className="bs-callout-icon" aria-hidden="true">
          <InfoMiniIcon />
        </span>
        <p>
          Esta categoría identifica a tu negocio dentro de Necto. Las reglas específicas de cada
          módulo se configuran en la siguiente etapa.
        </p>
      </div>
    </section>
  );
});
