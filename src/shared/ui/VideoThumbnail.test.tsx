import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { VideoThumbnail } from "./FileChoice";

describe("VideoThumbnail", () => {
  beforeEach(() => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:video");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a 16:9 thumbnail with duration, name, progress bar and remove button", async () => {
    const onRemove = vi.fn();
    const blob = new File(["video"], "Grabación de la pantalla.webm", { type: "video/webm" });

    const view = renderWithProviders(
      <VideoThumbnail
        blob={blob}
        name="Grabación de la pantalla"
        durationSeconds={92}
        progress={0.45}
        progressLabel="Subiendo el video"
        removeLabel="Quitar Grabación de la pantalla"
        onRemove={onRemove}
      />,
    );

    expect(screen.getByText("Grabación de la pantalla")).toBeInTheDocument();
    expect(screen.getByText("1:32")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Subiendo el video" })).toHaveAttribute("aria-valuenow", "45");

    await userEvent.click(screen.getByRole("button", { name: "Quitar Grabación de la pantalla" }));
    expect(onRemove).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:video");
  });

  it("reads the duration from loadedmetadata when durationSeconds is not given", () => {
    const blob = new File(["video"], "IMG_4521.MOV", { type: "video/quicktime" });
    const { container } = renderWithProviders(<VideoThumbnail blob={blob} name="IMG_4521.MOV" />);
    const video = container.querySelector("video")!;
    Object.defineProperty(video, "duration", { configurable: true, value: 48.2 });
    fireEvent.loadedMetadata(video);

    expect(screen.getByText("0:48")).toBeInTheDocument();
  });
});
