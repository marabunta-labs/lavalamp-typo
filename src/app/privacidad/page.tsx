import type { Metadata } from "next";
import Link from "next/link";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import { HUB_URL, SITE_NAME } from "@/lib/site";

const TITLE = "Política de privacidad y cookies";
const DESCRIPTION =
  "Cómo trata Lavatype tus datos: el mensaje y los GIF no salen de tu navegador y Google Analytics solo funciona si aceptas. Con versión en inglés.";
const OG_ALT = "Lavatype: escribe mensajes con lámparas de lava y descarga el GIF";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacidad" },
  // A page-level openGraph replaces the layout's, file-based image included, so it is repeated.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: "/privacidad",
    locale: "es_ES",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: OG_ALT }],
  },
};

const pixel = { fontFamily: 'var(--font-pixel), "Courier New", monospace' };
const accent = { color: "var(--accent)" };
const h2 = "mt-10 text-[12px] leading-6 tracking-widest uppercase";
const h3 = "mt-8 text-[11px] leading-6 tracking-widest uppercase";
const link = "underline underline-offset-4";
const button =
  "cursor-pointer rounded border border-white/30 px-4 py-2 text-[11px] tracking-widest hover:border-white/60";
const mail = (
  <a href="mailto:rodolerio@gmail.com" className={link} style={accent}>
    rodolerio@gmail.com
  </a>
);
const aepd = (
  <a href="https://www.aepd.es" className={link} style={accent} rel="noopener noreferrer">
    www.aepd.es
  </a>
);

