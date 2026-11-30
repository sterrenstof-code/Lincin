import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Een open album op de wand: alle foto's onder elkaar, zoals op de
 * bijdragepagina, met ±120 px van de volgende onderaan.
 *
 * De overgang is er één van een gedeeld element, zoals `layoutId` in Framer
 * Motion: de eerste foto groeit vanaf het fotootje op de wand naar zijn plek
 * in de kolom (FLIP, op een veer), het vlak vult zich achter hem, en de
 * andere foto's komen één voor één van onder. Dicht vervaagt de kolom en
 * vliegt het fotootje op de wand terug (Wand doet dat zelf).
 *
 * Geen extra pakket: de Web Animations API, met de veer als `linear()`-curve
 * waar de browser die kent, anders een zachte cubic-bezier.
 */

/** Een veer (stijfheid 220, demping 24, massa 1), als punten voor `linear()`. */
function veer(): { easing: string; duur: number } {
  const k = 220, d = 24, stap = 1 / 120;
  let x = 0, v = 0, t = 0;
  const punten: number[] = [];
  // tot hij stil ligt, hoogstens 1,2 s
  while (t < 1.2) {
    const a = -k * (x - 1) - d * v;
    v += a * stap;
    x += v * stap;
    t += stap;
    punten.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) break;
  }
  const elke = Math.max(1, Math.floor(punten.length / 40));
  const gekozen = punten.filter((_, i) => i % elke === 0).map((p) => +p.toFixed(4));
  gekozen[gekozen.length - 1] = 1;
  const easing = `linear(0, ${gekozen.join(", ")})`;
  const kan = typeof CSS !== "undefined" && CSS.supports?.("animation-timing-function", "linear(0, 1)");
  return { easing: kan ? easing : "cubic-bezier(.22,1,.36,1)", duur: Math.round(t * 1000) };
}

/** Zo lang duurt het terugvliegen; de ouder haalt de kolom daarna weg. */
export const SLUIT_MS = 700;
/** Terug: hetzelfde verloop en dezelfde duur als de wand die terugschuift, zodat ze samen landen. */
const TERUG = "cubic-bezier(.2,.8,.2,1)";
const THUIS: Keyframe = { transform: "none", clipPath: "inset(0px 0px)" };

/**
 * De foto in de kolom (`doel`) op de plek en maat van het fotootje op de wand
 * (`bron`). Het fotootje is anders bijgesneden: één schaal die het vult, en
 * een uitsnede, zodat niets uitrekt (wat Framer schaalcorrectie noemt).
 */
function opFotootje(bron: DOMRect, doel: DOMRect): Keyframe {
  const s = Math.max(bron.width / doel.width, bron.height / doel.height);
  const cx = (doel.width - bron.width / s) / 2;
  const cy = (doel.height - bron.height / s) / 2;
  return { transform: `translate(${bron.left - doel.left - cx * s}px, ${bron.top - doel.top - cy * s}px) scale(${s})`, clipPath: `inset(${cy}px ${cx}px)` };
}

/**
 * Waar het fotootje straks staat. De wand schuift bij het sluiten terug
 * (translateX op de track, met een overgang): zijn plek nu, min wat de track
 * nu verschoven is, plus waar hij heen gaat.
 */
function landing(pic: HTMLElement | null): DOMRect | null {
  if (!pic) return null;
  const nu = pic.getBoundingClientRect();
  const track = pic.closest<HTMLElement>('[data-meet="track"]');
  if (!track) return nu;
  const huidig = new DOMMatrix(getComputedStyle(track).transform).m41;
  const doel = Number(/translateX\((-?[\d.]+)px\)/.exec(track.style.transform)?.[1] ?? huidig);
  return new DOMRect(nu.left - huidig + doel, nu.top, nu.width, nu.height);
}

