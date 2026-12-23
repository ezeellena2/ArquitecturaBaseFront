/** DS2-A (2026-11-19): as many chosen names as fit, in the order of the list, and «y N más» for the rest. The first name
 * always goes, even if the field has to cut it. `fits` says whether a text fits in the field; `more` words the rest. `most` is how
 * many names it says at most. */
export function summarizeChoices(labels: readonly string[], fits: (text: string) => boolean, more: (count: number) => string,
  most = labels.length): { names: string; more: string | null } {
  for (let count = most; count > 1; count--) {
    const names = labels.slice(0, count).join(", "), rest = labels.length - count;
    const suffix = rest > 0 ? more(rest) : null;
    if (fits(suffix ? `${names} ${suffix}` : names)) return { names, more: suffix };
  }
  return { names: labels[0] ?? "", more: labels.length > 1 ? more(labels.length - 1) : null };
}

/**
 * How many names the filters of a listing say at most (AB-447), so that what is chosen takes the same room with five options as with
 * fifty: up to three they are all said, and with more, the first two and «y N más». On the phone, up to two and then the first.
 */
export const shortMost = (count: number, narrow = false) => count <= (narrow ? 2 : 3) ? count : narrow ? 1 : 2;

/** What is chosen in a filter, in its short form: «Compras, Consulta y 3 más». */
export function shortChoices(labels: readonly string[], more: (count: number) => string, narrow = false): string {
  const short = summarizeChoices(labels, () => true, more, shortMost(labels.length, narrow));
  return short.more ? `${short.names} ${short.more}` : short.names;
}
