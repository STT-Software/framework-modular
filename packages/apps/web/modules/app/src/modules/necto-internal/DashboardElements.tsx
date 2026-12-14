import type { ReactNode } from "react";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import { EnvelopeIcon, LifebuoyIcon } from "@heroicons/react/24/outline";
import { Card } from "@/elements/ui/card";
import { caseLabel, clientStage, clientStages, initials, type Tone } from "./dashboardModel";
import type { ClientSummary, SupportCase } from "./internalApi";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <Card className={`ni-panel p-0 sm:p-0 ${className}`}>{children}</Card>;
}

export function Badge({ children, tone }: { children: ReactNode; tone: Tone }) {
  return <span className={`ni-badge ni-tone-${tone}`}>{children}</span>;
}

export function Avatar({ name }: { name: string }) {
  return <span className="ni-avatar" aria-hidden="true">{initials(name)}</span>;
}

export function StageBadge({ client }: { client: ClientSummary }) {
  const { label, tone } = clientStages[clientStage(client)];
  return <Badge tone={tone}>{label}</Badge>;
}

export function StatusBadge({ item }: { item: SupportCase }) {
  return <Badge tone={item.status === "open" ? "blue" : "green"}>{item.status === "open" ? "En atención" : "Resuelto"}</Badge>;
}

export function IconButton({ label, children, onClick, disabled }: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" className="ni-icon-button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function CaseRow({ item, name, onOpen }: { item: SupportCase; name?: string; onOpen: () => void }) {
  const Icon = item.type === "access" ? EnvelopeIcon : LifebuoyIcon;
  return (
    <li>
      <button type="button" className="ni-list-row ni-case-row" onClick={onOpen}>
        <span className={`ni-row-icon ${item.type === "access" ? "ni-tone-amber" : "ni-tone-purple"}`}><Icon aria-hidden="true" /></span>
        <span className="ni-row-copy"><strong>{item.subject}</strong><small>{caseLabel(item)}{name ? ` · ${name}` : ""}</small></span>
        <StatusBadge item={item} />
        <ChevronRightIcon className="ni-row-arrow" aria-hidden="true" />
      </button>
    </li>
  );
}

export function Empty({ children, title }: { children?: ReactNode; title: string }) {
  return <div className="ni-empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}
