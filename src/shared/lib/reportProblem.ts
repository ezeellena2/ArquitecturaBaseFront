// «Reportar el problema» (SO60-A, JT60): what an error notice with a code does with it. Soporte registers here while it is
// installed and the person can ask for help, and clears it when that stops, so `shared` does not import the feature, as with
// `supportContext`. Only in this tab's memory.

import type { SupportScreen } from "./supportContext";

/// The error of a notice: its code and where it happened, taken when the notice was created (AB-262), because the notice stays
/// open while the person moves on.
export interface ReportedProblem {
  readonly traceId: string;
  /// The screen of the error, as `currentScreen` named it: «Soporte» when it happened inside Soporte.
  readonly screen: SupportScreen | null;
  /// The address of that screen, with its query, to go back to it.
  readonly returnTo: string | null;
}

/// Opens the request to the support with the code of the notice and where it happened.
export type ProblemReporter = (problem: ReportedProblem) => void;

let reporter: ProblemReporter | null = null;

/// Registers what «Reportar el problema» does. The function it returns clears it, unless another one took its place.
export function registerProblemReporter(report: ProblemReporter): () => void {
  reporter = report;
  return () => {
    if (reporter === report) reporter = null;
  };
}

/// What «Reportar el problema» does; null while nobody registered, and then no notice offers it and the click of one already open
/// does nothing.
export function problemReporter(): ProblemReporter | null {
  return reporter;
}
