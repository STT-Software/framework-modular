import { useState } from "react";
import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { landingFaqEntries } from "./commercialData";

export function LandingFaq() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <section id="preguntas-frecuentes" className="nl-commercial-section nl-landing-faq" tabIndex={-1} aria-labelledby="nl-faq-heading">
      <div className="nl-commercial-container">
        <header className="nl-commercial-heading">
          <h2 id="nl-faq-heading">Preguntas frecuentes</h2>
        </header>
        <div className="nl-faq-list">
          {landingFaqEntries.map(({ question, answer }, index) => {
            const expanded = open === index;
            const buttonId = `nl-faq-button-${index}`;
            const panelId = `nl-faq-answer-${index}`;
            return (
              <div className="nl-faq-item" key={question} data-expanded={expanded}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpen(expanded ? null : index)}
                  >
                    {question}
                    <span>{expanded ? <MinusIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}</span>
                  </button>
                </h3>
                <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!expanded}><p>{answer}</p></div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
