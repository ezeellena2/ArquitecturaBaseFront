import { administrativeName } from "../editorModel";
import type { FormCulture } from "../model";

export function CatalogQuestionName({ name, culture }: { name: Readonly<Record<string, string>> | undefined; culture: FormCulture }) {
  const label = administrativeName(name, culture);
  return label ? <span>{" · "}{label}</span> : null;
}
