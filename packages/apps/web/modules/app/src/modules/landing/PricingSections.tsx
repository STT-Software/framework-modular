import { useEffect, useRef, useState } from "react";
import { observer } from "mobx-react-lite";
import { cookieConsentStore } from "@/modules/legal";
import { ArrowDownIcon, ArrowRightIcon, ArrowUpRightIcon, CheckIcon, Square3Stack3DIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { CommercialRequest } from "./CommercialRequest";
import { LandingFaq } from "./LandingFaq";
import { ProposalSection } from "./ProposalSection";
import {
  billingOptions,
  comparisonFilters,
  demoDraft,
  getComparisonGroups,
  initialPlanSelection,
  plans,
  recommendedPlan,
  type BillingPeriod,
  type CommercialDraft,
  type ComparisonFilter,
  type PlanId,
} from "./commercialData";
import "./commercial.css";

type PlanCardsProps = {
  billing: BillingPeriod;
  selectedPlan: PlanId;
  onSelectPlan: (plan: PlanId) => void;
};

export function PlanCards({ billing, selectedPlan, onSelectPlan }: PlanCardsProps) {
  return (
    <fieldset className="nl-plan-grid">
      <legend className="nl-commercial-visually-hidden">Selecciona un plan para comparar</legend>
      {plans.map((plan) => {
        const selected = plan.id === selectedPlan;
        const recommended = plan.id === recommendedPlan;
        const flexible = plan.id === "third";
        return (
          <article className="nl-plan-card" key={plan.id} data-selected={selected} data-recommended={recommended}>
            {recommended && <span className="nl-plan-badge">Recomendado</span>}
            <div className="nl-plan-card-content">
              <p className="nl-plan-kicker">{plan.label}</p>
              <h3>{plan.name ?? "Nombre oficial del plan"}</h3>
              <p className="nl-plan-description">{plan.description}</p>
              <p className="nl-plan-price">{plan.prices[billing] ?? (flexible ? "Cotización personalizada" : "Precio oficial por confirmar")}</p>
              <p className="nl-plan-billing">
                {flexible ? "Según alcance acordado" : billing === "monthly" ? "Valor mensual pendiente" : "Valor anual pendiente"}
              </p>
              <p className="nl-plan-details">Información del paquete</p>
              <ul>
                {plan.packageDetails.map((item) => <li key={item}><CheckIcon aria-hidden="true" />{item}</li>)}
              </ul>
            </div>
            <div className="nl-plan-actions">
              <input
                className="nl-commercial-visually-hidden"
                id={`nl-plan-${plan.id}`}
                name="nl-plan"
                type="radio"
                checked={selected}
                onChange={() => onSelectPlan(plan.id)}
                aria-label={`Comparar ${plan.label}`}
              />
              <label className="nl-commercial-button nl-plan-select" htmlFor={`nl-plan-${plan.id}`}>
                {selected ? <><CheckIcon aria-hidden="true" /> Plan seleccionado</> : "Seleccionar para comparar"}
              </label>
              <a
                className="nl-commercial-button nl-plan-request"
                href={flexible ? "#propuesta" : `#consulta-plan-${plan.id}`}
                onClick={() => onSelectPlan(plan.id)}
              >
                {flexible ? "Solicitar propuesta" : "Elegir plan"} <ArrowRightIcon aria-hidden="true" />
              </a>
            </div>
          </article>
        );
      })}
    </fieldset>
  );
}

type PlanComparisonProps = {
  selectedPlan: PlanId;
  filter: ComparisonFilter;
  onFilter: (filter: ComparisonFilter) => void;
  onSelectPlan: (plan: PlanId) => void;
};

export function PlanComparison({ selectedPlan, filter, onFilter, onSelectPlan }: PlanComparisonProps) {
  return (
    <section className="nl-commercial-section nl-comparison" id="comparar-planes" tabIndex={-1} aria-labelledby="nl-comparison-heading">
      <div className="nl-commercial-container">
        <header className="nl-comparison-heading">
          <div className="nl-commercial-heading">
            <p className="nl-commercial-kicker">Compara con claridad</p>
            <h2 id="nl-comparison-heading">Cada herramienta, frente a frente</h2>
            <p>Explora los módulos y prestaciones. Selecciona una columna para resaltar el paquete que estás evaluando.</p>
          </div>
          <div className="nl-commercial-filters" role="group" aria-label="Filtrar comparador">
            {comparisonFilters.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => onFilter(id)}>{label}</button>
            ))}
          </div>
        </header>
        <div className="nl-comparison-overflow" role="region" aria-labelledby="nl-comparison-heading" tabIndex={0}>
          <table aria-labelledby="nl-comparison-heading">
            <thead>
              <tr>
                <th scope="col">Herramientas y beneficios</th>
                {plans.map((plan) => (
                  <th key={plan.id} scope="col" data-selected={plan.id === selectedPlan}>
                    <button type="button" aria-pressed={plan.id === selectedPlan} onClick={() => onSelectPlan(plan.id)}>
                      {plan.label}
                      <span>{plan.id === selectedPlan ? "● Seleccionado" : "Seleccionar"}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            {getComparisonGroups(filter).map((group) => (
              <tbody key={group.id}>
                {group.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    {plans.map((plan) => {
                      const available = plan.availability[row.id];
                      const requiresQuote = available === undefined && plan.id === "third";
                      return (
                        <td key={plan.id} data-selected={plan.id === selectedPlan}>
                          <span className="nl-comparison-status" data-quote={requiresQuote}>
                            {requiresQuote ? <ArrowUpRightIcon aria-hidden="true" /> : <span aria-hidden="true">○</span>}
                            {available === undefined ? requiresQuote ? "A cotizar" : "Por confirmar" : available ? "Incluido" : "No incluido"}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="nl-comparison-note">○ Por confirmar: inclusión pendiente de validación. ↗ A cotizar: alcance sujeto a propuesta.</p>
      </div>
    </section>
  );
}

function PlansSection() {
  const [billing, setBilling] = useState(initialPlanSelection.billing);
  const [selectedPlan, setSelectedPlan] = useState<PlanId>(initialPlanSelection.plan);
  const [filter, setFilter] = useState(initialPlanSelection.filter);

  return (
    <>
      <section id="planes" tabIndex={-1} className="nl-commercial-section nl-pricing" aria-labelledby="nl-pricing-heading">
        <div className="nl-commercial-container">
          <header className="nl-commercial-heading">
            <p className="nl-commercial-badge">Planes y paquetes</p>
            <h2 id="nl-pricing-heading">Encuentra el plan ideal para hacer crecer <em>tu negocio</em></h2>
            <p>Compara las alternativas de Necto y solicita la configuración que mejor responda a las necesidades de tu operación.</p>
          </header>
          <fieldset className="nl-billing">
            <legend className="nl-commercial-visually-hidden">Periodo de facturación</legend>
            {billingOptions.map(({ id, label }) => (
              <label key={id} data-checked={billing === id}>
                <input className="nl-commercial-visually-hidden" type="radio" name="nl-billing" checked={billing === id} onChange={() => setBilling(id)} />
                {label}
              </label>
            ))}
          </fieldset>
          <p className="nl-billing-note">Los valores, condiciones y disponibilidad deben confirmarse con el equipo de Necto.</p>
          <PlanCards billing={billing} selectedPlan={selectedPlan} onSelectPlan={setSelectedPlan} />
          <aside className="nl-individual-module">
            <span className="nl-proposal-icon"><Square3Stack3DIcon aria-hidden="true" /></span>
            <div>
              <strong>¿Necesitas contratar un módulo individual?</strong>
              <p>Consulta su disponibilidad y las condiciones oficiales directamente con nuestro equipo.</p>
            </div>
            <a href="#propuesta">Consultar disponibilidad <ArrowRightIcon aria-hidden="true" /></a>
          </aside>
          <nav className="nl-pricing-links" aria-label="Explorar planes y propuestas">
            <a href="#comparar-planes">Comparar planes <ArrowDownIcon aria-hidden="true" /></a>
            <a href="#propuesta">Personalizar paquete <ArrowDownIcon aria-hidden="true" /></a>
            <a href="#preguntas-frecuentes">Preguntas frecuentes <ArrowDownIcon aria-hidden="true" /></a>
          </nav>
        </div>
      </section>
      <PlanComparison selectedPlan={selectedPlan} filter={filter} onFilter={setFilter} onSelectPlan={setSelectedPlan} />
    </>
  );
}

const commercialDialogs: Record<string, { title: string; draft: CommercialDraft }> = {
  "#demo": { title: "Solicita una demo", draft: demoDraft },
  ...Object.fromEntries(plans.filter((plan) => plan.id !== "third").map((plan) => [
    `#consulta-plan-${plan.id}`,
    {
      title: `Consulta sobre ${plan.label}`,
      draft: {
        subject: `Consulta sobre ${plan.label} de Necto`,
        body: `Hola, equipo de Necto:\r\n\r\nQuisiera conocer el alcance y las condiciones vigentes de ${plan.label}.\r\n\r\nMi negocio: \r\n\r\nGracias.`,
      },
    },
  ])),
};

const CommercialDialog = observer(function CommercialDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [hash, setHash] = useState("");
  const cookieBannerOpen = cookieConsentStore.bannerOpen;
  const request = Object.hasOwn(commercialDialogs, hash) ? commercialDialogs[hash] : undefined;

  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener("hashchange", updateHash);
    return () => window.removeEventListener("hashchange", updateHash);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (request && dialog && !dialog.open && !cookieBannerOpen) dialog.showModal();
    if (!request && dialog?.open) dialog.close();
  }, [cookieBannerOpen, request]);

  function closeRequest() {
    if (Object.hasOwn(commercialDialogs, window.location.hash)) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    setHash("");
  }

  return (
    <dialog id="demo" className="nl-demo" ref={dialogRef} aria-labelledby="nl-demo-heading" onClose={closeRequest}>
      <button type="button" className="nl-demo-close" aria-label="Cerrar solicitud" onClick={() => dialogRef.current?.close()}>
        <XMarkIcon aria-hidden="true" />
      </button>
      <h2 id="nl-demo-heading">{request?.title ?? "Solicita una demo"}</h2>
      {request && <CommercialRequest key={hash} draft={request.draft} label="Preparar correo" />}
    </dialog>
  );
});

export default function PricingSections() {
  return (
    <>
      <PlansSection />
      <ProposalSection />
      <LandingFaq />
      <CommercialDialog />
    </>
  );
}
