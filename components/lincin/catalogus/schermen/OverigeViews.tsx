import { useState, type ReactNode } from "react";
import { Platform, Pressable, Text, TextInput, View, type TextStyle, type ViewStyle } from "react-native";

import { Band, Knop, Schakelaar } from "../Delen";
import { GlasBlad, GlasRegel } from "../Blad";
import { Kaartje, type Regel } from "../Kaartje";
import { Kop, Meer } from "../Kop";
import { Speel } from "../Pictogram";
import { GroepKop, KeuzeBlad, Rij, SchakelRij } from "../Rij";
import { Scherm } from "../Scherm";
import { KAARTJE_REGEL, kaartjeTekst, letter, NAAD, tekst, titel, useCat, VOET_ZWEEF, wazig } from "../stijl";
import { Taakbalk, type Staat } from "../Taakbalk";
import { Naad, Raster, Vak } from "../Vak";
import { Foto, Golf, Linc, type Beeld } from "../Voorwerp";
import type { LincBeeld } from "./LijstViews";

/**
 * De overige pagina's van catalogus: Profiel van een vriend (06), Open
 * gesprek (07), Nieuwe bijdrage in twee stappen (09, 10), Instellingen (11)
 * en de soorten inhoud (19).
 */

// ---------------------------------------------------------------
// 06 · Profiel van een vriend
// ---------------------------------------------------------------

/**
 * Een bijdrage op het profiel. In het raster van drie toont het vak de foto
 * (`beeld`), de kleur (`kleur`), of anders de titel op een blad; `voorwerp`
 * en `regels` blijven voor wie het hele vak tekent (desktop, 3e).
 */
export type ProfielStuk = { id: string; voorwerp: ReactNode; regels: Regel[]; label: string; open: () => void; beeld?: Beeld; cacheKey?: string; kleur?: string };

/**
 * Profiel van een linc (ontwerp "Profiel, licht"): ← en ⋯ in de kop, zijn
 * vierkant van 120 met de naam eronder, de bio, dan "Bijdragen" als raster
 * van drie (150 hoog). Onderaan de balk van glas: "Schrijf een bericht"
 * (`bericht`), of de knoppen die bij wie hij is horen (Accepteer, Linc
 * toevoegen…). `rijen`: wat er nog kan (Samen plannen).
 */
