"use client";

import { useSyncExternalStore } from "react";
import CookieConsent from "@/components/CookieConsent";
import { currentLang, onLangChange, type Lang } from "@/lib/i18n";

const serverLang = (): Lang => "es";

// The banner follows the page's language, including a switch made while it is open, and
// sends English readers to the English half of the privacy page.
export default function ConsentBanner() {
  const lang = useSyncExternalStore(onLangChange, currentLang, serverLang);
  return <CookieConsent privacyHref={lang === "en" ? "/privacidad#en" : "/privacidad"} lang={lang} />;
}
