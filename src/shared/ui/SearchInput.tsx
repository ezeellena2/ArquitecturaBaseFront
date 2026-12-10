import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { SearchIcon } from "./icons";
import { Input } from "./input";

/// Búsqueda con espera: no dispara una consulta por cada tecla.
export function SearchInput({
  value,
  onChange,
  delay = 300,
  label,
  maxLength,
  withIcon = false,
  size = "default",
}: {
  value: string;
  onChange: (value: string) => void;
  delay?: number;
  label?: string;
  maxLength?: number;
  withIcon?: boolean;
  size?: "default" | "touch";
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);

  // El valor externo cambió (por ejemplo, se limpiaron los filtros): se ajusta durante el render, no en un
  // efecto aparte, para no disparar un segundo render innecesario.
  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(value);
  }

  useEffect(() => {
    if (draft === value) {
      return;
    }

    const timer = setTimeout(() => onChange(draft), delay);

    return () => clearTimeout(timer);
  }, [draft, delay, onChange, value]);

  const input = (
    <Input
      maxLength={maxLength}
      type="search"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      aria-label={label ?? t("actions.search")}
      placeholder={label ?? t("actions.search")}
      className={cn(withIcon && "pl-8", size === "touch" && "min-h-11")}
    />
  );
  return withIcon ? (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-3.5 text-[var(--color-content-muted)]" />
      {input}
    </div>
  ) : input;
}
