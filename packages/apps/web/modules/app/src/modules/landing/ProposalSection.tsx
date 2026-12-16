import { useEffect, useState } from "react";
import { CheckIcon, PlusIcon, Square3Stack3DIcon } from "@heroicons/react/24/outline";
import { CommercialRequest } from "./CommercialRequest";
import { commercialModules, getProposalDraft, readProposalModules, saveProposalModules } from "./commercialData";
import type { LandingModuleId } from "./previewData";

export function ProposalSection() {
  const [selection, setSelection] = useState(readProposalModules);
  const selectedModules = commercialModules.filter(({ id }) => selection.includes(id));

  useEffect(() => {
    saveProposalModules(selection);
  }, [selection]);

  function toggleModule(id: LandingModuleId) {
    setSelection((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  return (
    <section id="propuesta" className="nl-commercial-section nl-proposal" aria-labelledby="nl-proposal-heading" tabIndex={-1}>
      <div className="nl-commercial-container">
        <header className="nl-commercial-heading">
          <p className="nl-commercial-kicker">A tu medida</p>
          <h2 id="nl-proposal-heading">Construye el plan que tu negocio necesita</h2>
          <p>Elige las herramientas que te interesan. Revisaremos su disponibilidad y alcance al preparar tu propuesta.</p>
        </header>
        <div className="nl-proposal-layout">
          <fieldset className="nl-proposal-options">
            <legend className="nl-commercial-visually-hidden">Selecciona tus módulos</legend>
            <div className="nl-proposal-grid">
              {commercialModules.map(({ id, label, icon: Icon, description }) => {
                const checked = selection.includes(id);
                return (
                  <label key={id} className="nl-proposal-card" data-checked={checked}>
                    <input className="nl-commercial-visually-hidden" type="checkbox" aria-label={label} checked={checked} onChange={() => toggleModule(id)} />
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
              {selectedModules.length} de {commercialModules.length} módulos seleccionados
            </p>
            <div className="nl-proposal-selection">
              {selectedModules.length ? (
                <ul aria-label="Módulos seleccionados">
                  {selectedModules.map(({ id, label }) => <li key={id}><CheckIcon aria-hidden="true" /> {label}</li>)}
                </ul>
              ) : <p>Empieza seleccionando un módulo. Tu resumen aparecerá aquí.</p>}
            </div>
            <p className="nl-proposal-price"><strong>Precio según propuesta</strong></p>
            <p>El equipo confirmará el precio, el alcance y la disponibilidad antes de cualquier contratación.</p>
            <CommercialRequest
              draft={selectedModules.length ? getProposalDraft(selection) : null}
              label={selectedModules.length === 1 ? "Preparar consulta" : "Preparar solicitud"}
              disabledLabel="Selecciona al menos un módulo"
              sessionNote
            />
          </div>
        </div>
      </div>
    </section>
  );
}
