import Svg, { Circle, Path } from "react-native-svg";

/**
 * De pictogrammen van catalogus. Getekend, geen emoji (ontwerp 3e): het
 * hartje, de ballon voor reacties, afspelen en pauze.
 */

const HART = "M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10Z";
const BALLON = "M4 5.5h16v11H9.5L5.5 20v-3.5H4z";

export function Hart({ maat = 24, kleur, vol = false, vulling, streep = 1.8 }: { maat?: number; kleur: string; vol?: boolean; vulling?: string; streep?: number }) {
  const k = vol && vulling ? vulling : kleur;
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill={vol ? k : "none"} stroke={k} strokeWidth={streep} strokeLinejoin="round">
      <Path d={HART} />
    </Svg>
  );
}

export function Ballon({ maat = 24, kleur }: { maat?: number; kleur: string }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill="none" stroke={kleur} strokeWidth={1.8} strokeLinejoin="round">
      <Path d={BALLON} />
    </Svg>
  );
}

export function Speel({ maat = 14, kleur }: { maat?: number; kleur: string }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 14 14">
      <Path d="M3 1.5v11l9-5.5z" fill={kleur} />
    </Svg>
  );
}

export function Pauze({ maat = 14, kleur }: { maat?: number; kleur: string }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 14 14">
      <Path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" fill={kleur} />
    </Svg>
  );
}

/** Lijnpictogrammen van de feed en het gesprek: raster 24, lijn 1,4–1,6, rechte hoeken. */
function Lijn({ d, maat, kleur, streep }: { d: string; maat: number; kleur: string; streep: number }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill="none" stroke={kleur} strokeWidth={streep}>
      <Path d={d} />
    </Svg>
  );
}

/** Het hoekige hartje onder een bijdrage in de feed. */
const HART_HOEKIG = "M12 20 3.5 11.5V7l3-3H9l3 3 3-3h2.5l3 3v4.5z";
export function HartHoekig({ maat = 18, kleur, vol = false, vulling }: { maat?: number; kleur: string; vol?: boolean; vulling?: string }) {
  const k = vol && vulling ? vulling : kleur;
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill={vol ? k : "none"} stroke={k} strokeWidth={1.4} strokeLinejoin="round">
      <Path d={HART_HOEKIG} />
    </Svg>
  );
}

export function Praat({ maat = 18, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M3.5 4.5h17v12H11l-4.5 4v-4h-3z" maat={maat} kleur={kleur} streep={1.4} />;
}

export function Doorsturen({ maat = 18, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M14 6l5.5 5.5L14 17M19.5 11.5h-15V19" maat={maat} kleur={kleur} streep={1.4} />;
}

export function Bel({ maat = 22, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M6 17v-7a6 6 0 0 1 12 0v7M4 17h16M10 20.5h4M12 4V2.5" maat={maat} kleur={kleur} streep={1.6} />;
}

export function Camera({ maat = 20, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M3.5 7h12v10h-12zM15.5 10.5l5-3v9l-5-3" maat={maat} kleur={kleur} streep={1.6} />;
}

export function PlusLijn({ maat = 22, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M12 5v14M5 12h14" maat={maat} kleur={kleur} streep={1.6} />;
}

export function Kruis({ maat = 18, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M6 6l12 12M18 6 6 18" maat={maat} kleur={kleur} streep={1.6} />;
}

export function Terugwijzer({ maat = 22, kleur }: { maat?: number; kleur: string }) {
  return <Lijn d="M10 7 4.5 12l5.5 5M4.5 12H13c4 0 6.5 2 6.5 6" maat={maat} kleur={kleur} streep={1.6} />;
}

export function Lach({ maat = 22, kleur }: { maat?: number; kleur: string }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill="none" stroke={kleur} strokeWidth={1.6}>
      <Circle cx={12} cy={12} r={8.5} />
      <Path d="M8 13.5a4.2 4.2 0 0 0 8 0zM9 9v1.5M15 9v1.5" />
    </Svg>
  );
}

/** Drie vierkantjes: het menu van een bijdrage. */
export function Puntjes({ maat = 20, kleur }: { maat?: number; kleur: string }) {
  return (
    <Svg width={maat} height={maat} viewBox="0 0 24 24" fill={kleur}>
      <Path d="M4.5 10.5h3v3h-3zM10.5 10.5h3v3h-3zM16.5 10.5h3v3h-3z" />
    </Svg>
  );
}
