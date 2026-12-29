/**
 * De iconen van de bovenbalk, als één familie: op een raster van 24, lijnen
 * van 1,5 in de kleur van de tekst, rechte uiteinden, geen vulling. Zo staan
 * de weergaven, de stand, ✳ en + even zwaar en even groot naast elkaar.
 * (Het hartje en de reactie in Delen volgen hetzelfde raster.)
 *
 * `leuk`, `reacties` en `doorsturen` zijn de knoppen onder de kop van het
 * paneel: 18 groot, lijnen van 1,4 (ontwerp, Bijdrage open).
 */

export type IcoonNaam = "wand" | "gloedraster" | "maan" | "zon" | "ster" | "plus" | "leuk" | "reacties" | "doorsturen";

const PADEN: Record<IcoonNaam, React.ReactNode> = {
  wand: (
    <>
      <path d="M3 6.5h5v9.5H3zM10 10h4.5v6H10zM16.5 8H21v8h-4.5z" />
      <path d="M2 19.5h20" />
    </>
  ),
  gloedraster: <path d="M3 5.5h18v13H3zM3 12h18M9 5.5v13M15 5.5v13" />,
  maan: <path d="M19.5 14.6A7.6 7.6 0 0 1 9.4 4.5a7.6 7.6 0 1 0 10.1 10.1z" />,
  zon: (
    <>
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </>
  ),
  ster: <path d="M12 3.5v17M3.5 12h17M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 4v16M4 12h16" />,
  leuk: <path d="M12 20 3.5 11.5V7l3-3H9l3 3 3-3h2.5l3 3v4.5z" />,
  reacties: <path d="M3.5 4.5h17v12H11l-4.5 4v-4h-3z" />,
  doorsturen: <path d="M14 6l5.5 5.5L14 17M19.5 11.5h-15V19" />,
};

export function Icoon({ naam, maat = 22, lijn = 1.5, vul }: { naam: IcoonNaam; maat?: number; lijn?: number; /** Gevuld, in deze kleur (lijn en vlak); anders alleen de lijn in de tekstkleur. */ vul?: string }) {
  return (
    <svg aria-hidden="true" width={maat} height={maat} viewBox="0 0 24 24" fill={vul ?? "none"} stroke={vul ?? "currentColor"} strokeWidth={lijn} strokeLinecap="butt" strokeLinejoin="miter" style={{ flex: "none", display: "block" }}>
      {PADEN[naam]}
    </svg>
  );
}
