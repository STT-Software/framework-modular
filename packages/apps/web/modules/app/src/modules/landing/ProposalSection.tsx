import * as m from "motion/react-m";
import { CheckIcon, PlusIcon, Square3Stack3DIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { CommercialRequest } from "./CommercialRequest";
import { commercialModules, getProposalDraft } from "./commercialData";
import type { Proposal } from "./useProposal";

export function ProposalSection({ selection, setIncluded }: Proposal) {
  const selectedModules = commercialModules.filter(({ id }) => selection.includes(id));

  return (
    <section id="propuesta" className="nl-commercial-section nl-proposal" aria-labelledby="nl-proposal-heading" tabIndex={-1}>
      <div className="nl-commercial-container">
        <header className="nl-commercial-heading">
          <h2 id="nl-proposal-heading">Arma tu plan.</h2>
          <p>Elige los módulos que quieres cotizar.</p>
        </header>
        <div className="nl-proposal-layout">
          <fieldset className="nl-proposal-options">
            <legend className="nl-commercial-visually-hidden">Selecciona tus módulos</legend>
            <div className="nl-proposal-grid">
              {commercialModules.map(({ id, label, icon: Icon, description }) => {
                const checked = selection.includes(id);
                return (
                  <label key={id} className="nl-proposal-card" data-checked={checked}>
                    <input className="nl-commercial-visually-hidden" type="checkbox" aria-label={label} checked={checked} onChange={event => setIncluded(id, event.target.checked)} />
                    <span className="nl-proposal-icon"><Icon aria-hidden="true" /></span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                    <span className="nl-proposal-toggle">{checked ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="nl-proposal-summary">
            <h3><Square3Stack3DIcon aria-hidden="true" />Tu configuración</h3>
            <p className="nl-proposal-count" role="status">
              {selectedModules.length === 1 ? "1 módulo elegido" : `${selectedModules.length} módulos elegidos`}
            </p>
            <div className="nl-proposal-selection">
              {selectedModules.length ? (
                <ul aria-label="Módulos seleccionados">
                  {selectedModules.map(({ id, label }) => (
                    <m.li key={id} layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                      <button type="button" aria-label={`Quitar ${label}`} onClick={() => setIncluded(id, false)}>
                        {label}<XMarkIcon aria-hidden="true" />
                      </button>
                    </m.li>
                  ))}
                </ul>
              ) : <p>Aquí verás tu selección.</p>}
            </div>
            {selectedModules.length > 0 && <p>Te confirmaremos el precio y la disponibilidad.</p>}
            <CommercialRequest
              draft={selectedModules.length ? getProposalDraft(selection) : null}
              label={selectedModules.length === 1 ? "Preparar consulta" : "Preparar solicitud"}
              disabledLabel="Elige un módulo"
              sessionNote
            />
          </div>
        </div>
      </div>
    </section>
  );
}
