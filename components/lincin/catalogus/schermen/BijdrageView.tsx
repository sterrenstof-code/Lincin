import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { CATALOGUS } from "@/lib/design/theme";

import { GlasBlad, GlasRegel } from "../Blad";
import { Veld } from "../Delen";
import type { Regel } from "../Kaartje";
import { Kop, Meer } from "../Kop";
import { Kruis } from "../Pictogram";
import { Scherm } from "../Scherm";
import { kaartjeTekst, letter, NAAD, tekst, useCat, VOET_ZWEEF, wazig } from "../stijl";
import { Naad } from "../Vak";
import { Blok, type FeedRij } from "./FeedLijst";
import type { LincBeeld } from "./LijstViews";
import { ReactieRij } from "./ReactiesBlad";

/**
 * Bijdrage (ontwerp "Bijdrage, licht": Feed › Bijdrage).
 *
 * De pagina ziet eruit als de bijdrage in de feed (`Blok` uit FeedLijst):
 * de maker met zijn kaartje, het voorwerp, Leuk / n reacties / Stuur door,
 * wie het leuk vond en het bijschrift. Daaronder "Reacties · n" en de
 * reacties zelf (`ReactieRij`, zoals in het reactieblad: hartje, Antwoord,
 * Emoji). Onderaan een balk van glas met het veld en "Plaats". ⋯ in de kop
 * opent de handelingen als blad; ernaast tikken sluit het.
 */

export type Reactie = {
  id: string;
  naam: string;
  tijd: string;
  tekst: string;
  linc: LincBeeld;
  /** Een antwoord: ingesprongen, zonder naad erboven. */
  antwoord: boolean;
  /** De gebruikersnaam van de schrijver: zijn beeld en naam gaan naar zijn profiel. */
  gebruiker?: string | null;
  hartjes: number;
  vindIkLeuk: boolean;
  /** Jouw emoji erop, en welke er onder staan. */
  mijnEmoji?: string | null;
  emoji?: string[];
  /** Je eigen reactie: aanpassen. */
  eigen?: boolean;
  /** Mag weg: je eigen reactie, of een reactie onder je eigen bijdrage. */
  magWeg?: boolean;
  bewerkt?: boolean;
};

export type MenuRegel = { label: string; gevaar?: boolean; doe: () => void };

export type BijdrageDoe = {
  terug: () => void;
  meer: () => void;
  sluitMenu: () => void;
  leuk: () => void;
  /** Twee keer tikken op het beeld: alleen aanzetten. */
  dubbel?: () => void;
  /** "n reacties": naar het veld. */
  reacties: () => void;
  /** Stuur door: een bericht aan de maker over deze bijdrage. */
  bericht?: () => void;
  leukReactie: (id: string) => void;
  /** Een emoji op een reactie. */
  kies?: (id: string, emoji: string) => void;
  antwoord: (id: string) => void;
  stopAntwoord: () => void;
  /** Naar het profiel van iemand (een beeld of naam). */
  profiel?: (gebruiker: string) => void;
  tekst: (v: string) => void;
  stuur: () => void;
};

