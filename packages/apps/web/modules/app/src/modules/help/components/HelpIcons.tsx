import type { HelpCategoryIconName } from "../data/helpContent";

export function WhatsAppMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 11.7a8.5 8.5 0 0 1-12.5 7.5L4 20.5l1.3-3.9a8.5 8.5 0 1 1 15.2-4.9Z" />
      <path d="M9.6 9.2c.2-.4.5-.5.8-.4l1 .4c.3.1.4.4.3.7l-.4.9c.6 1 1.4 1.8 2.4 2.4l.9-.4c.3-.1.6 0 .7.3l.4 1c.1.3 0 .6-.4.8-.9.5-2.1.4-3.4-.3a9.2 9.2 0 0 1-3-3c-.7-1.3-.8-2.5-.3-3.4Z" />
    </svg>
  );
}

export function BookMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 6.5h6a2.5 2.5 0 0 1 2.5 2.5v10a2 2 0 0 0-2-2h-6.5V6.5Z" />
      <path d="M19.5 6.5h-6A2.5 2.5 0 0 0 11 9v10a2 2 0 0 1 2-2h6.5V6.5Z" />
    </svg>
  );
}

export function SearchMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

export function ChevronMonolineIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="help-chevron"
      data-open={open ? "true" : "false"}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function LinkCopyMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.4 1.4" />
      <path d="M14 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.4-1.4" />
    </svg>
  );
}

export function CheckMonolineIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5.5 12.5 4.2 4.2L18.5 7.5" />
    </svg>
  );
}

export function CategoryMonolineIcon({ name }: { name: HelpCategoryIconName }) {
  switch (name) {
    case "account":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5.5 19.5c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" />
        </svg>
      );
    case "business":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 20h16M6 20V7.5L12 4l6 3.5V20M9.5 11.5h1m3 0h1m-5 3.5h1m3 0h1" />
        </svg>
      );
    case "access":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="5" y="11" width="14" height="9" rx="2.5" />
          <path d="M8.5 11V8a3.5 3.5 0 1 1 7 0v3M12 14.5v2" />
        </svg>
      );
    case "orders":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4.5 8.5 12 4.5l7.5 4v7L12 19.5l-7.5-4v-7Z" />
          <path d="M4.5 8.5 12 12.5l7.5-4M12 12.5v7" />
        </svg>
      );
    case "queues":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 8v4l2.8 1.8" />
        </svg>
      );
    case "legal":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 4.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V6A1.5 1.5 0 0 1 7.5 4.5Z" />
          <path d="M14 4.5V9h4M9.5 13h5M9.5 16h3.5" />
        </svg>
      );
  }
}
