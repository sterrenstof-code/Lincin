import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { openProfile } from "@/lib/lincin/desktop";

import { Band, Knop } from "../Delen";
import { Kaartje, type Regel } from "../Kaartje";
import { Kop, Meldingen, Plus, TekstKnop } from "../Kop";
import { Scherm } from "../Scherm";
import { kaartjeTekst, KOP_ZWEEF, NAAD, tekst, titel, useCat, VOET_ZWEEF } from "../stijl";
import { Klopt, Tabbalk, type CatTab } from "../Tabbalk";
import { Rij } from "../Rij";
import { Naad } from "../Vak";
import { Foto, Linc, type Beeld } from "../Voorwerp";

/**
 * De lijstpagina's van catalogus: Gesprekken (02), Events (03), Jij (04),
 * Meldingen (08) en Mijn lincs (12). Alleen weergave; de gegevens komen uit
 * de schermen in app/ (of uit de voorbeelden van de testpagina's).
 */

export type Hoofd = {
  regels: Regel[];
  nieuweMeldingen: number;
  ongelezen: boolean;
  /** Het aantal ongelezen berichten (bij Gesprekken in de tabbalk). */
  berichten?: number;
  /** Nieuwe bijdragen of reacties in de feed. */
  feedNieuw?: boolean;
  meldingen: () => void;
  nieuw: () => void;
  tab: (t: CatTab) => void;
};

function HoofdKop({ h, glas = false }: { h: Hoofd; glas?: boolean }) {
  return (
    <Kop
      glas={glas}
      regels={h.regels}
      rechts={
        <>
          <Meldingen nieuw={h.nieuweMeldingen} onPress={h.meldingen} />
          <Plus onPress={h.nieuw} />
        </>
      }
    />
  );
}

/** Een linc als klein beeld: zijn foto of zijn kleur met initiaal. */
export type LincBeeld = { beeld?: Beeld; kleur?: string | null; initiaal: string; letterKleur?: string };

// ---------------------------------------------------------------
// 02 · Gesprekken
// ---------------------------------------------------------------

export type GesprekRij = {
  id: string;
  naam: string;
  regel: string;
  tijd: string;
  nieuw: number;
  linc: LincBeeld;
  open: () => void;
  lang?: () => void;
};

export function GesprekkenView({ hoofd, rijen, stand, onderaan }: { hoofd: Hoofd; rijen: GesprekRij[]; stand?: string | null; onderaan?: ReactNode }) {
  const c = useCat();
  return (
    // Kop en tabbalk van glas zweven over de lijst (ontwerp "Gesprekken, licht"); de rijen schuiven eronder door.
    <Scherm
      zwevend={{ boven: KOP_ZWEEF, onder: VOET_ZWEEF }}
      kop={<HoofdKop h={hoofd} glas />}
      voet={<Tabbalk glas actief="chats" ongelezen={hoofd.ongelezen} berichten={hoofd.berichten} feedNieuw={hoofd.feedNieuw} onKies={hoofd.tab} />}
    >
      {rijen.map((r) => {
        const vet = r.nieuw > 0;
        return (
          <Band
            key={r.id}
            onPress={r.open}
            label={`${r.naam}${vet ? `, ${r.nieuw} nieuw` : ""}`}
            onLongPress={r.lang}
            hoogte={88}
            style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12 }}
          >
            <Linc maat={56} letterMaat={18} {...r.linc} />
            <View style={{ flex: 1, minWidth: 0, rowGap: 4 }}>
              <Text numberOfLines={1} style={[tekst(16, vet ? 600 : 500), { color: c.inkt }]}>
                {r.naam}
              </Text>
              <Text numberOfLines={1} style={[tekst(13, vet ? 600 : 400), { color: vet ? c.inkt : c.tekstTweede }]}>
                {r.regel}
              </Text>
            </View>
            <View style={{ width: 92, flexShrink: 0 }}>
              <Kaartje
                regels={[
                  { label: "Tijd", waarde: r.tijd },
                  { label: "Nieuw", waarde: vet ? String(r.nieuw) : "—" },
                ]}
              />
            </View>
          </Band>
        );
      })}
      {stand ? <StandRegel tekst={stand} /> : null}
      {onderaan}
      <Naad />
    </Scherm>
  );
}

