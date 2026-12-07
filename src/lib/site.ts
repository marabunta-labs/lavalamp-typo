import { STRINGS } from "./i18n";

/** Public facts about the site, shared by the metadata, the crawl files and the JSON-LD. */
export const SITE_URL = "https://lavalamp-typo.vercel.app";
export const SITE_NAME = "Lavatype";
export const HUB_URL = "https://marabunta-labs.vercel.app";

/** The page is prerendered in Spanish, so that is the language of its metadata. */
export const TITLE = STRINGS.es.title;
export const DESCRIPTION =
  "Generador de texto con lámparas de lava: escribe un mensaje y la cera se funde para formar cada letra. Elige forma, tipografía y colores y descarga el GIF.";

/** Last content change, for the sitemap. */
export const LAST_MODIFIED = new Date("2026-11-30");
