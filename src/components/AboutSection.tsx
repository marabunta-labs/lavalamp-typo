import Link from "next/link";

/**
 * The text under the app, in Spanish (the language the page is prerendered in) with an
 * English version below it. Both are plain server-rendered HTML, so crawlers read them
 * without running the app. The accent is the wax colour the app puts on its root element.
 */

const pixel = { fontFamily: 'var(--font-pixel), "Courier New", monospace' };
const accent = { color: "var(--accent)" };

const STEPS_ES = [
  "Escribe tu mensaje, de hasta 36 caracteres. Hasta que escribas algo, la página muestra un saludo de ejemplo.",
  "Elige el modo: una lámpara por letra, o una sola lámpara que lleva las letras una tras otra, subiendo y bajando.",
  "Elige la forma de la lámpara (clásica, cilindro, cápsula, globo, cohete, copa o una mezcla), la tipografía (burbuja, globo o redonda), los colores y los segundos por letra, de 10 a 40.",
  "Pulsa «Descargar GIF». El GIF se genera en tu navegador con el ciclo completo en bucle y, al terminar, la página te dice cuánto pesa.",
];

const USES_ES = [
  "Mensajes animados en GIF para felicitaciones, chats y perfiles.",
  "Nombres, palabras o fechas con el aire de una lámpara de lava, en la forma y los colores que prefieras.",
  "Probar cómo cambian la forma de la lámpara, la tipografía y los colores: hay cinco combinaciones preparadas y puedes elegir la cera, el líquido y el metal.",
];

const FAQ_ES = [
  {
    q: "¿Cómo hago un GIF con lámparas de lava?",
    a: "Escribe el mensaje, ajusta forma, tipografía y colores y pulsa «Descargar GIF». Verás el porcentaje mientras se genera, porque cada fotograma se renderiza en tu navegador.",
  },
  {
    q: "¿Puedo escribir frases largas?",
    a: "Hasta 36 caracteres. En «Una por letra» se reparten en filas de hasta seis lámparas; en «Una sola lámpara» el ciclo es más largo cuanto más largo es el mensaje, porque cada letra necesita una pasada.",
  },
  {
    q: "¿Qué diferencia hay entre «Una por letra» y «Una sola lámpara»?",
    a: "En «Una por letra» cada letra tiene su propia lámpara. En «Una sola lámpara» una única lámpara lleva las letras una tras otra, subiendo y bajando.",
  },
  {
    q: "¿Es gratis? ¿Hace falta registrarse?",
    a: "Es gratis y no hace falta registrarse ni instalar nada: funciona en el navegador.",
  },
  {
    q: "¿Se guarda o se envía mi mensaje?",
    a: "No. El mensaje, la simulación y los GIF se quedan en tu navegador. Solo se guarda en él el idioma que eliges (ES o EN) y, si usas el aviso de cookies, tu elección sobre ellas.",
  },
];

const h2 = "text-[13px] leading-6 tracking-widest uppercase";
const h3 = "text-[11px] leading-5 tracking-wider uppercase text-white";
const link = "underline underline-offset-4";

export default function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-title"
      className="w-full border-t"
      style={{ borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)" }}
    >
      <div className="mx-auto w-full max-w-3xl space-y-12 px-6 py-12 font-sans text-[15px] leading-7 text-white/80">
        <div className="space-y-4">
          <h2 id="about-title" className={h2} style={{ ...pixel, ...accent }}>
            ¿Qué es Lavatype?
          </h2>
          <p>
            Lavatype es un generador de texto con lámparas de lava que funciona en el navegador.
            Escribes un mensaje y la cera de una lámpara de lava se funde para formar cada letra:
            una gota de cera sale del fondo, toma la forma de la letra mientras sube y se une a la
            cera de arriba, y la siguiente vuelve a bajar. Después puedes descargar el resultado
            como un GIF en bucle.
          </p>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Cómo escribir con lámparas de lava
          </h2>
          <ol className="list-decimal space-y-3 pl-6 marker:text-[var(--accent)]">
            {STEPS_ES.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Cómo funciona la cera
          </h2>
          <p>
            La cera no está animada con fotogramas clave: se simula. Son unos cientos de partículas
            de un fluido espeso y pegajoso, cada una con su temperatura. La cera caliente sube, la
            fría baja y el líquido da vueltas despacio; cuando dos gotas se tocan, se aprietan un
            momento antes de unirse. Mientras viaja una letra, su cera se mantiene en puntos que
            rellenan la forma del glifo. Cada fotograma se dibuja como cera translúcida vista a
            través del cristal, con la luz de la bombilla desde abajo.
          </p>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Para qué sirve
          </h2>
          <ul className="list-disc space-y-3 pl-6 marker:text-[var(--accent)]">
            {USES_ES.map((use) => (
              <li key={use}>{use}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Límites y privacidad
          </h2>
          <p>
            Cada mensaje admite hasta 36 caracteres y se escribe en mayúsculas. En el modo «Una por
            letra» las lámparas se reparten en filas de hasta seis y no se parten las palabras que
            caben en una fila. El GIF usa como máximo 300 fotogramas y una única paleta de 256
            colores, que es lo que permite el formato.
          </p>
          <p>
            Todo ocurre en tu navegador: el mensaje, la simulación y los GIF se generan en tu
            dispositivo y no se suben a ningún servidor. Lee la{" "}
            <Link href="/privacidad" className={link} style={accent}>
              política de privacidad
            </Link>{" "}
            para ver cómo se miden las visitas.
          </p>
        </div>

        <div className="space-y-6">
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Preguntas frecuentes
          </h2>
          {FAQ_ES.map(({ q, a }) => (
            <div key={q} className="space-y-2">
              <h3 className={h3} style={pixel}>
                {q}
              </h3>
              <p>{a}</p>
            </div>
          ))}
        </div>

        <div
          id="en"
          lang="en"
          className="space-y-4 border-t pt-12"
          style={{ borderColor: "color-mix(in srgb, var(--accent) 20%, transparent)" }}
        >
          <h2 className={h2} style={{ ...pixel, ...accent }}>
            Lava lamp text generator with GIF export
          </h2>
          <p>
            Lavatype is a free lava lamp text generator that runs in your browser. Type a message
            and the wax of a lava lamp melts into each letter: a blob rises from the pool, takes
            the shape of the letter on its way up and runs into the wax at the top, while the next
            one sinks back down.
          </p>
          <p>
            Choose one lamp per letter or a single lamp that carries the letters one after another,
            one of six lamp shapes, one of three typefaces and your own wax, liquid and metal
            colours, then download the whole cycle as a looping GIF. Messages can have up to 36
            characters.
          </p>
          <p>
            The wax is simulated, not keyframed, and everything, including the GIF, is generated in
            your browser: your message is never uploaded. Switch between Spanish and English with
            the ES and EN buttons at the top of the page, and read the{" "}
            <Link href="/privacidad#en" className={link} style={accent}>
              privacy policy
            </Link>{" "}
            for the details.
          </p>
        </div>
      </div>
    </section>
  );
}
