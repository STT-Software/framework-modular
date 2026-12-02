import { useId, type ReactNode } from "react";

interface ConfigProfileCardProps {
  name: string;
  value: string;
  title: string;
  description: string;
  icon: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function ConfigProfileCard({ name, value, title, description, icon, checked, disabled, onSelect }: ConfigProfileCardProps) {
  const descriptionId = useId();
  return (
    <label className="config-profile-card">
      <input className="sr-only" type="radio" name={name} value={value} aria-label={title} aria-describedby={descriptionId} checked={checked} disabled={disabled} onChange={onSelect} />
      <span className="config-profile-icon" aria-hidden="true">{icon}</span>
      <strong>{title}</strong>
      <span className="config-profile-description" id={descriptionId}>{description}</span>
      <span className="config-profile-indicator" aria-hidden="true">✓</span>
    </label>
  );
}
