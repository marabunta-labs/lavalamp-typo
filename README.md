# LAVATYPE

Messages written in lava lamps. Every letter is a blob of wax that leaves the pool, takes the shape of the letter on its way up, and runs into the wax at the top; the next one comes back down.

**[▶ Try it live](https://lavalamp-typo.vercel.app)**

## How it works

The wax is simulated, not keyframed: a few hundred particles of a sticky, viscous fluid (double density relaxation, after Clavet, Beaudoin and Poulin, 2005), each with a temperature. Warm wax rises, cold wax sinks, the liquid turns over slowly, and two blobs that touch press against each other for a moment before they merge. The heat is scripted pass by pass, and while a letter travels its wax is held to points that fill the glyph. The timing was tuned against measurements of videos of a real lamp.

Each frame the particles are drawn into a field, one per blob, seen through the glass as through a lens, and shaded as translucent wax: thick where it is far from its edge, darker at the edges, warmed by the bulb from below, and with no shine, since a lamp's shine is on its glass.

## Features

| Feature | What it does |
|---------|-------------|
| **One per letter / Single lamp** | A lamp for each letter, or one lamp that carries the letters one after another, up and down. |
| **6 lamp shapes** | Classic, Cylinder, Capsule, Globe, Rocket and Goblet, or a mix. |
| **3 typefaces** | Bubble (Coiny), Balloon (Fredoka) and Rounded, every letter inflated into a balloon letter. |
| **Colors** | Five presets, or your own wax, liquid and metal. |
| **GIF export** | The whole cycle as a looping GIF, rendered offscreen. |
| **Spanish / English** | Taken from the browser, or picked in the header. |

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Analytics (optional)

Set `NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX` at build time (for example as a Vercel environment variable) to enable Google Analytics 4. It only loads after the visitor accepts the cookie banner; without the variable no banner is shown and nothing is loaded. The privacy policy (Spanish, with an English version below) lives at `/privacidad`.

## Project structure

```
src/
  app/
    page.tsx        Server page: JSON-LD, the app and the text under it
    layout.tsx      Fonts, metadata, cookie banner
    fonts.ts        Typefaces for the letters
    privacidad/     Privacy and cookie policy (Spanish, English below)
    robots.ts       robots.txt
    sitemap.ts      sitemap.xml
    opengraph-image.png  Social card (also twitter-image.png), with .alt.txt files
  components/
    LavatypeApp.tsx Controls, canvas, language
    AboutSection.tsx  Server-rendered text: what it is, how it works, FAQ
    ConsentBanner.tsx  Cookie banner in the page's language
    CookieConsent.tsx  Banner and consent-gated Google Analytics 4
    CookieSettingsButton.tsx  Reopens the banner (footer, privacy page)
  lib/
    site.ts         Production URL, title and description shared by the SEO files
    lava-sim.ts     The wax: particles, heat, blobs and merging; drawing it as a field
    lamp.ts         Lamp shapes, letters, shading, the scene
    gif.ts          GIF89a + LZW encoder
    gif-export.ts   Offscreen render → GIF
    i18n.ts         Spanish and English
```

## Credits

Made by [Marabunta Labs](https://marabunta-labs.vercel.app) · 2026

[GitHub](https://github.com/marabunta-labs)
