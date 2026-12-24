import { AssistantRuntimeProvider, useExternalStoreRuntime, type ThreadMessageLike } from "@assistant-ui/react";
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TooltipProvider } from "../tooltip";
import { AssistantComposer } from "./AssistantComposer";

const messages: ThreadMessageLike[] = [];
const onNew = () => Promise.resolve();

function Composer({ disabled }: { disabled: boolean }) {
  const runtime = useExternalStoreRuntime({ messages, convertMessage: (message: ThreadMessageLike) => message, onNew });
  return <TooltipProvider><AssistantRuntimeProvider runtime={runtime}>
    <AssistantComposer label="Tu pregunta" hint="Ctrl+Enter envía" placeholder="Escribí" sendLabel="Enviar" value="" onValueChange={vi.fn()} disabled={disabled} />
  </AssistantRuntimeProvider></TooltipProvider>;
}

/// A browser drops the focus of a field that turns off; jsdom keeps it, so a control that comes and goes takes it to the page.
const turnOff = (rerender: (ui: React.ReactNode) => void) => {
  rerender(<Composer disabled />);
  const passing = document.body.appendChild(document.createElement("button"));
  passing.focus();
  passing.remove();
};

it("gives the focus back to the text once the question sent with the keyboard was answered (AB-408)", () => {
  const { rerender } = render(<Composer disabled={false} />);
  act(() => screen.getByRole("textbox").focus());
  turnOff(rerender);
  expect(document.body).toHaveFocus();
  rerender(<Composer disabled={false} />);
  expect(screen.getByRole("textbox")).toHaveFocus();
});

it("leaves the focus alone when the text did not have it", () => {
  const { rerender } = render(<Composer disabled={false} />);
  turnOff(rerender);
  rerender(<Composer disabled={false} />);
  expect(document.body).toHaveFocus();
});
