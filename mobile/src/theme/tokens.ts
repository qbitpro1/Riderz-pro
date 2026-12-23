/**
 * Riderzpro's look, in one place. The colours are the website's own (src/app/globals.css there), so the
 * two always match. Screens never write a colour or a font size themselves; they take it from here.
 */
export type Colors = {
  /** Screen background. */
  bg: string;
  /** Cards and sheets. */
  surface: string;
  /** Something on top of a card: a pressed row, a placeholder, a stepper. */
  raised: string;
  /** Borders and dividers. */
  line: string;
  text: string;
  /** Details next to the main text. Still easy to read. */
  muted: string;
  /** Hints and struck-out prices. */
  dim: string;
  /** The strongest button: white on dark, black on light, as on the website. */
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  gold: string;
  danger: string;
  /** "Fits your car" and savings. */
  good: string;
  goodBg: string;
  /** Behind an open sheet. */
  scrim: string;
};

export const dark: Colors = {
  bg: "#050607",
  surface: "#101317",
  raised: "#212730",
  line: "#22262B",
  text: "#F4F5F6",
  muted: "#9AA1AA",
  dim: "#7D858F",
  primary: "#F4F5F6",
  onPrimary: "#050607",
  accent: "#FF4D4D",
  onAccent: "#1C0606",
  gold: "#D9A760",
  danger: "#FF5C5C",
  good: "#9BE3B5",
  goodBg: "#173D27",
  scrim: "rgba(0,0,0,0.6)",
};

export const light: Colors = {
  bg: "#FFFFFF",
  surface: "#F5F6F8",
  raised: "#E6E9EE",
  line: "#DFE3E8",
  text: "#0A0C0F",
  muted: "#262B31",
  dim: "#4A525C",
  primary: "#0A0C0F",
  onPrimary: "#FFFFFF",
  accent: "#C81E1E",
  onAccent: "#FFFFFF",
  gold: "#8A5A12",
  danger: "#9F1239",
  good: "#1E6B3C",
  goodBg: "#E7F4EC",
  scrim: "rgba(10,12,15,0.45)",
};

/** Steps of 4. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, huge: 48 } as const;
export const radius = { sm: 6, md: 10, lg: 16, round: 999 } as const;

/** Smallest comfortable touch area (Apple asks for 44, Android for 48). */
export const TOUCH = 48;
/** Smaller things that sit close together: chips, a card's button. Never less than this. */
export const TOUCH_MIN = 44;
/** How far text follows the phone's text size. Larger than this, a word no longer fits a small phone. */
export const MAX_TEXT = 1.6;

export const font = {
  heading: "Archivo_800ExtraBold",
  label: "Archivo_700Bold",
  body: "Inter_400Regular",
  strong: "Inter_600SemiBold",
} as const;

export const type = {
  display: { fontFamily: font.heading, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 },
  title: { fontFamily: font.heading, fontSize: 22, lineHeight: 27, letterSpacing: -0.4 },
  heading: { fontFamily: font.label, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22 },
  strong: { fontFamily: font.strong, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: font.body, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: font.strong, fontSize: 13, lineHeight: 18 },
  tiny: { fontFamily: font.strong, fontSize: 11, lineHeight: 15 },
  button: { fontFamily: font.label, fontSize: 15, lineHeight: 20, letterSpacing: 0.2 },
} as const;
export type TypeName = keyof typeof type;

/** Milliseconds. Springs are used for sheets and the cart bar. */
export const motion = { fast: 120, normal: 200, slow: 280, press: 0.97 } as const;