function StandRegel({ tekst: t }: { tekst: string }) {
  const c = useCat();
  return (
    <Band style={{ padding: 12 }}>
      <Text style={[tekst(15, 400, 1.35), { color: c.tekstTweede }]}>{t}</Text>
    </Band>
  );
}

// ---------------------------------------------------------------
// 03 · Events
// ---------------------------------------------------------------

export type EventRij = {
  id: string;
  dag: string;
  maand: string;
  titel: string;
  regels: Regel[];
  komen: (LincBeeld & { naam: string })[];
  jijKomt: boolean;
  /** Voorbij: geen antwoord meer, alleen het woord. */
  voorbij?: boolean;
  /** Het korte kaartje in de lijst van de telefoon (Waar, Jij); zonder: `regels`. */
  kort?: Regel[];
  open: () => void;
  kom: () => void;
  komNiet: () => void;
};

/**
 * Events (ontwerp "Events, licht"): kop en tabbalk van glas, rechts in de
 * kop alleen + voor een nieuw event. Per event een rij van 112: de dag op
 * een wit blad van 64 × 80, de naam, een kort kaartje (Waar, Jij) en ›.
 * Je antwoord geef je op de eventpagina.
 */
export function EventsView({
  hoofd,
  rijen,
  stand,
  onderaan,
  plan,
}: {
  hoofd: Hoofd;
  rijen: EventRij[];
  stand?: string | null;
  onderaan?: ReactNode;
  /** + in de kop: een nieuw event. */
  plan?: () => void;
}) {
  const c = useCat();
  return (
    <Scherm
      zwevend={{ boven: KOP_ZWEEF, onder: VOET_ZWEEF }}
      kop={<Kop glas regels={hoofd.regels} rechts={<Plus label="Nieuw event" onPress={plan ?? hoofd.nieuw} />} />}
      voet={<Tabbalk glas actief="events" ongelezen={hoofd.ongelezen} berichten={hoofd.berichten} feedNieuw={hoofd.feedNieuw} onKies={hoofd.tab} />}
    >
      {rijen.map((e) => (
        <Band
          key={e.id}
          onPress={e.open}
          label={`${e.titel}, ${e.dag} ${e.maand}`}
          hoogte={112}
          style={{ flexDirection: "row", alignItems: "center", columnGap: 14, paddingHorizontal: 12 }}
        >
          <View testID="voorwerp" style={{ width: 64, height: 80, flexShrink: 0, backgroundColor: c.kaart, alignItems: "center", justifyContent: "center", rowGap: 4 }}>
            <Text style={[titel(34, 0.9), { color: c.inkt }]}>{e.dag}</Text>
            <Text style={[kaartjeTekst, { color: c.inkt }]}>{e.maand}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, rowGap: 8 }}>
            <Text numberOfLines={1} style={[titel(22, 1.1), { color: c.inkt }]}>
              {e.titel}
            </Text>
            <Kaartje regels={e.kort ?? e.regels} />
          </View>
          <Text style={[tekst(18), { color: c.label }]}>›</Text>
        </Band>
      ))}
      {stand ? <StandRegel tekst={stand} /> : null}
      {onderaan}
      <Naad />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 04 · Jij
// ---------------------------------------------------------------

/** Een ingang op Jij: de tekst, de waarde rechts (zonder pijl; de › tekent de rij zelf). */
export type Ingang = { label: string; rechts: string; open: () => void };

/**
 * Jij (ontwerp "Jij, licht"): een hoofdpagina, dus geen pijl en geen knoppen
 * in de kop; het kaartje zegt naam, lincs en sinds. Je foto (120 × 150) met
 * je naam eronder, dan de ingangen als rijen.
 */
