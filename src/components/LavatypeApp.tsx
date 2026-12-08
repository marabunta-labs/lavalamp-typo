"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  buildScene,
  sceneSize,
  shapeIcon,
  SHAPES,
  SYSTEM_ROUNDED,
  LW,
  LH,
  type LampColors,
  type LampMode,
  type LampShape,
  type LetterFont,
  type Scene,
} from "@/lib/lamp";
import { exportGif } from "@/lib/gif-export";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import {
  LANGS,
  LANG_NAMES,
  STRINGS,
  currentLang,
  onLangChange,
  pickLang,
  type FontKey,
  type GifInfo,
  type Lang,
  type PresetKey,
} from "@/lib/i18n";
import { coiny, fredoka } from "@/app/fonts";
import { HUB_URL } from "@/lib/site";

// Each face is inflated as much as it needs to come out a balloon letter with its holes open:
// a fat, round one hardly at all.
const FONTS: { key: FontKey; font: LetterFont }[] = [
  {
    key: "bubble",
    font: { id: "coiny", family: coiny.style.fontFamily, weight: "400", fatten: 0, core: 3, grow: 5 },
  },
  {
    key: "balloon",
    font: { id: "fredoka", family: fredoka.style.fontFamily, weight: "700", fatten: 2, core: 8, grow: 13 },
  },
  { key: "rounded", font: SYSTEM_ROUNDED },
];

const PRESETS: { key: PresetKey; colors: LampColors }[] = [
  { key: "classic", colors: { wax: "#ff4a2e", liquid: "#ff9a1f", metal: "#c9a24a" } },
  { key: "ocean", colors: { wax: "#3df2d0", liquid: "#1646d6", metal: "#9aa7b8" } },
  { key: "lime", colors: { wax: "#d6ff3a", liquid: "#1a9e4a", metal: "#5a5f66" } },
  { key: "bubblegum", colors: { wax: "#ff6ad5", liquid: "#7a2cff", metal: "#d8d8e0" } },
  { key: "ice", colors: { wax: "#f4fbff", liquid: "#3aa0e8", metal: "#2a2f3a" } },
];

const MODES: LampMode[] = ["row", "single"];

const btn = (on: boolean, pad = "px-3 py-2") =>
  `border ${pad} text-[10px] leading-4 transition-colors ${
    on
      ? "border-[var(--accent)] bg-[var(--accent)] text-black"
      : "border-white/25 text-white/80 hover:border-white/60"
  }`;

/** The page is prerendered in Spanish; in the browser it takes the visitor's language. */
const serverLang = (): Lang => "es";

/**
 * The interactive page. `children` is the server-rendered text that sits between the app
 * and the footer, so crawlers get it in the HTML without the app changing.
 */
