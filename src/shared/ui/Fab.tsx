
import type { Ref } from "react";
import { Button } from "./button";
import { PlusIcon } from "./icons";

export function Fab({ label, onClick, ref }: { label: string; onClick: () => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <Button ref={ref} type="button" data-slot="fab" aria-label={label} onClick={onClick}
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 size-14 rounded-full p-0 shadow-md sm:hidden">
      <PlusIcon className="size-6" />
    </Button>
  );
}
