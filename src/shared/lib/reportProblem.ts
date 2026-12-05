// «Reportar el problema» (SO60-A, JT60): what an error notice with a code does with it. Soporte registers here while it is
// installed and the person can ask for help, and clears it when that stops, so `shared` does not import the feature, as with
// `supportContext`. Only in this tab's memory.

/// Opens the request to the support with the code of the notice.
export type ProblemReporter = (traceId: string) => void;

let reporter: ProblemReporter | null = null;

/// Registers what «Reportar el problema» does. The function it returns clears it, unless another one took its place.
export function registerProblemReporter(report: ProblemReporter): () => void {
  reporter = report;
  return () => {
    if (reporter === report) reporter = null;
  };
}

/// What «Reportar el problema» does; null while nobody registered, and then no notice offers it.
export function problemReporter(): ProblemReporter | null {
  return reporter;
}
