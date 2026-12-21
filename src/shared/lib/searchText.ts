/// A text without accents or case, as a search compares it: the options of `Picker` and the icons of a menu (`MenuIconField`).
export function foldSearchText(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();
}