export function ProfielView({
  kop,
  terug,
  meer,
  beeld,
  naam,
  bio,
  knoppen,
  bericht,
  rijen = [],
  stukken,
  stand,
}: {
  kop: Regel[];
  terug: () => void;
  meer?: () => void;
  beeld: LincBeeld;
  naam: string;
  bio: string;
  /** De knoppen in de balk onderaan: de eerste in inkt, de rest als vlak. */
  knoppen: { tekst: string; doe: () => void }[];
  /** Een gesprek met hem: de balk zegt dan "Schrijf een bericht". */
  bericht?: () => void;
  rijen?: { label: string; waarde?: string; doe: () => void }[];
  stukken: ProfielStuk[];
  /** Een regel op de plek van de bijdragen (laden, nog niets). */
  stand?: string | null;
}) {
  const c = useCat();
  const drietal: ProfielStuk[][] = [];
  for (let i = 0; i < stukken.length; i += 3) drietal.push(stukken.slice(i, i + 3));
  const voet =
    bericht || knoppen.length ? (
      <View style={[{ height: VOET_ZWEEF, paddingTop: NAAD, flexDirection: "row", alignItems: "stretch", columnGap: NAAD, backgroundColor: c.glas }, wazig(8)]}>
        {bericht ? (
          <Pressable accessibilityRole="button" onPress={bericht} style={{ flex: 1, minWidth: 0, justifyContent: "center", paddingHorizontal: 12, backgroundColor: c.vlak }}>
            <Text numberOfLines={1} style={[tekst(15), { color: c.tekstTweede }]}>
              Schrijf een bericht
            </Text>
          </Pressable>
        ) : (
          knoppen.map((k, i) => (
            <Pressable
              key={k.tekst}
              accessibilityRole="button"
              onPress={k.doe}
              style={{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, backgroundColor: i === 0 ? c.inkt : c.vlak }}
            >
              <Text numberOfLines={1} style={{ ...letter(600), fontSize: 11, letterSpacing: 1.1, lineHeight: 11 * 1.7, textTransform: "uppercase", color: i === 0 ? c.tekstOpInkt : c.inkt }}>
                {k.tekst}
              </Text>
            </Pressable>
          ))
        )}
      </View>
    ) : undefined;
  return (
    <Scherm kop={<Kop links="terug" onLinks={terug} regels={kop} rechts={meer ? <Meer onPress={meer} /> : undefined} />} voet={voet}>
      {/* De naam staat volledig over de breedte (op meer regels als het moet), de bio eronder. */}
      <Band style={{ paddingTop: 24, paddingHorizontal: 12, paddingBottom: 20, alignItems: "center", rowGap: 14 }}>
        {beeld.beeld ? <Foto b={120} h={120} beeld={beeld.beeld} /> : <Linc maat={120} letterMaat={40} {...beeld} testID="voorwerp" />}
        <Text accessibilityRole="header" style={[titel(40, 0.95), { color: c.inkt, alignSelf: "stretch" }]}>
          {naam}
        </Text>
        {bio ? <Text style={[tekst(15, 400, 1.4), { color: c.tekstTweede, alignSelf: "stretch" }]}>{bio}</Text> : null}
      </Band>
      {rijen.map((r) => (
        <Rij key={r.label} label={r.label} waarde={r.waarde} onPress={r.doe} />
      ))}
      {stukken.length || stand ? <GroepKop titel="Bijdragen" /> : null}
      {stand ? (
        <Band style={{ padding: 12 }}>
          <Text style={[tekst(15, 400, 1.35), { color: c.tekstTweede }]}>{stand}</Text>
        </Band>
      ) : null}
      {drietal.length ? (
        <View style={{ backgroundColor: c.naad, rowGap: NAAD }}>
          {drietal.map((rij, i) => (
            <View key={i} style={{ flexDirection: "row", columnGap: NAAD }}>
              {[0, 1, 2].map((j) => {
                const s = rij[j];
                if (!s) return <View key={j} style={{ flex: 1 }} />;
                return (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={s.label}
                    onPress={s.open}
                    style={{ flex: 1, minWidth: 0, height: 150, overflow: "hidden", backgroundColor: s.kleur ?? (s.beeld ? c.plaatshouder : c.kaart) }}
                  >
                    {s.beeld ? (
                      <Foto b={0} h={150} beeld={s.beeld} cacheKey={s.cacheKey} style={{ width: "100%" }} />
                    ) : s.kleur ? null : (
                      <View style={{ flex: 1, padding: 10, justifyContent: "space-between" }}>
                        <Text numberOfLines={5} style={[tekst(13, 400, 1.3), { color: c.inkt }]}>
                          {s.label}
                        </Text>
                        <Text numberOfLines={1} style={[kaartjeTekst, { color: c.label }]}>
                          {s.regels.find((r) => r.label === "Soort")?.waarde ?? ""}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
      <Naad />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 07 · Open gesprek
// ---------------------------------------------------------------

// De maten van het ontwerp gelden voor de inhoud; de marge komt erbij.

export type Bericht =
  | { soort: "dag"; id: string; tekst: string }
  | { soort: "tekst"; id: string; mijn: boolean; tekst: string; onder?: string }
  | { soort: "bijdrage"; id: string; mijn: boolean; beeld: Beeld; regels: Regel[]; open: () => void }
  | { soort: "spraak"; id: string; mijn: boolean; golf: number[]; duur: string; speelt: boolean; speel: () => void };

export function GesprekView({
  kop,
  avatar,
  terug,
  meer,
  berichten,
  invoer,
}: {
  kop: Regel[];
  avatar: LincBeeld;
  terug: () => void;
  meer?: () => void;
  berichten: Bericht[];
  /** De invoerregel; een gesprek levert zijn eigen veld (zie app/chat). */
  invoer: ReactNode;
}) {
  const c = useCat();
  return (
    <Scherm
      kop={
        <>
          <Kop links="terug" onLinks={terug} avatar={<Linc maat={36} letterMaat={12} {...avatar} />} regels={kop} rechts={meer ? <Meer onPress={meer} /> : undefined} />
          <Naad />
        </>
      }
      voet={invoer}
    >
      {berichten.map((b) => {
        if (b.soort === "dag") {
          return (
            <View key={b.id} style={{ height: 36, alignItems: "center", justifyContent: "center" }}>
              <Text style={[kaartjeTekst, { color: c.label }]}>{b.tekst}</Text>
            </View>
          );
        }
        if (b.soort === "tekst") {
          return (
            <View key={b.id} style={{ alignItems: b.mijn ? "flex-end" : "flex-start", rowGap: 4, paddingHorizontal: 12 }}>
              <View style={{ maxWidth: 270 + 24, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: b.mijn ? c.inkt : c.kaart }}>
                <Text selectable style={[tekst(15, 400, 1.35), { color: b.mijn ? c.tekstOpInkt : c.inkt }]}>
                  {b.tekst}
                </Text>
              </View>
              {b.onder ? <Text style={[kaartjeTekst, { color: c.label }]}>{b.onder}</Text> : null}
            </View>
          );
        }
        if (b.soort === "bijdrage") {
          return (
            <View key={b.id} style={{ paddingVertical: 8, paddingHorizontal: 12, alignItems: b.mijn ? "flex-end" : "flex-start" }}>
              <Pressable accessibilityRole="link" onPress={b.open} style={{ width: 230 + 20, backgroundColor: c.kaart, padding: 10, flexDirection: "row", columnGap: 10, alignItems: "flex-end" }}>
                <Foto b={84} h={106} beeld={b.beeld} />
                <Kaartje regels={b.regels} />
              </Pressable>
            </View>
          );
        }
        return (
          <View key={b.id} style={{ paddingVertical: 8, paddingHorizontal: 12, alignItems: b.mijn ? "flex-end" : "flex-start" }}>
            <View style={{ width: 250 + 20, backgroundColor: c.kaart, padding: 10, flexDirection: "row", alignItems: "center", columnGap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={b.speelt ? "Pauzeer spraakbericht" : "Speel spraakbericht af"}
                onPress={b.speel}
                style={{ width: 44, height: 44, flexShrink: 0, backgroundColor: c.inkt, alignItems: "center", justifyContent: "center" }}
              >
                <Speel kleur={c.tekstOpInkt} />
              </Pressable>
              <Golf hoogtes={b.golf} kleur={c.inkt} hoogte={34} />
              <Text style={[kaartjeTekst, { color: c.inkt }]}>{b.duur}</Text>
            </View>
          </View>
        );
      })}
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 09 · Nieuwe bijdrage, stap 1: de soort
// ---------------------------------------------------------------

export type Soort = "foto" | "tekst" | "poll" | "muziek" | "kleur" | "link" | "plek" | "spraak";

const GOLF_KLEIN = [8, 16, 26, 14, 30, 20, 10, 24, 34, 18];

/** Het voorwerp van een soort, als keuze. */
export function SoortTeken({ soort, beeld }: { soort: Soort; beeld?: Beeld }) {
  const c = useCat();
  switch (soort) {
    case "foto":
      return <Foto b={60} h={76} beeld={beeld} />;
    case "tekst":
      return <Text testID="voorwerp" style={[titel(52, 1), { color: c.inkt }]}>Aa</Text>;
    case "poll":
      return (
        <View testID="voorwerp" style={{ width: 84, rowGap: 6 }}>
          <View style={{ height: 14, width: "100%", backgroundColor: c.inkt }} />
          <View style={{ height: 14, width: "60%", backgroundColor: c.inkt }} />
        </View>
      );
    case "muziek":
      return (
        <View testID="voorwerp" style={{ width: 60, height: 60, borderWidth: 1, borderColor: c.inkt, alignItems: "center", justifyContent: "center" }}>
          <Speel maat={18} kleur={c.inkt} />
        </View>
      );
    case "kleur":
      return <View testID="voorwerp" style={{ width: 60, height: 76, backgroundColor: c.accent }} />;
    case "link":
      return <Text testID="voorwerp" style={[titel(52, 1), { color: c.inkt }]}>↗</Text>;
    case "plek":
      return <View testID="voorwerp" style={{ width: 22, height: 22, backgroundColor: c.inkt, transform: [{ rotate: "45deg" }] }} />;
    case "spraak":
      return (
        <View testID="voorwerp" style={{ flexDirection: "row" }}>
          <Golf hoogtes={GOLF_KLEIN} kleur={c.inkt} hoogte={40} tussen={4} />
        </View>
      );
  }
}

/** Een soort in het raster van stap 1: de sleutel (in het kaartje) en het woord. */
export type SoortKeuze = { key: string; naam: string };

/**
 * Stap 1 (ontwerp "Nieuwe bijdrage, licht"): een taak met ✕, een raster van
 * twee kolommen met per soort een vak van 150 (het woord groot, onderaan
 * het kaartje), en onderaan de taakbalk: "Gekozen: foto" en Volgende. De
 * gekozen soort heeft een kader van 2 in inkt.
 */
export function NieuwSoortView({
  kop,
  sluit,
  soorten,
  gekozen,
  kies,
  verder,
  laag,
}: {
  kop: Regel[];
  sluit: () => void;
  soorten: SoortKeuze[];
  gekozen: string;
  kies: (s: string) => void;
  verder: () => void;
  /** Wat over het scherm ligt (het blad Weggooien?). */
  laag?: ReactNode;
}) {
  const c = useCat();
  const rijen: SoortKeuze[][] = [];
  for (let i = 0; i < soorten.length; i += 2) rijen.push(soorten.slice(i, i + 2));
  return (
    <Scherm
      kop={<Kop links="sluiten" onLinks={sluit} regels={kop} />}
      voet={<Taakbalk staat="gelukt" tekst={`Gekozen: ${gekozen}`} knoppen={[{ label: "Volgende", onPress: verder, breed: 128 }]} />}
      laag={laag}
    >
      <View style={{ backgroundColor: c.naad, paddingVertical: NAAD, rowGap: NAAD }}>
        {rijen.map((rij) => (
          <View key={rij[0].key} style={{ flexDirection: "row", columnGap: NAAD }}>
            {rij.map((s) => {
              const aan = s.key === gekozen;
              return (
                <Pressable
                  key={s.key}
                  testID="vak"
                  accessibilityRole="button"
                  accessibilityLabel={s.naam}
                  accessibilityState={{ selected: aan }}
                  {...({ "aria-pressed": aan } as object)}
                  onPress={() => kies(s.key)}
                  style={
                    {
                      flex: 1,
                      minWidth: 0,
                      height: 150,
                      padding: 12,
                      justifyContent: "space-between",
                      backgroundColor: c.vlak,
                      ...(aan ? { outlineColor: c.inkt, outlineStyle: "solid", outlineWidth: 2, outlineOffset: -2 } : null),
                    } as ViewStyle
                  }
                >
                  <Text style={{ ...letter(300), fontSize: 26, letterSpacing: -0.04 * 26, color: c.inkt }}>{s.naam}</Text>
                  <Kaartje regels={[{ label: "Soort", waarde: s.key }]} />
                </Pressable>
              );
            })}
            {/* Een halve rij: de lege helft is vlak. */}
            {rij.length === 1 ? <View style={{ flex: 1, backgroundColor: c.vlak }} /> : null}
          </View>
        ))}
      </View>
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 10 · Nieuwe bijdrage, stap 2: het formulier
// ---------------------------------------------------------------

export type Veldregel =
  | { soort: "invoer"; label: string; waarde: string; plaatshouder: string; zet: (v: string) => void; regels?: number }
  | { soort: "keuze"; label: string; waarde: string; open: () => void }
  | { soort: "schakelaar"; label: string; waarde: string; aan: boolean; zet: (v: boolean) => void };

/** Een regel van het formulier: hetzelfde kaartje, nu invulbaar (86 | waarde | pijl of schakelaar). */
export function FormRegel({ r }: { r: Veldregel }) {
  const c = useCat();
  const label = <Text style={[kaartjeTekst, { color: c.label, width: 86 }]}>{r.label}</Text>;
  const vorm = { flexDirection: "row" as const, alignItems: "center" as const, paddingHorizontal: 12 };
  if (r.soort === "invoer") {
    return (
      <Band hoogte={60} style={vorm}>
        {label}
        <TextInput
          value={r.waarde}
          onChangeText={r.zet}
          placeholder={r.plaatshouder}
          placeholderTextColor={c.tekstTweede}
          accessibilityLabel={r.label}
          style={
            {
              flex: 1,
              minWidth: 0,
              height: 44,
              borderBottomWidth: 1,
              borderBottomColor: c.inkt,
              backgroundColor: "transparent",
              color: c.inkt,
              paddingHorizontal: 2,
              paddingVertical: 1,
              ...tekst(16),
              ...(Platform.OS === "web" ? { outlineStyle: "none" } : null),
            } as unknown as TextStyle
          }
        />
      </Band>
    );
  }
  if (r.soort === "keuze") {
    return (
      <Band hoogte={60} onPress={r.open} label={`${r.label}: ${r.waarde}`} style={vorm}>
        {label}
        <Text style={[tekst(16), { color: c.inkt, flex: 1 }]}>{r.waarde}</Text>
        <Text style={[tekst(16), { color: c.inkt }]}>→</Text>
      </Band>
    );
  }
  return (
    <Band hoogte={60} style={vorm}>
      {label}
      <Text style={[tekst(16), { color: c.inkt, flex: 1 }]}>{r.waarde}</Text>
      <Schakelaar aan={r.aan} onWissel={r.zet} label={r.label} />
    </Band>
  );
}

/**
 * Stap 2 (ontwerp "Nieuwe bijdrage, stap 2"): dezelfde taak met ✕, de
 * inhoud in banden met een naad erboven (het beeld, de velden, Wie ziet
 * dit), en onderaan de taakbalk: ← Vorige, de staat en Plaats. Terwijl hij
 * plaatst wachten beide knoppen en klopt het puntje.
 */
export function NieuwFotoView({
  kop,
  sluit,
  vorige,
  plaats,
  kanPlaatsen,
  staat = "rust",
  staatTekst = "Nog niet geplaatst",
  children,
  laag,
}: {
  kop: Regel[];
  sluit: () => void;
  vorige: () => void;
  plaats: () => void;
  kanPlaatsen: boolean;
  staat?: Staat;
  staatTekst?: string;
  children: ReactNode;
  /** Wat over het scherm ligt (het blad Weggooien?, Wie ziet dit). */
  laag?: ReactNode;
}) {
  return (
    <Scherm
      kop={<Kop links="sluiten" onLinks={sluit} regels={kop} />}
      voet={
        <Taakbalk
          staat={staat}
          tekst={staatTekst}
          links={{ label: "← Vorige", onPress: vorige, soort: "stil", uit: staat === "bezig" }}
          knoppen={[{ label: "Plaats", onPress: plaats, soort: "accent", uit: !kanPlaatsen }]}
        />
      }
      laag={laag}
    >
      {children}
      <Naad />
    </Scherm>
  );
}

/** Het voorwerp van stap 2 (de gekozen foto, 250 × 300) in het midden van een band. */
export function NieuwVoorwerp({ children }: { children: ReactNode }) {
  const c = useCat();
  return <View style={{ flexShrink: 0, alignItems: "center", paddingTop: 20, paddingBottom: 12, borderTopWidth: NAAD, borderTopColor: c.naad }}>{children}</View>;
}

/** Een veld van stap 2: het label klein erboven, de invoer van 16 zonder lijn. */
export function NieuwVeld({
  label,
  waarde,
  zet,
  plaatshouder,
  meer = false,
}: {
  label: string;
  waarde: string;
  zet: (v: string) => void;
  plaatshouder: string;
  /** Meer regels (de tekst van een tekstbijdrage). */
  meer?: boolean;
}) {
  const c = useCat();
  return (
    <View style={{ flexShrink: 0, rowGap: 6, paddingVertical: 14, paddingHorizontal: 12, borderTopWidth: NAAD, borderTopColor: c.naad }}>
      <Text style={[kaartjeTekst, { color: c.label }]}>{label}</Text>
      <TextInput
        value={waarde}
        onChangeText={zet}
        placeholder={plaatshouder}
        placeholderTextColor={c.tekstTweede}
        accessibilityLabel={label}
        multiline={meer}
        style={
          {
            ...(meer ? { minHeight: 120, paddingVertical: 12, textAlignVertical: "top" } : { height: 44, paddingVertical: 0 }),
            paddingHorizontal: 0,
            borderWidth: 0,
            backgroundColor: "transparent",
            color: c.inkt,
            ...tekst(16),
            ...(Platform.OS === "web" ? { outlineStyle: "none" } : null),
          } as unknown as TextStyle
        }
      />
    </View>
  );
}

/**
 * Een keuze van stap 2 (Wie ziet dit): 60 hoog, de vraag links, het
 * antwoord als kaartje en ›. Met `rechts` een schakelaar in plaats van het
 * antwoord; zonder `open` en `rechts` alleen het antwoord.
 */
export function NieuwKeuze({ label, waarde, voor, open, rechts }: { label: string; waarde?: string; voor?: ReactNode; open?: () => void; rechts?: ReactNode }) {
  const c = useCat();
  const inhoud = (
    <>
      <Text numberOfLines={1} style={[tekst(16), { flex: 1, minWidth: 0, color: c.inkt }]}>
        {label}
      </Text>
      {voor}
      {waarde ? (
        <Text numberOfLines={1} style={[kaartjeTekst, { color: c.label, maxWidth: 170 }]}>
          {waarde}
        </Text>
      ) : null}
      {rechts ?? (open ? <Text style={[tekst(18), { color: c.label }]}>›</Text> : null)}
    </>
  );
  const vorm = { height: 60 + NAAD, flexShrink: 0, flexDirection: "row" as const, alignItems: "center" as const, columnGap: 12, paddingHorizontal: 12, borderTopWidth: NAAD, borderTopColor: c.naad };
  return open ? (
    <Pressable accessibilityRole="button" accessibilityLabel={waarde ? `${label}: ${waarde}` : label} onPress={open} style={vorm}>
      {inhoud}
    </Pressable>
  ) : (
    <View style={vorm}>{inhoud}</View>
  );
}

/**
 * Weggooien? (ontwerp "Weggooien, licht"): het blad van glas dat ✕ opent
 * als er iets is ingevuld. Weggooien in de gevarenkleur, Verder schrijven
 * sluit het blad.
 */
export function WeggooienBlad({ open, sluit, weggooien, uitleg }: { open: boolean; sluit: () => void; weggooien: () => void; uitleg: string }) {
  const c = useCat();
  return (
    <GlasBlad open={open} sluit={sluit} kop="Bijdrage weggooien?">
      <Text style={[tekst(15, 400, 1.4), { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 16, color: c.tekstTweede }]}>{uitleg}</Text>
      <GlasRegel label="Weggooien" gevaar onPress={weggooien} />
      <GlasRegel label="Verder schrijven" onPress={sluit} />
    </GlasBlad>
  );
}

// ---------------------------------------------------------------
// 11 · Instellingen
// ---------------------------------------------------------------

export type Instelling =
  | { soort: "groep"; titel: string }
  | { soort: "regel"; label: string; waarde: string; open?: () => void; pijl?: boolean; gevaar?: boolean }
  | { soort: "schakelaar"; label: string; waarde: string; aan: boolean; zet: (v: boolean) => void }
  | { soort: "keuze"; label: string; opties: { label: string; aan: boolean; kies: () => void }[] };

/**
 * Instellingen (ontwerp "Instellingen, licht"): een subpagina van Jij. De
 * groepen met een kop van 40, de regels als rijen van 60: de tekst links,
 * de waarde in kaartjesletter rechts en ›. Een keuze (thema, stand, taal)
 * toont wat gekozen is en opent een blad met de opties; een schakelaar
 * staat rechts in zijn rij. `laag`: het blad Uitloggen?.
 */
export function InstellingenView({ kop, terug, regels, laag }: { kop: Regel[]; terug: () => void; regels: Instelling[]; laag?: ReactNode }) {
  const [keuze, setKeuze] = useState<number | null>(null);
  const open = keuze !== null ? regels[keuze] : null;
  return (
    <Scherm kop={<Kop links="terug" onLinks={terug} regels={kop} />} laag={laag}>
      {regels.map((r, i) => {
        if (r.soort === "groep") return <GroepKop key={i} titel={r.titel} />;
        if (r.soort === "keuze") {
          return <Rij key={i} label={r.label} waarde={r.opties.find((o) => o.aan)?.label ?? ""} onPress={() => setKeuze(i)} />;
        }
        if (r.soort === "schakelaar") return <SchakelRij key={i} label={r.label} uitleg={r.waarde} aan={r.aan} zet={r.zet} />;
        // Een regel zonder handeling (Versleuteling) of die zelf de handeling is (Uitloggen) heeft geen ›.
        return <Rij key={i} label={r.label} waarde={r.waarde} onPress={r.open} gevaar={r.gevaar} pijl={r.pijl ?? (!!r.open && !r.gevaar)} />;
      })}
      <Naad />
      <KeuzeBlad open={open?.soort === "keuze"} sluit={() => setKeuze(null)} kop={open?.soort === "keuze" ? open.label : ""} opties={open?.soort === "keuze" ? open.opties : []} />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// 19 · Soorten inhoud en hun toestand
// ---------------------------------------------------------------

export function SoortenView({ kop, terug, vakken }: { kop: Regel[]; terug: () => void; vakken: { key: string; voorwerp: ReactNode; regels: Regel[] }[] }) {
  return (
    <Scherm kop={<Kop links="terug" onLinks={terug} regels={kop} />}>
      <Raster>
        {vakken.map((v) => (
          <Vak key={v.key} hoogte={300} tussen={10} regels={v.regels}>
            {v.voorwerp}
          </Vak>
        ))}
      </Raster>
    </Scherm>
  );
}

