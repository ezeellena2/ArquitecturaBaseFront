import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { formatDateInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import type { ExternalDatabaseServerCertificate } from "../api/externalDatabases";

interface ServerCertificateFieldProps {
  /** The chosen one if there is one, else the saved one. */
  certificate: ExternalDatabaseServerCertificate | null;
  /** Chosen and different from the saved one: it is marked until saving. */
  isNew: boolean;
  reading: boolean;
  disabled: boolean;
  error?: string;
  onPick: (file: File) => void;
}

/**
 * BE6-A (AB-353): the certificate the SQL Server behind the tunnel presents, uploaded as its administrator exported it. Without
 * one, the dashed zone of the ARCA certificate; with one, who it was issued to, the thumbprint Windows shows and the expiry, with
 * «Cambiar» in the row of the label.
 */
export function ServerCertificateField({ certificate, isNew, reading, disabled, error, onPick }: ServerCertificateFieldProps): ReactNode {
  const { t, i18n } = useTranslation("externalDatabases");
  const { data: user } = useCurrentUser();
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const choose = () => picker.current?.click();
  const label = (key: "choose" | "change") => reading ? t("editor.certificate.reading") : t(`editor.certificate.${key}`);

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file && !disabled && !reading) onPick(file);
  }

  return (
    <>
      <Input ref={picker} type="file" hidden tabIndex={-1} accept=".cer,.crt,.pem" aria-label={t("editor.certificate.file")}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }} />
      <FormField htmlFor={id} label={t("editor.certificate.label")} required help={t("editor.certificate.help")} error={error}
        action={certificate ? (
          <Button type="button" variant="outline" size="sm" disabled={disabled} pending={reading} onClick={choose}>{label("change")}</Button>
        ) : undefined}>
        {certificate ? (
          <div role="group" aria-labelledby={`${id}-label`} data-new={isNew || undefined}
            className={isNew ? "rounded-[var(--radius-control)] ring-2 ring-[var(--color-brand-500)]" : undefined}>
            <DataList items={[
              {
                key: "subject", label: t("editor.certificate.subject"),
                value: <span className="inline-flex flex-wrap items-center gap-2">
                  <span className="font-mono">{certificate.subject}</span>
                  {isNew ? <Badge variant="success">{t("editor.certificate.new")}</Badge> : null}
                </span>,
              },
              { key: "thumbprint", label: t("editor.certificate.thumbprint"), value: <span className="font-mono break-all">{certificate.thumbprint}</span> },
              {
                key: "expires", label: t("editor.certificate.expires"),
                value: <span className="tabular-nums">{formatDateInZone(certificate.notAfterUtc, i18n.language, user?.timeZoneId)}</span>,
              },
            ]} />
          </div>
        ) : (
          <div role="group" aria-labelledby={`${id}-label`}
            onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
            className={"flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-dashed px-4 py-5 text-sm "
              + (dragging ? "border-[var(--color-brand-500)] bg-[var(--color-brand-50)]" : "border-[var(--color-input)]")}>
            <span className="text-[var(--color-content-muted)]">{t("editor.certificate.drop")}</span>
            <Button type="button" variant="outline" disabled={disabled} pending={reading} onClick={choose}>{label("choose")}</Button>
          </div>
        )}
      </FormField>
    </>
  );
}