export function BijdrageView({
  kop,
  rij,
  totaal,
  reacties,
  antwoordAan,
  invoer,
  focus,
  boven,
  meer,
  menu,
  doe,
}: {
  kop: Regel[];
  /** De bijdrage in de vorm van de feed; `null` zolang ze laadt (of niet laadde). */
  rij: FeedRij | null;
  totaal: number;
  /** Plat, antwoorden direct onder hun reactie (`antwoord: true`). */
  reacties: Reactie[];
  antwoordAan: string | null;
  invoer: string;
  /** Verandert dit getal, dan krijgt het invoerveld de focus. */
  focus?: number;
  /** Iets op de plek van de bijdrage: laden, fout, of het bewerkformulier. */
  boven?: ReactNode;
  /** Iets na de reacties: "meer reacties". */
  meer?: ReactNode;
  menu: { kop: string; regels: MenuRegel[] } | null;
  doe: BijdrageDoe;
}) {
  const c = useCat();
  const [emojiOpen, setEmojiOpen] = useState<string | null>(null);

  // Eén tik op het beeld doet niets meer (je bent er al); twee tikken is een hartje, zoals in de feed.
  const vorige = useRef(0);
  const tik = () => {
    const nu = Date.now();
    if (nu - vorige.current < 280) {
      vorige.current = 0;
      (doe.dubbel ?? doe.leuk)();
      return;
    }
    vorige.current = nu;
  };
  useEffect(() => setEmojiOpen(null), [reacties.length]);

  const voet = <ReactieBalk antwoordAan={antwoordAan} invoer={invoer} focus={focus} doe={doe} />;

  return (
    <Scherm
      kop={<Kop links="terug" onLinks={doe.terug} regels={kop} rechts={rij ? <Meer onPress={doe.meer} /> : null} />}
      voet={voet}
      laag={
        <GlasBlad open={!!menu} sluit={doe.sluitMenu} kop={menu?.kop ?? ""} label="Handelingen voor deze bijdrage">
          {menu?.regels.map((m) => <GlasRegel key={m.label} label={m.label} gevaar={m.gevaar} onPress={m.doe} />)}
        </GlasBlad>
      }
    >
      {rij ? (
        <Blok
          r={rij}
          pagina
          tik={tik}
          doe={{
            leuk: doe.leuk,
            reacties: doe.reacties,
            doorsturen: () => doe.bericht?.(),
            meer: doe.meer,
            profiel: (g) => doe.profiel?.(g),
          }}
        />
      ) : null}
      {boven}
      {rij ? (
        <>
          <View testID="band" style={{ height: 40 + NAAD, justifyContent: "center", paddingHorizontal: 12, borderTopWidth: NAAD, borderTopColor: c.naad }}>
            <Text accessibilityRole="header" style={[kaartjeTekst, { color: c.label }]}>
              {`Reacties · ${totaal}`}
            </Text>
          </View>
          {reacties.length === 0 ? (
            <View testID="band" style={{ padding: 12, borderTopWidth: NAAD, borderTopColor: c.naad }}>
              <Text style={[tekst(15, 400, 1.4), { color: c.label }]}>Nog geen reacties. Wees de eerste.</Text>
            </View>
          ) : null}
          {reacties.map((r) => (
            <ReactieRij
              key={r.id}
              r={r}
              naad
              emojiOpen={emojiOpen === r.id}
              onEmoji={() => setEmojiOpen((o) => (o === r.id ? null : r.id))}
              onKies={(e) => {
                doe.kies?.(r.id, e);
                setEmojiOpen(null);
              }}
              onLeuk={() => doe.leukReactie(r.id)}
              onAntwoord={() => doe.antwoord(r.id)}
            />
          ))}
          {meer}
          <Naad />
        </>
      ) : null}
    </Scherm>
  );
}

/**
 * De balk onderaan (ontwerp "Bijdrage, licht"): glas zoals de tabbalk, het
 * veld in een vak van het vlak en "Plaats" van 84 in de accentkleur. Wie op
 * een reactie antwoordt, ziet erboven aan wie, met een kruis om te stoppen.
 */
function ReactieBalk({ antwoordAan, invoer, focus, doe }: { antwoordAan: string | null; invoer: string; focus?: number; doe: BijdrageDoe }) {
  const c = useCat();
  const vol = !!invoer.trim();
  return (
    <View style={[{ backgroundColor: c.glas }, wazig(8)]}>
      {antwoordAan ? (
        <View style={{ height: 40, flexDirection: "row", alignItems: "center", paddingLeft: 12, marginTop: NAAD, backgroundColor: c.vlak }}>
          <Text numberOfLines={1} style={[kaartjeTekst, { color: c.inkt, flex: 1 }]}>
            Antwoord aan {antwoordAan}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Stop met antwoorden" onPress={doe.stopAntwoord} style={{ width: 44, height: 40, alignItems: "center", justifyContent: "center" }}>
            <Kruis kleur={c.inkt} />
          </Pressable>
        </View>
      ) : null}
      <View testID="invoerbalk" style={{ height: VOET_ZWEEF, paddingTop: NAAD, flexDirection: "row", alignItems: "stretch", columnGap: NAAD }}>
        <View style={{ flex: 1, minWidth: 0, backgroundColor: c.vlak }}>
          <Veld
            waarde={invoer}
            onWaarde={doe.tekst}
            plaatshouder={antwoordAan ? `Antwoord aan ${antwoordAan}` : "Schrijf een reactie"}
            onStuur={doe.stuur}
            focus={focus}
            style={{ flex: 1, height: "100%", borderWidth: 0, backgroundColor: "transparent", paddingHorizontal: 12 }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !vol }}
          onPress={vol ? doe.stuur : undefined}
          style={{ width: 84, alignItems: "center", justifyContent: "center", backgroundColor: c.accent }}
        >
          <Text style={{ ...letter(600), fontSize: 11, letterSpacing: 1.1, lineHeight: 11 * 1.7, textTransform: "uppercase", color: CATALOGUS.lincInkt }}>Plaats</Text>
        </Pressable>
      </View>
    </View>
  );
}