export function JijView({ hoofd, beeld, naam, ingangen, onBeeld }: { hoofd: Hoofd; beeld: LincBeeld; naam: string; ingangen: Ingang[]; onBeeld?: () => void }) {
  const c = useCat();
  const foto = beeld.beeld ? <Foto b={120} h={150} beeld={beeld.beeld} /> : <Linc maat={120} letterMaat={40} {...beeld} style={{ height: 150 }} testID="voorwerp" />;
  return (
    <Scherm kop={<Kop regels={hoofd.regels} />} voet={<Tabbalk actief="you" ongelezen={hoofd.ongelezen} berichten={hoofd.berichten} feedNieuw={hoofd.feedNieuw} onKies={hoofd.tab} />}>
      <Band style={{ paddingTop: 24, paddingHorizontal: 12, paddingBottom: 20, alignItems: "center", rowGap: 14 }}>
        {onBeeld ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Profiel en foto bewerken" onPress={onBeeld}>
            {foto}
          </Pressable>
        ) : (
          foto
        )}
        <Text accessibilityRole="header" style={[titel(40, 0.95), { color: c.inkt, alignSelf: "flex-start" }]}>
          {naam}
        </Text>
      </Band>
      {ingangen.map((g) => (
        <Rij key={g.label} label={g.label} waarde={g.rechts} onPress={g.open} />
      ))}
      <Naad />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 08 · Meldingen
// ---------------------------------------------------------------

export type MeldingRij = {
  id: string;
  linc: LincBeeld;
  naam: string;
  /** De gebruikersnaam van wie het deed: beeld en naam gaan naar het profiel. */
  gebruiker?: string | null;
  rest: string;
  tijd: string;
  nieuw: boolean;
  open: () => void;
  /** Een keuze in de regel zelf (een linc-verzoek). */
  keuze?: { ja: string; nee: string; doeJa: () => void; doeNee: () => void };
};

/**
 * Meldingen (ontwerp "Meldingen, licht": Feed › Meldingen). Een kop van
 * glas met ← terug naar de feed; per melding een rij van 72: het beeld van
 * 48, de zin (vet zolang hij nieuw is) en de tijd eronder, een kloppend
 * puntje als hij nieuw is, en ›. Een linc-verzoek heeft zijn keuze eronder.
 */
export function MeldingenView({
  regels,
  terug,
  allesGelezen,
  rijen,
  leeg,
}: {
  regels: Regel[];
  terug: () => void;
  allesGelezen: () => void;
  rijen: MeldingRij[];
  leeg?: string;
}) {
  const c = useCat();
  const nieuw = rijen.some((m) => m.nieuw);
  return (
    <Scherm
      zwevend={{ boven: KOP_ZWEEF, onder: 0 }}
      kop={
        <Kop
          glas
          links="terug"
          onLinks={terug}
          regels={regels}
          // "Alles gelezen" staat niet in het ontwerp; alleen zolang er iets nieuw is, als vak in de kop.
          rechts={
            nieuw ? (
              <View style={{ backgroundColor: c.vlak, justifyContent: "center" }}>
                <TekstKnop tekst="Alles gelezen" onPress={allesGelezen} />
              </View>
            ) : null
          }
        />
      }
    >
      {rijen.map((m) => (
        <View key={m.id}>
          <Band
            onPress={m.open}
            label={`${m.naam}${m.rest}, ${m.tijd}${m.nieuw ? ", nieuw" : ""}`}
            hoogte={72}
            style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12 }}
          >
            {m.gebruiker ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Profiel van ${m.naam}`}
                onPress={(e) => {
                  e.stopPropagation();
                  openProfile(m.gebruiker!);
                }}
                hitSlop={4}
              >
                <Linc maat={48} letterMaat={16} {...m.linc} />
              </Pressable>
            ) : (
              <Linc maat={48} letterMaat={16} {...m.linc} />
            )}
            <View style={{ flex: 1, minWidth: 0, rowGap: 3 }}>
              <Text numberOfLines={1} style={[tekst(16, m.nieuw ? 600 : 500), { color: c.inkt }]}>
                {m.naam}
                {m.rest}
              </Text>
              <Text numberOfLines={1} style={[tekst(13), { color: c.tekstTweede }]}>
                {m.tijd}
              </Text>
            </View>
            {m.nieuw ? <Klopt maat={7} style={{ flexShrink: 0 }} /> : null}
            <Text style={[tekst(18), { color: c.label }]}>›</Text>
          </Band>
          {m.keuze ? (
            <View testID="band" style={{ flexDirection: "row", columnGap: NAAD, backgroundColor: c.naad, borderTopWidth: NAAD, borderTopColor: c.naad }}>
              <Knop tekst={m.keuze.ja} pijl hoogte={48} onPress={m.keuze.doeJa} style={{ flex: 1 }} />
              <Knop tekst={m.keuze.nee} soort="vlak" hoogte={48} onPress={m.keuze.doeNee} style={{ flex: 1 }} />
            </View>
          ) : null}
        </View>
      ))}
      {rijen.length === 0 && leeg ? (
        <Band style={{ padding: 12 }}>
          <Text style={[tekst(15, 400, 1.35), { color: c.tekstTweede }]}>{leeg}</Text>
        </Band>
      ) : null}
      <Naad />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 12 · Mijn lincs
// ---------------------------------------------------------------

export type LincVak = {
  id: string;
  naam: string;
  nieuw: string;
  linc: LincBeeld;
  open: () => void;
  /** De gebruikersnaam en het jaar waarin jullie lincs werden (de rijen van "Mijn lincs, licht"). */
  gebruiker?: string | null;
  sinds?: string;
};

/**
 * Mijn lincs (ontwerp "Mijn lincs, licht"): een subpagina van Jij, met ← en
 * + in de kop. Elke linc een rij van 72: zijn vierkant van 48, naam en
 * gebruikersnaam, rechts sinds wanneer (of hoeveel nieuwe bijdragen) en ›.
 * Verzoeken die op jou wachten staan er als rij boven.
 */
export function LincsView({
  regels,
  terug,
  toevoegen,
  lincs,
  verzoeken,
}: {
  regels: Regel[];
  terug: () => void;
  toevoegen: () => void;
  lincs: LincVak[];
  /** Hoeveel verzoeken op jou wachten; ze staan bij het toevoegen. */
  verzoeken?: number;
}) {
  const c = useCat();
  return (
    <Scherm kop={<Kop links="terug" onLinks={terug} regels={regels} rechts={<Plus label="Linc toevoegen" onPress={toevoegen} />} />}>
      {verzoeken ? <Rij label="Verzoeken" waarde={`${verzoeken} ${verzoeken === 1 ? "wacht" : "wachten"} op jou`} onPress={toevoegen} /> : null}
      {lincs.map((l) => {
        const nieuw = l.nieuw && l.nieuw !== "—";
        return (
          <Band
            key={l.id}
            hoogte={72}
            onPress={l.open}
            label={`${l.naam}${nieuw ? `, ${l.nieuw} nieuw` : ""}`}
            style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12 }}
          >
            <Linc maat={48} letterMaat={16} {...l.linc} />
            <View style={{ flex: 1, minWidth: 0, rowGap: 3 }}>
              <Text numberOfLines={1} style={[tekst(16, 500), { color: c.inkt }]}>
                {l.naam}
              </Text>
              {l.gebruiker ? (
                <Text numberOfLines={1} style={[tekst(13), { color: c.tekstTweede }]}>
                  {l.gebruiker}
                </Text>
              ) : null}
            </View>
            {/* Nieuwe bijdragen gaan voor; anders sinds wanneer, zoals in het ontwerp. */}
            {nieuw ? (
              <Text style={[kaartjeTekst, { color: c.inkt }]}>{l.nieuw} nieuw</Text>
            ) : l.sinds ? (
              <Text style={[kaartjeTekst, { color: c.label }]}>sinds {l.sinds}</Text>
            ) : null}
            <Text style={[tekst(18), { color: c.label }]}>›</Text>
          </Band>
        );
      })}
      {lincs.length === 0 ? <Rij label="Linc toevoegen" waarde="Nog geen lincs" onPress={toevoegen} /> : null}
      <Naad />
    </Scherm>
  );
}

