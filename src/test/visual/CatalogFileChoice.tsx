import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { AttachButton, FileProblems, ImageThumbnails } from "@/shared/ui/FileChoice";
import { FormField } from "@/shared/ui/FormField";
import { Surface } from "@/shared/ui/Surface";

async function capture(name: string, color: string): Promise<File> {
  const canvas = new OffscreenCanvas(160, 120);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#dfe8d9"; context.fillRect(0, 0, 160, 120);
  context.fillStyle = color; context.fillRect(30, 25, 100, 70);
  return new File([await canvas.convertToBlob({ type: "image/png" })], name, { type: "image/png" });
}

interface Copy { label: string; attach: string; full: string; remove: (name: string) => string; problem: (file: RejectedFile) => string }

function Captures({ copy, initial, rejected, touch = false }: { copy: Copy; initial: File[]; rejected?: File; touch?: boolean }) {
  const [files, setFiles] = useState(initial);
  const choice = useFileChoice({ files, onChange: setFiles, accept: ["image/png", "image/jpeg"], maxBytes: 5 * 1024 * 1024, maxFiles: 3 });
  // What a choice rejects, said under the field, as after choosing a file of another type: once, when it shows.
  const chosen = useRef(false);
  useEffect(() => { if (rejected && !chosen.current) { chosen.current = true; choice.add([rejected]); } });
  return <div className="flex flex-col gap-1.5" {...choice.zone}>
    {choice.input}
    <FormField label={copy.label} action={<AttachButton choice={choice} label={copy.attach} fullReason={copy.full} size={touch ? "touch" : "sm"} />}>
      <ImageThumbnails choice={choice} removeLabel={copy.remove} />
    </FormField>
    <FileProblems choice={choice} text={copy.problem} />
  </div>;
}

// AB-162: the images that travel with a send (the captures of a request, the photos of an entry): «Adjuntar» in the row of
// the label, each image in its thumbnail with its ×, what a choice rejected under the field and the limit with its reason.
export function CatalogFileChoice() {
  const english = useTranslation().i18n.language === "en";
  const [images, setImages] = useState<File[] | null>(null);
  useEffect(() => {
    void Promise.all([capture("pantalla-1.png", "#285a3d"), capture("pantalla-2.png", "#7a5c2e"), capture("pantalla-3.png", "#24352b")]).then(setImages);
  }, []);
  const copy: Copy = english
    ? { label: "Captures", attach: "Attach", full: "You reached the maximum of 3 captures.", remove: name => "Remove " + name,
      problem: ({ name, problem }) => problem === "type" ? name + " is not a PNG or JPG image." : problem === "size" ? name + " weighs more than 5 MB." : name + " does not fit: the maximum is 3." }
    : { label: "Capturas", attach: "Adjuntar", full: "Llegaste al máximo de 3 capturas.", remove: name => "Quitar " + name,
      problem: ({ name, problem }) => problem === "type" ? name + " no es una imagen PNG o JPG." : problem === "size" ? name + " pesa más de 5 MB." : name + " no entra: el máximo es 3." };
  return <Surface title={english ? "Images to send" : "Imágenes para enviar"} padded>
    {images ? <div className="grid gap-6 md:grid-cols-3">
      <Captures copy={copy} initial={images.slice(0, 2)} rejected={new File(["notes"], english ? "notes.txt" : "notas.txt", { type: "text/plain" })} />
      <Captures copy={copy} initial={images} />
      <Captures copy={copy} initial={[]} touch />
    </div> : null}
  </Surface>;
}
