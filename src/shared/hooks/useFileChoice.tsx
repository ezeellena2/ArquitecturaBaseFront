import { useRef, useState, type ClipboardEvent, type DragEvent, type ReactElement } from "react";
import { Input } from "@/shared/ui/input";

/// Why a file did not enter: it is not of the accepted types, it weighs more than the limit or no more fit.
export type FileProblem = "type" | "size" | "count";

export interface RejectedFile {
  readonly name: string;
  readonly size: number;
  readonly problem: FileProblem;
}

export interface FileChoiceOptions {
  files: readonly File[];
  onChange: (files: File[]) => void;
  /// The MIME types the field takes: the picker offers them and a pasted or dropped file of another type is rejected.
  accept: readonly string[];
  /// What one file may weigh, in bytes.
  maxBytes: number;
  /// How many fit. Whoever also counts files that are not chosen here (those a correction keeps) subtracts them.
  maxFiles: number;
  disabled?: boolean;
}

export interface FileChoice {
  readonly files: readonly File[];
  readonly disabled: boolean;
  /// No more fit.
  readonly full: boolean;
  /// A file is being dragged over the zone.
  readonly dragging: boolean;
  /// What the last choice rejected and why; removing a file forgets it.
  readonly problems: readonly RejectedFile[];
  /// The hidden picker: it goes once inside the zone.
  readonly input: ReactElement;
  /// Drop and paste, for the element that receives them.
  readonly zone: {
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: () => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
    onPaste: (event: ClipboardEvent<HTMLElement>) => void;
  };
  /// Opens the picker.
  open: () => void;
  add: (candidates: readonly File[]) => void;
  remove: (index: number) => void;
  clearProblems: () => void;
}

/// Who chooses the files of a field that travel with a send (the captures of a request, the photos of an entry): the
/// picker, paste and drop, and the check of type, size and count before anything goes up. The server checks the content
/// again. It keeps only what the last choice rejected; the files are the owner's (`files` and `onChange`).
export function useFileChoice({ files, onChange, accept, maxBytes, maxFiles, disabled = false }: FileChoiceOptions): FileChoice {
  const picker = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<RejectedFile[]>([]);
  const [dragging, setDragging] = useState(false);

  function add(candidates: readonly File[]) {
    const accepted = [...files];
    const rejected: RejectedFile[] = [];
    for (const file of candidates) {
      const problem: FileProblem | null = !accept.includes(file.type) ? "type" : file.size > maxBytes ? "size" : accepted.length >= maxFiles ? "count" : null;
      if (problem) rejected.push({ name: file.name, size: file.size, problem });
      else accepted.push(file);
    }
    setProblems(rejected);
    if (accepted.length !== files.length) onChange(accepted);
  }

  const input = <Input ref={picker} type="file" hidden tabIndex={-1} accept={accept.join(",")} multiple={maxFiles - files.length > 1}
    onChange={event => { add([...(event.target.files ?? [])]); event.target.value = ""; }}/>;

  return {
    files,
    disabled,
    full: files.length >= maxFiles,
    dragging,
    problems,
    input,
    zone: {
      onDragOver: event => { event.preventDefault(); setDragging(true); },
      onDragLeave: () => setDragging(false),
      onDrop: event => { event.preventDefault(); setDragging(false); if (!disabled) add([...event.dataTransfer.files]); },
      onPaste: event => { const pasted = [...event.clipboardData.files]; if (pasted.length && !disabled) { event.preventDefault(); add(pasted); } },
    },
    open: () => picker.current?.click(),
    add,
    remove: index => { setProblems([]); onChange(files.filter((_, position) => position !== index)); },
    clearProblems: () => setProblems([]),
  };
}
