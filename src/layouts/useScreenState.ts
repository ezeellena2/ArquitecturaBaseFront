import { useState, type Dispatch, type SetStateAction } from "react";
import { useLocation } from "react-router";

/// The state of what the shell opens over a screen: its dialogs and the drawer. The shell stays mounted between routes, so what
/// it opened would stay over the next screen, like «Nueva carpeta» over «Nuevo pedido» when «Reportar el problema» opens it
/// from the notice of an error of the dialog (AB-264). It goes back to `closed` when the path changes, in the render of the new
/// screen, like the panel of the menu follows the route: going back does not bring it back, and what was written in a dialog
/// is lost, because the person chose to go elsewhere.
export function useScreenState<T>(closed: T): [T, Dispatch<SetStateAction<T>>] {
  const { pathname } = useLocation();
  const [value, setValue] = useState(closed);
  const [screen, setScreen] = useState(pathname);
  if (screen !== pathname) {
    setScreen(pathname);
    setValue(closed);
  }
  return [value, setValue];
}