const stil = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function AlbumRol({
  beelden,
  weg,
  wissel = false,
  klik,
}: {
  beelden: string[];
  /** Weg omdat een andere bijdrage opengaat (← →): niet terugvliegen, alleen vervagen. */
  wissel?: boolean;
  /** Het album gaat dicht: vervagen, dan verdwijnt hij (de ouder wacht). */
  weg: boolean;
  klik: (opFoto: boolean) => void;
}) {
  const rol = useRef<HTMLDivElement>(null);
  /** Het fotootje op de wand: verborgen zolang de kolom hem vasthoudt. */
  const fotootje = useRef<HTMLElement | null>(null);
  /** Wie het fotootje verbergt: deze kolom, of een nieuwere. */
  const eigen = useRef(Math.random().toString(36).slice(2));
  /** De kopie die bij het sluiten terugvliegt, los in de pagina. */
  const kloonRef = useRef<HTMLImageElement | null>(null);

  // Open: de eerste foto vanaf het fotootje op de wand, de rest van onder.
  useLayoutEffect(() => {
    const r = rol.current;
    const pic = document.querySelector<HTMLElement>('[data-meet="stuk"][aria-current] [data-meet="foto"]');
    fotootje.current = pic;
    const bron = pic?.getBoundingClientRect();
    const hang = pic?.closest<HTMLElement>('[data-meet="stuk"]');
    const dim = hang ? Number(getComputedStyle(hang).opacity) || 1 : 1;
    if (pic) {
      pic.style.visibility = "hidden";
      pic.dataset.albumrol = eigen.current;
    }
    if (!r || stil()) return;
    const v = veer();
    r.animate([{ backgroundColor: "transparent" }, { backgroundColor: getComputedStyle(r).backgroundColor }], { duration: 380, easing: "ease-out" });
    const [eerste, ...rest] = Array.from(r.querySelectorAll<HTMLImageElement>("img"));
    const vlieg = () => {
      if (!eerste) return;
      const doel = eerste.getBoundingClientRect();
      if (bron && doel.width && doel.height) {
        // Het fotootje is anders bijgesneden dan de grote foto: één schaal die
        // het fotootje vult, en een uitsnede die meegroeit, zodat niets uitrekt.
        // Vanaf een gedimde buur (← →) begint hij even gedimd en wordt onderweg fel.
        eerste.animate([{ ...opFotootje(bron, doel), opacity: dim }, { ...THUIS, opacity: 1 }], { duration: v.duur, easing: v.easing });
      } else {
        eerste.animate([{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "none" }], { duration: v.duur, easing: v.easing });
      }
    };
    // De eerste foto is meestal al geladen (dezelfde als op de wand); anders zodra hij er is.
    if (!eerste || eerste.complete) vlieg();
    else eerste.addEventListener("load", vlieg, { once: true });
    rest.forEach((img, i) =>
      img.animate([{ opacity: 0, transform: "translateY(80px)" }, { opacity: 1, transform: "none" }], {
        duration: v.duur,
        easing: v.easing,
        delay: 140 + i * 70,
        fill: "backwards",
      }),
    );
    const label = r.querySelector(".S");
    label?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200, fill: "backwards" });
    // alleen bij het openen
  }, []);
  // Weg: het fotootje is er weer, precies waar de foto landde, en een kopie
  // die nog onderweg was verdwijnt mee (bij snel wisselen met ← →).
  useEffect(
    () => () => {
      // Alleen als geen nieuwere kolom hem intussen overnam (snel wisselen met ← →).
      const pic = fotootje.current;
      if (pic && pic.dataset.albumrol === eigen.current) {
        pic.style.visibility = "";
        delete pic.dataset.albumrol;
      }
      kloonRef.current?.remove();
    },
    [],
  );

  // Dicht: het omgekeerde. De eerste foto vliegt terug naar zijn plek op de
  // wand, de andere zakken weg, het vlak lost op; dan neemt de wand het over.
  useEffect(() => {
    const r = rol.current;
    if (!weg || !r) return;
    if (stil()) return void r.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
    // Wisselen: het fotootje is nu een gedimde buur, terugvliegen zou er fel naast blijven hangen.
    if (wissel) return void r.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-out", fill: "forwards" });
    const [eerste, ...rest] = Array.from(r.querySelectorAll<HTMLImageElement>("img"));
    const bron = landing(fotootje.current);
    const doel = eerste?.getBoundingClientRect();
    const opties = { duration: SLUIT_MS, easing: TERUG, fill: "forwards" as const };
    if (eerste && bron && doel && doel.width && doel.height) {
      // Het fotootje staat vaak buiten de kolom (waar het paneel wegschuift), en
      // de kolom snijdt af wat over haar rand gaat: een kopie, los in de pagina, vliegt terug.
      const kloon = eerste.cloneNode() as HTMLImageElement;
      Object.assign(kloon.style, {
        position: "fixed",
        left: `${doel.left}px`,
        top: `${doel.top}px`,
        width: `${doel.width}px`,
        height: `${doel.height}px`,
        maxWidth: "none",
        maxHeight: "none",
        margin: "0",
        objectFit: "contain",
        transformOrigin: "0 0",
        zIndex: "41",
        pointerEvents: "none",
      });
      document.body.appendChild(kloon);
      kloonRef.current = kloon;
      eerste.style.visibility = "hidden";
      kloon.animate([THUIS, opFotootje(bron, doel)], opties).finished.finally(() => kloon.remove());
    } else eerste?.animate([{ opacity: 1 }, { opacity: 0 }], opties);
    rest.forEach((img) => img.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(60px)" }], { ...opties, duration: SLUIT_MS * 0.5 }));
    r.querySelector(".S")?.animate([{ opacity: 1 }, { opacity: 0 }], { ...opties, duration: 150 });
    r.animate([{ backgroundColor: getComputedStyle(r).backgroundColor }, { backgroundColor: "transparent" }], { ...opties, duration: SLUIT_MS * 0.7 });
  }, [weg, wissel]);

  return (
    <div
      ref={rol}
      className={weg ? "albumrol weg" : "albumrol"}
      aria-label={`Album, ${beelden.length} foto's`}
      // Naast een foto sluit een klik, zoals de laag eronder; op een foto opent de bijdrage.
      onClick={(e) => klik((e.target as HTMLElement).tagName === "IMG")}
      data-meet="albumrol"
    >
      <span className="S dim">{beelden.length} foto&apos;s</span>
      {beelden.map((f, i) => (
        <img key={i} src={f} alt="" draggable={false} data-meet="album-foto" />
      ))}
    </div>
  );
}
