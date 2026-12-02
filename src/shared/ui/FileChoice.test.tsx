import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { AttachButton, FileProblems, ImageThumbnails } from "./FileChoice";
import { FormField } from "./FormField";

const image = (name: string, type = "image/png", size = 2048) => {
  const file = new File(["image"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};

const problemText = ({ name, problem }: RejectedFile) =>
  problem === "type" ? name + " no es una imagen PNG o JPG." : problem === "size" ? name + " pesa más de 1 MB." : name + " no entra: el máximo es 3.";

/// The captures of a request, as a consumer composes them: «Adjuntar» in the row of the label, the thumbnails as the control
/// of the field and what was rejected under it; drop and paste anywhere in the field.
function Captures({ initial = [], maxFiles = 3, disabled = false }: { initial?: File[]; maxFiles?: number; disabled?: boolean }) {
  const [files, setFiles] = useState<File[]>(initial);
  const choice = useFileChoice({ files, onChange: setFiles, accept: ["image/png", "image/jpeg"], maxBytes: 1024 * 1024, maxFiles, disabled });
  return <div {...choice.zone}>
    {choice.input}
    <FormField label="Capturas" action={<AttachButton choice={choice} label="Adjuntar" fullReason="Llegaste al máximo de 3 capturas." />}>
      <ImageThumbnails choice={choice} removeLabel={name => "Quitar " + name} />
    </FormField>
    <FileProblems choice={choice} text={problemText} />
  </div>;
}

const field = () => screen.getByRole("group", { name: "Capturas" });
const picker = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[type="file"]')!;

// jsdom has no object URLs: each image gets one named after it, so the test sees which one is let go.
beforeEach(() => {
  vi.spyOn(URL, "createObjectURL").mockImplementation(blob => "blob:" + (blob as File).name);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("FileChoice", () => {
  it("shows each chosen image in a thumbnail with its ×", () => {
    renderWithProviders(<Captures initial={[image("pantalla.png"), image("error.jpg", "image/jpeg")]} />);
    expect(within(field()).getByRole("img", { name: "pantalla.png" })).toBeVisible();
    expect(within(field()).getByRole("img", { name: "error.jpg" })).toBeVisible();
    expect(within(field()).getByRole("button", { name: "Quitar pantalla.png" })).toBeVisible();
    expect(within(field()).getByRole("button", { name: "Quitar error.jpg" })).toBeVisible();
  });

  it("removes one without asking, since nothing goes up before sending", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Captures initial={[image("pantalla.png"), image("error.jpg", "image/jpeg")]} />);
    await user.click(screen.getByRole("button", { name: "Quitar pantalla.png" }));
    expect(screen.queryByRole("img", { name: "pantalla.png" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "error.jpg" })).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The thumbnail lets its image go with it.
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:pantalla.png");
  });

  it("opens the picker of the accepted types with «Adjuntar» and adds what is chosen", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<Captures />);
    const input = picker(container);
    expect(input).toHaveAttribute("accept", "image/png,image/jpeg");
    expect(input).toHaveAttribute("multiple");
    const opened = vi.spyOn(input, "click");
    await user.click(screen.getByRole("button", { name: "Adjuntar" }));
    expect(opened).toHaveBeenCalledOnce();
    await user.upload(input, image("pantalla.png"));
    expect(within(field()).getByRole("img", { name: "pantalla.png" })).toBeVisible();
  });

  it("adds a pasted image and a dropped one", () => {
    renderWithProviders(<Captures />);
    fireEvent.paste(screen.getByRole("button", { name: "Adjuntar" }), { clipboardData: { files: [image("pegada.png")] } });
    expect(within(field()).getByRole("img", { name: "pegada.png" })).toBeVisible();
    fireEvent.drop(field(), { dataTransfer: { files: [image("soltada.jpg", "image/jpeg")] } });
    expect(within(field()).getByRole("img", { name: "soltada.jpg" })).toBeVisible();
  });

  it("rejects another type, a heavy one and one too many, and says it under the field", () => {
    renderWithProviders(<Captures initial={[image("primera.png")]} maxFiles={2} />);
    fireEvent.drop(field(), { dataTransfer: { files: [image("notas.txt", "text/plain"), image("grande.png", "image/png", 2 * 1024 * 1024),
      image("segunda.png"), image("tercera.png")] } });
    expect(within(field()).getAllByRole("img").map(img => img.getAttribute("alt"))).toEqual(["primera.png", "segunda.png"]);
    const problems = screen.getByRole("list");
    expect(within(problems).getAllByRole("listitem").map(item => item.textContent)).toEqual(["notas.txt no es una imagen PNG o JPG.",
      "grande.png pesa más de 1 MB.", "tercera.png no entra: el máximo es 3."]);
    expect(field().compareDocumentPosition(problems) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("forgets what was rejected when an image is removed", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Captures initial={[image("primera.png")]} />);
    fireEvent.drop(field(), { dataTransfer: { files: [image("notas.txt", "text/plain")] } });
    expect(screen.getByText("notas.txt no es una imagen PNG o JPG.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Quitar primera.png" }));
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("with the limit reached leaves «Adjuntar» off with its reason and does not open the picker", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<Captures initial={[image("1.png"), image("2.png"), image("3.png")]} />);
    const attach = screen.getByRole("button", { name: "Adjuntar" });
    expect(attach).toHaveAttribute("aria-disabled", "true");
    expect(attach).toHaveAccessibleDescription("Llegaste al máximo de 3 capturas.");
    const opened = vi.spyOn(picker(container), "click");
    await user.click(attach);
    expect(opened).not.toHaveBeenCalled();
  });

  it("chooses one at a time when only one more fits", () => {
    const { container } = renderWithProviders(<Captures initial={[image("1.png"), image("2.png")]} />);
    expect(picker(container)).not.toHaveAttribute("multiple");
  });

  it("takes nothing while the field is off", () => {
    renderWithProviders(<Captures initial={[image("primera.png")]} disabled />);
    expect(screen.getByRole("button", { name: "Adjuntar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Quitar primera.png" })).toBeDisabled();
    fireEvent.drop(field(), { dataTransfer: { files: [image("soltada.png")] } });
    fireEvent.paste(field(), { clipboardData: { files: [image("pegada.png")] } });
    expect(within(field()).getAllByRole("img")).toHaveLength(1);
  });
});
