export const cardTintPalette = [
  "#ffe1e8",
  "#ffe7cf",
  "#fff0b5",
  "#e7f6c4",
  "#d8f4e2",
  "#d4f1f1",
  "#dbeaff",
  "#dfe3ff",
  "#ebe0ff",
  "#f6dcf0",
  "#f9e4dc",
  "#e5f3df",
];

export function deterministicCardTint(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return cardTintPalette[hash % cardTintPalette.length];
}

export function randomCardTint(exclude?: string) {
  const choices = exclude ? cardTintPalette.filter((color) => color !== exclude) : cardTintPalette;
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return choices[bytes[0] % choices.length];
}
