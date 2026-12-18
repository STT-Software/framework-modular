import { landingSteps } from "./landingData";
import "./story-sections.css";

export function ProcessSection() {
  return (
    <section id="como-funciona" className="landing-process landing-container" aria-labelledby="landing-process-title">
      <h2 className="landing-title" id="landing-process-title">Cómo empezar</h2>
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <defs>
          <linearGradient id="guide-indigo" x2="85%" y2="100%">
            <stop stopColor="#877bff" /><stop offset="1" stopColor="#3217cc" />
          </linearGradient>
          <linearGradient id="guide-paper" x2="35%" y2="100%">
            <stop stopColor="#fff" /><stop offset="1" stopColor="#d8e1ff" />
          </linearGradient>
          <linearGradient id="guide-coral" x2="55%" y2="100%">
            <stop stopColor="#ffab65" /><stop offset="1" stopColor="#fc4019" />
          </linearGradient>
        </defs>
      </svg>
      <ol role="list">
        {landingSteps.map(({ title, description, art: Art }, index) => (
          <li key={title}>
            <svg viewBox="0 0 112 92" width="112" height="92" aria-hidden="true"><Art /></svg>
            <div>
              <h3>{index + 1}. {title}</h3>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
