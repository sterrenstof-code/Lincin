import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { MentionsText } from "@/components/MentionsText";

import { GlasBlad, GlasRegel } from "../Blad";
import { Band } from "../Delen";
import { Kaartje, type Regel } from "../Kaartje";
import { Kop, Meer, TekstKnop } from "../Kop";
import { Scherm } from "../Scherm";
import { kaartjeTekst, NAAD, tekst, titel, useCat } from "../stijl";
import { Taakbalk } from "../Taakbalk";
import { Naad, Raster, Vak } from "../Vak";
import { Foto, Linc } from "../Voorwerp";
import type { LincBeeld } from "./LijstViews";

/**
 * Een event (ontwerp "Event, licht": Events › Event).
 *
 * Een kop van glas (Events · Event, Wanneer, Waar) met ⋯ voor wat je met
 * het event kunt doen. Daaronder de naam groot (40), het kaartje Van,
 * Gasten, Status, en de gasten als rijen met hun antwoord. Onderaan de
 * taakbalk: je antwoord links, "Kan niet" en "Ik kom" rechts. De bijdragen
 * van het event staan onder de gasten, in het raster van de home.
 */

export type EventBijdrage = {
  id: string;
  /** Een foto, een video (als voorwerp) of een tekst/link. */
  voorwerp: ReactNode;
  regels: Regel[];
  label: string;
  open?: () => void;
  verwijder?: () => void;
};

export type EventHandeling = { label: string; doe: () => void; uit?: boolean; gevaar?: boolean };

export type EventGast = LincBeeld & {
  naam: string;
  /** Wat hij antwoordde: "komt", "misschien", "nog geen antwoord" (met "gastheer" ervoor). */
  status: string;
  open?: () => void;
};

