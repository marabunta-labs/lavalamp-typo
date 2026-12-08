/**
 * The page in Spanish and in English.
 *
 * The language is the one the visitor picked last time, or else the browser's: Spanish for
 * any "es-…", English for anything else. The page is prerendered in Spanish, so a browser in
 * another language switches to English as soon as the page has loaded.
 */

import type { LampMode, ShapeId } from "./lamp";

export type Lang = "es" | "en";
export const LANGS: Lang[] = ["es", "en"];
/** Each language's own name for itself. */
export const LANG_NAMES: Record<Lang, string> = { es: "Español", en: "English" };

export type FontKey = "bubble" | "balloon" | "rounded";
export type PresetKey = "classic" | "ocean" | "lime" | "bubblegum" | "ice";

export interface GifInfo {
  width: number;
  height: number;
  frames: number;
  seconds: number;
  mb: number;
}

export interface Strings {
  /** The title of the browser tab. */
  title: string;
  /** What the page is, under the name in the header. */
  tagline: string;
  /** The link under the header that scrolls to the text below the app. */
  howItWorks: string;
  language: string;
  message: string;
  placeholder: string;
  /** The message shown until the visitor types one. */
  sample: string;
  mode: string;
  modes: Record<LampMode, string>;
  shape: string;
  shapes: Record<ShapeId, string>;
  typeface: string;
  fonts: Record<FontKey, string>;
  seconds: (n: number) => string;
  colors: string;
  presets: Record<PresetKey, string>;
  wax: string;
  liquid: string;
  metal: string;
  download: string;
  generating: (percent: number) => string;
  result: (r: GifInfo) => string;
  /** Name of the GIF when the message has nothing to name it after. */
  fileName: string;
  /** What the canvas shows, for screen readers. */
  canvas: (text: string) => string;
  /** The footer: "Made by Marabunta Labs", the privacy page and the cookie settings. */
  madeBy: string;
  privacy: string;
  cookies: string;
  /** The Ko-fi tip link in the footer: visible text and accessible label. */
  kofi: string;
  kofiLabel: string;
}

export const STRINGS: Record<Lang, Strings> = {
  es: {
    title: "Lavatype – Escribe mensajes con lámparas de lava (GIF)",
    tagline: "Mensajes escritos con lámparas de lava",
    howItWorks: "CÓMO FUNCIONA ↓",
    language: "Idioma",
    message: "MENSAJE",
    placeholder: "ESCRIBE AQUÍ",
    sample: "HOLA",
    mode: "MODO",
    modes: { row: "Una por letra", single: "Una sola lámpara" },
    shape: "FORMA",
    shapes: {
      classic: "Clásica",
      cylinder: "Cilindro",
      capsule: "Cápsula",
      bulb: "Globo",
      rocket: "Cohete",
      goblet: "Copa",
    },
    typeface: "TIPOGRAFÍA",
    fonts: { bubble: "Burbuja", balloon: "Globo", rounded: "Redonda" },
    seconds: (n) => `SEGUNDOS POR LETRA: ${n}`,
    colors: "COLORES",
    presets: { classic: "Clásica", ocean: "Océano", lime: "Lima", bubblegum: "Chicle", ice: "Hielo" },
    wax: "CERA",
    liquid: "LÍQUIDO",
    metal: "METAL",
    download: "DESCARGAR GIF",
    generating: (p) => `GENERANDO ${p}%`,
    result: (r) =>
      `${r.width}×${r.height} · ${r.frames} fotogramas · ${r.seconds.toFixed(0)} s · ${r.mb.toLocaleString("es-ES", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} MB`,
    fileName: "mensaje",
    canvas: (text) => (text ? `Lámparas de lava escribiendo «${text}»` : "Lámparas de lava"),
    madeBy: "Hecho por",
    privacy: "Privacidad",
    cookies: "Gestionar cookies",
    kofi: "☕ Invítame a un café",
    kofiLabel: "Apoya este proyecto con una propina en Ko-fi",
  },
  en: {
    title: "Lavatype – Lava lamp text generator with GIF export",
    tagline: "Messages written in lava lamps",
    howItWorks: "HOW IT WORKS ↓",
    language: "Language",
    message: "MESSAGE",
    placeholder: "TYPE HERE",
    sample: "HELLO",
    mode: "MODE",
    modes: { row: "One per letter", single: "Single lamp" },
    shape: "SHAPE",
    shapes: {
      classic: "Classic",
      cylinder: "Cylinder",
      capsule: "Capsule",
      bulb: "Globe",
      rocket: "Rocket",
      goblet: "Goblet",
    },
    typeface: "TYPEFACE",
    fonts: { bubble: "Bubble", balloon: "Balloon", rounded: "Rounded" },
    seconds: (n) => `SECONDS PER LETTER: ${n}`,
    colors: "COLORS",
    presets: { classic: "Classic", ocean: "Ocean", lime: "Lime", bubblegum: "Bubblegum", ice: "Ice" },
    wax: "WAX",
    liquid: "LIQUID",
    metal: "METAL",
    download: "DOWNLOAD GIF",
    generating: (p) => `GENERATING ${p}%`,
    result: (r) =>
      `${r.width}×${r.height} · ${r.frames} frames · ${r.seconds.toFixed(0)} s · ${r.mb.toFixed(1)} MB`,
    fileName: "message",
    canvas: (text) => (text ? `Lava lamps writing “${text}”` : "Lava lamps"),
    madeBy: "Made by",
    privacy: "Privacy",
    cookies: "Manage cookies",
    kofi: "☕ Buy me a coffee",
    kofiLabel: "Support this project with a tip on Ko-fi",
  },
};

// ── The visitor's choice ──────────────────────────────────────────────────────────

const KEY = "lavatype:lang";
/** The choice made on this page, which holds even where storage is not available. */
let chosen: Lang | null = null;
const listeners = new Set<() => void>();

function stored(): Lang | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "es" || v === "en" ? v : null;
  } catch {
    return null;
  }
}

/** The visitor's language: the one they picked, or else the browser's. For the browser only. */
export function currentLang(): Lang {
  if (chosen) return chosen;
  const saved = stored();
  if (saved) return saved;
  const preferred = navigator.languages?.[0] ?? navigator.language ?? "";
  return preferred.toLowerCase().startsWith("es") ? "es" : "en";
}

export function pickLang(lang: Lang) {
  chosen = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // No storage (a private window, say): the choice lasts as long as the page.
  }
  for (const listener of listeners) listener();
}

/** For `useSyncExternalStore`: calls `listener` whenever the language is changed. */
export function onLangChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
