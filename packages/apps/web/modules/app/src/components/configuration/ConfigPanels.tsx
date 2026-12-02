import type { ReactNode } from "react";
import { BrandCardDecor } from "./BrandBackdrop";
import "./configuration-panels.css";

export function ConfigPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`config-panel ${className}`}>
      <BrandCardDecor />
      {children}
    </section>
  );
}

export function ConfigIdentity({ name, caption, symbol, action }: {
  name: string;
  caption: string;
  symbol: ReactNode;
  action?: ReactNode;
}) {
  return (
    <ConfigPanel className="config-identity">
      {symbol}
      <div className="config-identity-copy">
        <span className="config-panel-eyebrow">{caption}</span>
        <h2>{name}</h2>
      </div>
      {action && <div className="config-identity-action">{action}</div>}
    </ConfigPanel>
  );
}

export function ConfigStats({ items }: { items: ReadonlyArray<readonly [number, string]> }) {
  return (
    <dl className="config-stats">
      {items.map(([count, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ConfigFacts({ items, className = "" }: {
  items: ReadonlyArray<readonly [string, ReactNode]>;
  className?: string;
}) {
  return (
    <dl className={`config-facts ${className}`}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ConfigPanelHeading({ title, description, action }: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="config-panel-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