export function EventView({
  terug,
  wanneer,
  waar,
  cover,
  titelTekst,
  regels,
  omschrijving,
  gasten,
  antwoord,
  kom,
  kanNiet,
  voorbij,
  voegToe,
  voegToeTekst,
  voegToeUit,
  handelingen,
  fout,
  melding,
  bijdragen,
  leeg,
  lagen,
}: {
  terug: () => void;
  wanneer: string;
  waar: string;
  cover?: { beeld: string; open: () => void } | null;
  titelTekst: string;
  /** Het kaartje onder de naam: Van, Gasten, Status. */
  regels: Regel[];
  omschrijving?: string | null;
  gasten: EventGast[];
  antwoord: "yes" | "maybe" | null;
  kom: () => void;
  /** "Kan niet": je antwoord weg. */
  kanNiet: () => void;
  voorbij: boolean;
  voegToe: () => void;
  voegToeTekst: string;
  voegToeUit?: boolean;
  /** Wat achter ⋯ staat: Misschien, Kopieer link, Uitnodigen, Bewerk, Instellingen. */
  handelingen: EventHandeling[];
  fout?: string | null;
  melding: string;
  bijdragen: EventBijdrage[];
  /** Tekst als er (nog) niets te zien is: vergrendeld of leeg. */
  leeg?: { titel: string; tekst: string } | null;
  /** Bladen die over het scherm schuiven (instellingen, toevoegen). */
  lagen?: ReactNode;
}) {
  const c = useCat();
  const [menu, setMenu] = useState(false);
  const stand = voorbij ? "Voorbij" : antwoord === "yes" ? "Je komt" : antwoord === "maybe" ? "Misschien" : "Nog niet geantwoord";
  const kop = (
    <Kop
      links="terug"
      onLinks={terug}
      regels={[
        { label: "Events", waarde: "Event" },
        { label: "Wanneer", waarde: wanneer },
        { label: "Waar", waarde: waar },
      ]}
      rechts={<Meer onPress={() => setMenu(true)} />}
    />
  );
  const voet = (
    <Taakbalk
      tekst={stand}
      knoppen={[
        { label: "Kan niet", soort: "stil", onPress: kanNiet, uit: voorbij },
        { label: "Ik kom", soort: "hoofd", onPress: kom, uit: voorbij || antwoord === "yes" },
      ]}
    />
  );
  const kop40 = { height: 40 + NAAD, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, paddingLeft: 12 };

  return (
    <Scherm
      kop={kop}
      voet={voet}
      laag={
        <>
          <GlasBlad open={menu} sluit={() => setMenu(false)} kop={titelTekst} label="Handelingen voor dit event">
            {handelingen.map((h) => (
              <GlasRegel
                key={h.label}
                label={h.label}
                gevaar={h.gevaar}
                onPress={() => {
                  setMenu(false);
                  // Eerst het blad dicht; een blad dat meteen erna opent (Instellingen, Voeg toe) botst er anders mee.
                  if (!h.uit) setTimeout(h.doe, 60);
                }}
              />
            ))}
          </GlasBlad>
          {lagen}
        </>
      }
    >
      <Band style={{ paddingTop: 28, paddingHorizontal: 12, paddingBottom: 20, rowGap: 16 }}>
        {cover ? (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={titelTekst} onPress={cover.open} style={{ alignSelf: "center" }}>
            <Foto b={250} h={300} beeld={cover.beeld} />
          </Pressable>
        ) : null}
        <Text accessibilityRole="header" style={[titel(40, 0.95), { color: c.inkt }]}>
          {titelTekst}
        </Text>
        <Kaartje regels={regels} />
        {omschrijving ? <MentionsText text={omschrijving} style={[tekst(15, 400, 1.35), { color: c.inkt }]} /> : null}
      </Band>

      <Band style={kop40}>
        <Text accessibilityRole="header" style={[kaartjeTekst, { color: c.label }]}>
          Gasten
        </Text>
      </Band>
      {gasten.map((g, i) => (
        <Band
          key={`${g.naam}-${i}`}
          hoogte={72}
          onPress={g.open}
          label={g.open ? `${g.naam}, ${g.status}` : undefined}
          style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12 }}
        >
          <Linc maat={48} letterMaat={16} {...g} />
          <View style={{ flex: 1, minWidth: 0, rowGap: 3 }}>
            <Text numberOfLines={1} style={[tekst(16, 500), { color: c.inkt }]}>
              {g.naam}
            </Text>
            <Text numberOfLines={1} style={[tekst(13), { color: c.tekstTweede }]}>
              {g.status}
            </Text>
          </View>
        </Band>
      ))}

      {fout ? (
        <Band style={{ padding: 12 }}>
          <Text style={[tekst(15, 400, 1.35), { color: c.gevaar }]}>{fout}</Text>
        </Band>
      ) : null}

      {/* De bijdragen van het event: een kop van 40 zoals Gasten, met "Voeg toe" rechts. */}
      <Band style={kop40}>
        <Text accessibilityRole="header" style={[kaartjeTekst, { color: c.label }]}>
          {`Bijdragen · ${bijdragen.length}`}
        </Text>
        <View style={{ opacity: voegToeUit ? 0.4 : 1 }} pointerEvents={voegToeUit ? "none" : "auto"}>
          <TekstKnop tekst={voegToeTekst} onPress={voegToe} />
        </View>
      </Band>
      {leeg ? (
        <Band style={{ padding: 12, rowGap: 6 }}>
          <Text style={[tekst(16, 500), { color: c.inkt }]}>{leeg.titel}</Text>
          <Text style={[tekst(14, 400, 1.35), { color: c.tekstTweede }]}>{leeg.tekst}</Text>
        </Band>
      ) : (
        <Raster>
          {bijdragen.map((b) => (
            <Vak key={b.id} hoogte={248} regels={b.regels} label={b.label} onPress={b.open} onLongPress={b.verwijder}>
              {b.voorwerp}
            </Vak>
          ))}
        </Raster>
      )}
      <Band style={{ padding: 12 }}>
        <Text style={[tekst(13, 400, 1.35), { color: c.tekstTweede }]}>{melding}</Text>
      </Band>
      <Naad />
    </Scherm>
  );
}
