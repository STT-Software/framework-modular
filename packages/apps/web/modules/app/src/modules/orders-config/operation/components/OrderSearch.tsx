import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useRef } from "react";
import { Button } from "@/elements/ui/button";

interface Props {
  value: string;
  onChange: (query: string) => void;
  onSubmit?: (query: string) => void;
}

export function OrderSearch({ value, onChange, onSubmit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  function clear() {
    onChange("");
    input.current?.focus();
  }
  return (
    <form role="search" className="flex min-w-0 flex-wrap items-center gap-2"
      onSubmit={event => {
        event.preventDefault();
        if (value.trim()) onSubmit?.(value.trim());
      }}>
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-white pl-3 pr-1 focus-within:ring-2 focus-within:ring-brand-500 dark:border-gray-700 dark:bg-gray-900">
        <MagnifyingGlassIcon className="size-5 shrink-0 text-gray-500 dark:text-gray-400" />
        <input ref={input} type="text" autoComplete="off" maxLength={120} value={value}
          placeholder="Buscar cliente, código, guía…"
          aria-label="Buscar pedidos en todos los estados"
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-ink-body outline-none placeholder:text-sm sm:text-sm dark:text-white"
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => { if (event.key === "Escape") clear(); }} />
        {value && (
          <button type="button" aria-label="Borrar búsqueda" onClick={clear}
            className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800">
            <XMarkIcon className="size-5" />
          </button>
        )}
      </div>
      {onSubmit && <Button type="submit" variant="outline" size="sm" disabled={!value.trim()}>Buscar</Button>}
    </form>
  );
}
