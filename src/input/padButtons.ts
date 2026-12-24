/**
 * The one table of controller buttons. The input layer reads the button numbers
 * from it and the hint bar reads the symbols, so the two cannot disagree.
 */
export type PadStyle = "playstation" | "xbox" | "nintendo";
export type PadButtonAction = "confirm" | "back" | "search" | "save" | "tabPrev" | "tabNext" | "menu" | "up" | "down" | "left" | "right";

interface PadButton {
  /** Button number in the browser's standard mapping. */
  index: number;
  action: PadButtonAction;
  glyph?: Record<PadStyle, string>;
}

export const PAD_BUTTONS: readonly PadButton[] = [
  { index: 0, action: "confirm", glyph: { playstation: "✕", xbox: "A", nintendo: "B" } },
  { index: 1, action: "back", glyph: { playstation: "○", xbox: "B", nintendo: "A" } },
  { index: 2, action: "search", glyph: { playstation: "▢", xbox: "X", nintendo: "Y" } },
  { index: 3, action: "save", glyph: { playstation: "△", xbox: "Y", nintendo: "X" } },
  { index: 4, action: "tabPrev", glyph: { playstation: "L1", xbox: "LB", nintendo: "L" } },
  { index: 5, action: "tabNext", glyph: { playstation: "R1", xbox: "RB", nintendo: "R" } },
  { index: 9, action: "menu" },
  { index: 12, action: "up" },
  { index: 13, action: "down" },
  { index: 14, action: "left" },
  { index: 15, action: "right" },
];

export function padGlyph(action: PadButtonAction, style: PadStyle): string {
  return PAD_BUTTONS.find((button) => button.action === action)?.glyph?.[style] ?? "";
}

/** Browsers describe a controller by name and vendor number; unknown ones usually follow Xbox. */
export function padStyleFromId(id: string): PadStyle {
  if (/xinput|xbox|045e/iu.test(id)) return "xbox";
  if (/054c|playstation|dualsense|dualshock|^wireless controller/iu.test(id)) return "playstation";
  if (/057e|nintendo|switch|joy-con/iu.test(id)) return "nintendo";
  return "xbox";
}
