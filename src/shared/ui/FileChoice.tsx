import type { ReactNode } from "react";
import type { FileChoice, RejectedFile } from "@/shared/hooks/useFileChoice";
import { Button } from "./button";
import { DisabledReason } from "./DisabledReason";
import { IconButton } from "./IconButton";
import { CloseIcon } from "./icons";
import { PrivateImage } from "./PrivateImage";

/// The chosen images, each in its thumbnail with its ×: removing one does not ask, because nothing goes up before sending.
/// `children` goes at the end of the same row (another way to add). As the control of a `FormField` it is a group named by
/// its label, which receives the error.
export function ImageThumbnails({ choice, removeLabel, children, id, "aria-describedby": describedBy }: {
  choice: FileChoice;
  removeLabel: (name: string) => string;
  children?: ReactNode;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}): ReactNode {
  return (
    <div id={id} role={id ? "group" : undefined} aria-labelledby={id ? id + "-label" : undefined} aria-describedby={describedBy}
      className="flex flex-wrap items-start gap-2">
      {choice.files.map((file, index) => (
        <figure key={file.name + index} className="relative flex w-24 flex-col gap-1">
          <PrivateImage blob={file} alt={file.name} className="aspect-square w-24 rounded-[var(--radius-control)] border border-[var(--color-border)] object-cover" />
          <span className="absolute top-1 right-1">
            <IconButton variant="destructive-outline" size="icon-sm" label={removeLabel(file.name)} disabled={choice.disabled} onClick={() => choice.remove(index)}>
              <CloseIcon className="size-3.5" />
            </IconButton>
          </span>
          <figcaption className="truncate text-xs text-[var(--color-content-muted)]">{file.name}</figcaption>
        </figure>
      ))}
      {children}
    </div>
  );
}

/// «Adjuntar»: opens the picker. With no room left it stays off with its reason on the same button (MA1-A); while the whole
/// field is off (sending), it is simply off.
export function AttachButton({ choice, label, fullReason, size = "sm" }: {
  choice: FileChoice;
  label: string;
  fullReason: string;
  /// `touch` on the phone (44 px).
  size?: "sm" | "touch";
}): ReactNode {
  if (choice.full && !choice.disabled) {
    return <DisabledReason reason={fullReason}><Button type="button" variant="outline" size={size} disabled>{label}</Button></DisabledReason>;
  }
  return <Button type="button" variant="outline" size={size} disabled={choice.disabled} onClick={choice.open}>{label}</Button>;
}

/// What the last choice rejected (the type, the size, one too many), under the field, one line each.
export function FileProblems({ choice, text }: { choice: FileChoice; text: (file: RejectedFile) => string }): ReactNode {
  return choice.problems.length ? (
    <ul className="flex flex-col gap-1 text-sm text-[var(--color-danger-700)]" aria-live="polite">
      {choice.problems.map((item, index) => <li key={index}>{text(item)}</li>)}
    </ul>
  ) : null;
}
