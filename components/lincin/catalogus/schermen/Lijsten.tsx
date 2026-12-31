import type { ReactNode } from "react";
import { Text } from "react-native";

import type { Regel } from "../Kaartje";
import { useCatNav } from "../nav";
import { Band } from "../Delen";
import { kaartjeTekst, tekst, useCat } from "../stijl";
import { EventsView, GesprekkenView, JijView, MeldingenView, type EventRij, type GesprekRij, type Ingang, type LincBeeld, type MeldingRij } from "./LijstViews";

/**
 * De koppeling tussen de bestaande schermen in app/(app) en de
 * catalogusweergaven. Elk scherm rekent zijn rijen zoals het dat voor
 * magazine en modern al deed; hier krijgen ze de vorm van catalogus.
 */

/** Een regel onderaan voor wat de app kan maar het ontwerp niet toont (een nieuwe groep, een event plannen). */
export function ExtraRegel({ label, rechts = "→", onPress }: { label: string; rechts?: string; onPress: () => void }) {
  const c = useCat();
  return (
    <Band hoogte={60} onPress={onPress} label={label} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 }}>
      <Text style={[tekst(15, 500), { color: c.inkt }]}>{label}</Text>
      <Text style={[kaartjeTekst, { color: c.label }]}>{rechts}</Text>
    </Band>
  );
}

/** Een regel tekst op de plek van de lijst: laden, fout, leeg. */
export function Stand({ tekst: t }: { tekst: string }) {
  const c = useCat();
  return (
    <Band style={{ padding: 12 }}>
      <Text style={[tekst(15, 400, 1.35), { color: c.tekstTweede }]}>{t}</Text>
    </Band>
  );
}

function useHoofd(regels: Regel[]) {
  const nav = useCatNav();
  return {
    regels,
    nieuweMeldingen: nav.nieuweMeldingen,
    ongelezen: nav.ongelezen,
    berichten: nav.berichten,
    feedNieuw: nav.feedNieuw > 0,
    meldingen: nav.meldingen,
    nieuw: nav.nieuw,
    tab: nav.tab,
  };
}

export function GesprekkenCatalogus({
  rijen,
  ongelezen,
  stand,
  onderaan,
}: {
  rijen: GesprekRij[];
  ongelezen: number;
  stand: string | null;
  onderaan?: ReactNode;
}) {
  const hoofd = useHoofd([
    { label: "Lincin", waarde: "Gesprekken" },
    { label: "Nieuw", waarde: ongelezen ? `${ongelezen} ongelezen` : "—" },
    { label: "Totaal", waarde: `${rijen.length} ${rijen.length === 1 ? "gesprek" : "gesprekken"}` },
  ]);
  return <GesprekkenView hoofd={hoofd} rijen={rijen} stand={stand} onderaan={onderaan} />;
}

export function EventsCatalogus({
  rijen,
  eerstvolgende,
  stand,
  onderaan,
  plan,
}: {
  rijen: EventRij[];
  eerstvolgende: string;
  stand: string | null;
  onderaan?: ReactNode;
  /** + in de kop: een nieuw event. */
  plan?: () => void;
}) {
  const komend = rijen.filter((r) => !r.voorbij);
  const gepland = komend.length;
  // Ontwerp "Events, licht": Gepland, Eerstvolgende, Jij komt.
  const hoofd = useHoofd([
    { label: "Gepland", waarde: `${gepland} ${gepland === 1 ? "event" : "events"}` },
    { label: "Eerstvolgende", waarde: eerstvolgende || "—" },
    { label: "Jij komt", waarde: `${komend.filter((r) => r.jijKomt).length} van ${gepland}` },
  ]);
  return <EventsView hoofd={hoofd} rijen={rijen} stand={stand} onderaan={onderaan} plan={plan} />;
}

/** Jij: het kaartje van de kop zegt naam, lincs en sinds (ontwerp "Jij, licht"). */
export function JijCatalogus({ beeld, naam, regels, ingangen, onBeeld }: { beeld: LincBeeld; naam: string; regels: Regel[]; ingangen: Ingang[]; onBeeld?: () => void }) {
  const hoofd = useHoofd(regels);
  return <JijView hoofd={hoofd} beeld={beeld} naam={naam} ingangen={ingangen} onBeeld={onBeeld} />;
}

export function MeldingenCatalogus({
  rijen,
  nieuw,
  terug,
  allesGelezen,
  stand,
}: {
  rijen: MeldingRij[];
  nieuw: number;
  terug: () => void;
  allesGelezen: () => void;
  stand: string | null;
}) {
  return (
    <MeldingenView
      regels={[
        { label: "Feed", waarde: "Meldingen" },
        { label: "Nieuw", waarde: String(nieuw) },
      ]}
      terug={terug}
      allesGelezen={allesGelezen}
      rijen={rijen}
      leeg={stand ?? undefined}
    />
  );
}