export default function LavatypeApp({ children }: { children?: React.ReactNode }) {
  const lang = useSyncExternalStore(onLangChange, currentLang, serverLang);
  const t = STRINGS[lang];

  // Until something is typed, the message is a greeting in the page's language.
  const [text, setText] = useState<string | null>(null);
  const [mode, setMode] = useState<LampMode>("row");
  const [shape, setShape] = useState<LampShape>("classic");
  const [fontIndex, setFontIndex] = useState(0);
  const [colors, setColors] = useState<LampColors>(PRESETS[0].colors);
  const [seconds, setSeconds] = useState(20);
  const [busy, setBusy] = useState<number | null>(null);
  const [result, setResult] = useState<GifInfo | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);

  const message = text ?? t.sample;
  const font = FONTS[fontIndex].font;
  const cfg = { text: message.trim() || " ", mode, shape, font, colors, letterSeconds: seconds };

  // The document's language follows the page's; so does the title of the tab.
  useEffect(() => {
    document.documentElement.lang = lang;
    // Next re-applies the Spanish metadata title after hydration, so keep ours in place.
    const title = STRINGS[lang].title;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [lang]);

  // Rebuild the scene when anything that shapes it changes, and keep the clock running.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let raf = 0;
    let gone = false;
    const start = () => {
      if (gone) return;
      const { cols, rows } = sceneSize({ text: cfg.text, mode });
      const full = (cols * LW + (cols - 1) * 14) * (rows * LH + (rows - 1) * 14);
      const scale = Math.min(1, 760 / (cols * LW), Math.sqrt(700_000 / full));
      const s = buildScene({ text: cfg.text, mode, shape, font, colors, letterSeconds: seconds }, scale);
      scene.current = s;
      el.width = s.width;
      el.height = s.height;
      const ctx = el.getContext("2d")!;
      // The wax is simulated, so time only moves forward, and never by more than a tenth of a
      // second per frame: a tab coming back from the background carries on, it does not jump.
      let last = performance.now();
      let t = 0;
      const tick = () => {
        const now = performance.now();
        t += Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        s.draw(ctx, t);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    // The letters are cut out of the face on a canvas, so it has to be loaded first; if it
    // cannot be, they are cut out of whatever the browser falls back to.
    document.fonts.load(`${font.weight} 100px ${font.family}`).then(start, start);
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
    };
  }, [cfg.text, mode, shape, font, colors, seconds]);

  async function download() {
    setBusy(0);
    setResult(null);
    try {
      const r = await exportGif(cfg, setBusy);
      const url = URL.createObjectURL(new Blob([r.bytes as BlobPart], { type: "image/gif" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `lavatype-${cfg.text.trim().toLowerCase().replace(/[^a-z0-9ñ]+/g, "-").slice(0, 24) || t.fileName}.gif`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setResult({ width: r.width, height: r.height, frames: r.frames, seconds: r.seconds, mb: r.bytes.length / 1024 / 1024 });
    } finally {
      setBusy(null);
    }
  }

  const pick = (key: keyof LampColors) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setColors((c) => ({ ...c, [key]: e.target.value }));

  return (
    <div className="flex min-h-screen flex-col" style={{ ["--accent" as string]: colors.wax }}>
      <header className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-6 pt-8">
        <span aria-hidden="true" />
        <div className="text-center">
          <h1 className="text-xl tracking-widest sm:text-2xl">
            LAVATYPE
            <span className="mx-auto mt-2 block max-w-[15rem] text-[9px] font-normal leading-4 tracking-widest text-white/60 sm:max-w-none">
              {t.tagline.toUpperCase()}
            </span>
          </h1>
          <a
            href={lang === "en" ? "#en" : "#about"}
            className="mt-2 inline-block text-[9px] tracking-widest text-white/50 underline decoration-dotted underline-offset-4 transition-colors hover:text-white/80"
          >
            {t.howItWorks}
          </a>
        </div>
        <div role="group" aria-label={t.language} className="flex justify-end gap-1">
          {LANGS.map((l) => (
            <button
              key={l}
              lang={l}
              onClick={() => pickLang(l)}
              aria-pressed={lang === l}
              aria-label={LANG_NAMES[l]}
              title={LANG_NAMES[l]}
              className={btn(lang === l, "px-2 py-1")}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8 lg:flex-row">
        <section className="flex w-full flex-col gap-6 text-[10px] leading-5 lg:sticky lg:top-6 lg:w-80 lg:self-start">
          <label className="flex flex-col gap-2">
            {t.message}
            <input
              value={message}
              onChange={(e) => setText(e.target.value.slice(0, 36))}
              className="border border-white/30 bg-black/40 px-3 py-3 text-sm uppercase outline-none focus:border-[var(--accent)]"
              placeholder={t.placeholder}
            />
          </label>

          <div className="flex flex-col gap-2">
            {t.mode}
            <div className="grid grid-cols-2 gap-2">
              {MODES.map((m) => (
                <button key={m} onClick={() => setMode(m)} className={btn(mode === m)}>
                  {t.modes[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {t.shape}
            <div className="grid grid-cols-4 gap-2">
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setShape(s.id)}
                  aria-pressed={shape === s.id}
                  aria-label={t.shapes[s.id]}
                  title={t.shapes[s.id]}
                  className={`${btn(shape === s.id)} flex items-center justify-center p-2`}
                >
                  <svg viewBox="0 0 240 334" className="h-10 w-auto" aria-hidden="true">
                    <path d={shapeIcon(s.id)} fill="currentColor" />
                  </svg>
                </button>
              ))}
              <button
                onClick={() => setShape("mixed")}
                aria-pressed={shape === "mixed"}
                className={btn(shape === "mixed")}
              >
                MIX
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {t.typeface}
            <div className="grid grid-cols-3 gap-2">
              {FONTS.map((f, k) => (
                <button
                  key={f.key}
                  onClick={() => setFontIndex(k)}
                  aria-pressed={fontIndex === k}
                  className={`${btn(fontIndex === k)} text-sm normal-case`}
                  style={{ fontFamily: f.font.family, fontWeight: f.font.weight as React.CSSProperties["fontWeight"] }}
                >
                  {t.fonts[f.key]}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-2">
            {t.seconds(seconds)}
            <input type="range" min={10} max={40} step={1} value={seconds} onChange={(e) => setSeconds(+e.target.value)} />
          </label>

          <div className="flex flex-col gap-2">
            {t.colors}
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p.key} onClick={() => setColors(p.colors)} className={btn(false)}>
                  {t.presets[p.key]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([["wax", t.wax], ["liquid", t.liquid], ["metal", t.metal]] as const).map(([k, label]) => (
                <label key={k} className="flex flex-col gap-1">
                  {label}
                  <input type="color" value={colors[k]} onChange={pick(k)} />
                </label>
              ))}
            </div>
          </div>

          <button
            onClick={download}
            disabled={busy !== null}
            className="border border-[var(--accent)] bg-[var(--accent)] px-3 py-3 text-xs text-black disabled:opacity-60"
          >
            {busy === null ? t.download : t.generating(Math.round(busy * 100))}
          </button>
          {result && <p className="text-white/60">{t.result(result)}</p>}
        </section>

        <section className="flex flex-1 items-start justify-center">
          <canvas
            ref={canvas}
            role="img"
            aria-label={t.canvas(cfg.text.trim())}
            className="h-auto max-w-full"
            style={{ maxHeight: "80vh", objectFit: "contain" }}
          />
        </section>
      </main>

      {children}

      <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-6 pb-6 text-center text-[8px] text-white/40">
        <span>
          {t.madeBy}{" "}
          <a href={HUB_URL} className="underline underline-offset-4 transition-colors hover:text-white/80">
            Marabunta Labs
          </a>{" "}
          2026
        </span>
        <Link href="/privacidad" className="underline underline-offset-4 transition-colors hover:text-white/80">
          {t.privacy}
        </Link>
        <CookieSettingsButton className="cursor-pointer underline underline-offset-4 transition-colors hover:text-white/80">
          {t.cookies}
        </CookieSettingsButton>
        <a
          href="https://ko-fi.com/marabunta"
          target="_blank"
          rel="noopener noreferrer"
          title={t.kofiLabel}
          aria-label={t.kofiLabel}
          onClick={() => {
            if (typeof window.gtag === "function") window.gtag("event", "kofi_click", { project: "lavalamp-typo", link_url: "https://ko-fi.com/marabunta" });
          }}
          className="underline underline-offset-4 transition-colors hover:text-white/80"
        >
          {t.kofi}
        </a>
      </footer>
    </div>
  );
}