export default function PrivacyPage() {
  return (
    <>
      <header
        className="w-full border-b px-6 py-4"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)" }}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between text-[10px] tracking-widest">
          <Link href="/" className="font-bold" style={{ ...accent, ...pixel }}>
            LAVATYPE
          </Link>
          <Link href="/" className={`${link} text-white/70 hover:text-white`}>
            ← VOLVER A LAVATYPE
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10 font-sans text-[15px] leading-7 text-white/85">
        <div lang="es">
          <h1 className="text-[16px] leading-7 tracking-widest uppercase" style={{ ...accent, ...pixel }}>
            Política de privacidad y cookies — Lavatype
          </h1>
          <p className="mt-3 text-white/60">Última actualización: 29 de diciembre de 2026</p>
          <p className="mt-2">
            <a href="#en" lang="en" className={link} style={accent}>
              English version below ↓
            </a>
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>1. Responsable</h2>
          <p className="mt-3">
            Lavatype es un proyecto de Marabunta Labs. Contacto: {mail}.
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>2. Qué datos se tratan</h2>
          <p className="mt-3">
            Lavatype no requiere registro ni pide datos personales. El mensaje que escribes, la
            simulación de las lámparas y los GIF que descargas se generan en tu navegador: no se
            envían a ningún servidor ni los guardamos.
          </p>
          <p className="mt-3">
            Como cualquier web, las páginas se sirven desde un proveedor de alojamiento (Vercel),
            que trata datos técnicos como tu dirección IP, el navegador y la página solicitada
            para poder entregarlas.
          </p>
          <p className="mt-3">
            <strong>Analítica web (solo con tu consentimiento).</strong> Si pulsas «Aceptar»,
            usamos Google Analytics 4 para medir de forma agregada cómo se usa la web: páginas
            visitadas, duración de la visita, tipo de dispositivo y navegador, y ubicación
            aproximada (país y ciudad). Google Analytics 4 no registra ni almacena direcciones IP.
            Instala las cookies <code>_ga</code> y <code>_ga_&lt;ID&gt;</code> (hasta 2 años). No
            usamos estos datos para publicidad ni para elaborar perfiles personales.
          </p>
          <p><strong>Uso y errores (solo con tu consentimiento).</strong> Con el mismo «Aceptar» usamos PostHog (región de la UE) para saber qué partes de la web se usan y detectar errores: páginas visitadas, acciones concretas, dispositivo y navegador, ubicación aproximada e informes de errores. No grabamos sesiones ni capturamos lo que escribes, y no guardamos tu dirección IP. Guarda un identificador en una cookie y en el almacenamiento local de tu navegador.</p>
          <p className="mt-3">
            <strong>Almacenamiento en tu navegador.</strong> Guardamos en el almacenamiento local
            de tu navegador el idioma que eliges (ES o EN) y, si aparece el aviso de cookies, tu
            elección sobre ellas. Solo se leen en tu dispositivo y no se envían a ninguna parte.
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>3. Base legal</h2>
          <p className="mt-3">
            Tu consentimiento (art. 6.1.a RGPD y art. 22.2 LSSI) para la analítica con Google
            Analytics y PostHog. Puedes retirarlo en cualquier momento con el botón «Gestionar cookies» o
            borrando las cookies del navegador. Rechazar no limita el uso de la web. Servir la web
            se basa en nuestro interés legítimo en prestar el servicio de forma segura (art. 6.1.f
            RGPD), y recordar tu idioma es necesario para el servicio que has pedido, por lo que
            no requiere consentimiento.
          </p>
          <p className="mt-4">
            <CookieSettingsButton className={button}>Gestionar cookies</CookieSettingsButton>
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>4. Destinatarios y transferencias</h2>
          <p className="mt-3">
            Google Ireland Limited presta el servicio de Google Analytics y puede transferir datos
            a Google LLC (EE. UU.) bajo el Marco de Privacidad de Datos UE-EE. UU. PostHog Inc. presta el servicio de PostHog y aloja esos datos en la UE. Vercel Inc. aloja
            la web y actúa como nuestro encargado del tratamiento; puede tratar datos en Estados
            Unidos.
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>5. Conservación</h2>
          <p className="mt-3">
            Los datos de Google Analytics se conservan hasta 14 meses. Los de PostHog, hasta 1 año. No conservamos tus mensajes
            ni los GIF. Lo que se guarda en tu navegador (idioma y elección sobre las cookies)
            permanece hasta que lo borres. Los registros de alojamiento los conserva Vercel según
            sus propias políticas.
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>6. Tus derechos</h2>
          <p className="mt-3">
            Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación
            y portabilidad escribiendo a {mail}. Si consideras que tus datos no se han tratado
            correctamente, puedes reclamar ante la Agencia Española de Protección de Datos (
            {aepd}).
          </p>

          <h2 className={h2} style={{ ...accent, ...pixel }}>7. Cambios</h2>
          <p className="mt-3">
            Si esta política cambia, se actualizará en esta página con una nueva fecha.
          </p>
        </div>

        <div
          id="en"
          lang="en"
          className="mt-16 border-t pt-4"
          style={{ borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)" }}
        >
          <h2 className="mt-8 text-[14px] leading-7 tracking-widest uppercase" style={{ ...accent, ...pixel }}>
            Privacy and cookie policy — Lavatype
          </h2>
          <p className="mt-3 text-white/60">Last updated: 29 December 2026</p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>1. Controller</h3>
          <p className="mt-3">Lavatype is a Marabunta Labs project. Contact: {mail}.</p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>2. What data is processed</h3>
          <p className="mt-3">
            Lavatype needs no account and asks for no personal data. The message you type, the
            lava lamp simulation and the GIFs you download are generated in your browser: they are
            not sent to any server and we do not store them.
          </p>
          <p className="mt-3">
            Like any website, the pages are delivered by a hosting provider (Vercel), which handles
            technical data such as your IP address, browser type and the page requested in order to
            serve the site.
          </p>
          <p className="mt-3">
            <strong>Web analytics (only with your consent).</strong> If you click “Accept”, we use
            Google Analytics 4 to measure, in aggregate, how the site is used: pages visited, visit
            duration, device and browser type, and approximate location (country and city). Google
            Analytics 4 does not log or store IP addresses. It sets the <code>_ga</code> and{" "}
            <code>_ga_&lt;ID&gt;</code> cookies (up to 2 years). We do not use this data for
            advertising or to build personal profiles.
          </p>
          <p><strong>Usage and errors (only with your consent).</strong> With the same “Accept”, we use PostHog (EU region) to learn which parts of the site are used and to detect errors: pages visited, specific actions, device and browser, approximate location and error reports. We do not record sessions or capture what you type, and we do not store your IP address. It keeps an identifier in a cookie and in your browser’s local storage.</p>
          <p className="mt-3">
            <strong>Storage in your browser.</strong> We keep in your browser’s local storage the
            language you choose (ES or EN) and, if the cookie notice appears, your choice about
            cookies. They are only read on your device and are never sent anywhere.
          </p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>3. Legal basis</h3>
          <p className="mt-3">
            Your consent (GDPR art. 6.1(a) and Spanish LSSI art. 22.2) for Google Analytics and PostHog. You can
            withdraw it at any time with the “Manage cookies” button or by clearing your browser
            cookies. Rejecting does not limit your use of the site. Serving the site relies on our
            legitimate interest in providing the service securely (GDPR art. 6.1(f)), and
            remembering your language is necessary for the service you asked for, so it does not
            require consent.
          </p>
          <p className="mt-4">
            <CookieSettingsButton className={button}>Manage cookies</CookieSettingsButton>
          </p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>4. Recipients and transfers</h3>
          <p className="mt-3">
            Google Ireland Limited provides Google Analytics and may transfer data to Google LLC
            (USA) under the EU-US Data Privacy Framework. PostHog Inc. provides PostHog and hosts that data in the EU. Vercel Inc. hosts the site and acts as our
            processor; it may process data in the United States.
          </p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>5. Retention</h3>
          <p className="mt-3">
            Google Analytics data is kept for up to 14 months. PostHog data is kept for up to 1 year. We do not keep your messages or
            GIFs. What is stored in your browser (language and cookie choice) stays until you clear
            it. Hosting logs are kept by Vercel under its own policies.
          </p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>6. Your rights</h3>
          <p className="mt-3">
            You can exercise your rights of access, rectification, erasure, objection, restriction
            and portability by writing to {mail}. If you believe your data has not been handled
            properly, you can complain to the Spanish Data Protection Agency ({aepd}).
          </p>

          <h3 className={h3} style={{ ...accent, ...pixel }}>7. Changes</h3>
          <p className="mt-3">If this policy changes, this page will be updated with a new date.</p>
        </div>
      </main>

      <footer
        className="w-full border-t px-6 py-4"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)" }}
      >
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9px] tracking-widest">
          <span className="text-white/50">HECHO POR</span>
          <a href={HUB_URL} className={`${link} decoration-dotted`} style={accent}>
            MARABUNTA LABS
          </a>
          <span className="text-white/50">2026</span>
        </div>
      </footer>
    </>
  );
}
