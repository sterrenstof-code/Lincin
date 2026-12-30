import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";

import type { Compose } from "@/app/post-compose";
import { HUES, type Hue } from "@/lib/design/theme";
import { POLL_MAX } from "@/lib/lincin/compose";

import { GlasBlad, GlasRegel } from "../Blad";
import { Schakelaar } from "../Delen";
import { Kaartje } from "../Kaartje";
import { useTerug } from "../nav";
import { hueKleur } from "../stijl";
import type { Staat } from "../Taakbalk";
import { Foto, Plaatshouder } from "../Voorwerp";
import { ExtraRegel, Stand } from "./Lijsten";
import { NieuwFotoView, NieuwKeuze, NieuwSoortView, NieuwVeld, NieuwVoorwerp, WeggooienBlad, type SoortKeuze } from "./OverigeViews";

/**
 * Nieuwe bijdrage (ontwerp "Nieuwe bijdrage, stap 1 en 2") op `useCompose()`
 * uit app/post-compose.tsx: een taak met ✕. Eerst de soort, dan het
 * formulier; ✕ sluit, en vraagt "Weggooien?" alleen als er iets is ingevuld.
 *
 * Het ontwerp toont Foto, Video, Tekst, Poll, Lijst en Plek. Hier staan de
 * soorten die de app kan maken: foto, tekst en poll plaatst `useCompose`,
 * lijst opent het bestaande scherm Nieuwe lijst (/list-compose), en muziek
 * en link (die de app wél kan) nemen de plek in van video en plek (die hij
 * nog niet kan maken).
 */
type Maakbaar = "foto" | "tekst" | "poll" | "muziek" | "link";
type Keuze = Maakbaar | "lijst";

export const NIEUW_SOORTEN: (SoortKeuze & { key: Keuze })[] = [
  { key: "foto", naam: "Foto" },
  { key: "tekst", naam: "Tekst" },
  { key: "poll", naam: "Poll" },
  { key: "lijst", naam: "Lijst" },
  { key: "muziek", naam: "Muziek" },
  { key: "link", naam: "Link" },
];
const MAAKBAAR: readonly string[] = ["foto", "tekst", "poll", "muziek", "link"];

/** De kleuren van een bijdrage, in het Nederlands. */
const KLEUR_NAAM: Record<Hue, string> = { orange: "oranje", green: "groen", blue: "blauw", ochre: "oker", red: "rood", acid: "zuur" };

/** Wat er verloren gaat, per soort (het blad Weggooien?). */
const VERLIES: Record<Maakbaar, string> = {
  foto: "Je foto en bijschrift worden niet bewaard.",
  tekst: "Je tekst wordt niet bewaard.",
  poll: "Je vraag en keuzes worden niet bewaard.",
  muziek: "Je link en bijschrift worden niet bewaard.",
  link: "Je link en bijschrift worden niet bewaard.",
};

export function NieuwCatalogus({ c }: { c: Compose }) {
  const [stap, setStap] = useState<1 | 2>(1);
  const [lijst, setLijst] = useState(false);
  const [blad, setBlad] = useState<null | "weg" | "wie" | "kleur">(null);
  const [kleurGekozen, setKleurGekozen] = useState(false);
  const [weggooien, setWeggooien] = useState(false);
  const terug = useTerug("/feed");
  const soort: Maakbaar = MAAKBAAR.includes(c.kind) ? (c.kind as Maakbaar) : "foto";
  const gekozen: Keuze = lijst ? "lijst" : soort;

  // ✕: alleen vragen als er iets is ingevuld (de kaart: "Weggooien? blad,
  // alleen als er iets is ingevuld").
  const sluit = () => (c.dirty && !c.published ? setBlad("weg") : terug());

  // Weggooien leegt eerst de velden: dan staat de bewaking van useCompose
  // (useUnsavedGuard) niet meer aan en vraagt hij niet nog eens.
  const gooiWeg = () => {
    setBlad(null);
    c.setTitle("");
    c.setCaption("");
    c.setBody("");
    c.setUrl("");
    c.setImageUri(null);
    c.pollOptions.forEach((_, i) => c.setPollOption(i, ""));
    setWeggooien(true);
  };
  useEffect(() => {
    if (weggooien && !c.dirty) terug();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weggooien, c.dirty]);

  const weg = <WeggooienBlad open={blad === "weg"} sluit={() => setBlad(null)} weggooien={gooiWeg} uitleg={VERLIES[soort]} />;

  if (stap === 1) {
    return (
      <NieuwSoortView
        kop={[
          { label: "Nieuwe bijdrage", waarde: "Stap 1 van 2" },
          { label: "Kies", waarde: "een soort" },
        ]}
        sluit={sluit}
        soorten={NIEUW_SOORTEN}
        gekozen={gekozen}
        kies={(s) => {
          setLijst(s === "lijst");
          if (s !== "lijst") c.setKind(s as Maakbaar);
        }}
        // Een lijst heeft zijn eigen scherm; de andere soorten gaan naar stap 2.
        verder={() => (lijst ? c.router.push("/list-compose") : setStap(2))}
        laag={weg}
      />
    );
  }

  const veld = (label: string, waarde: string, zet: (v: string) => void, plaatshouder: string, meer = false) => (
    <NieuwVeld key={label} label={label} waarde={waarde} zet={zet} plaatshouder={plaatshouder} meer={meer} />
  );

  // Het voorwerp: bij een foto het beeld (tikken kiest een ander, tot zes),
  // bij een link of nummer het beeld van de link zodra dat er is.
  const meerFotos = c.imageUris.length > 1;
  const voorwerp =
    soort === "foto" ? (
      <NieuwVoorwerp>
        <Pressable accessibilityRole="button" accessibilityLabel={c.imageUri ? "Kies andere foto's" : "Kies een foto"} disabled={c.preparing} onPress={c.replacePhotos}>
          {c.imageUri ? <Foto b={250} h={300} beeld={c.imageUri} /> : <Plaatshouder b={250} h={300} woord={c.preparing ? "Bezig" : "Kies een foto"} />}
        </Pressable>
        {meerFotos ? <Kaartje regels={[{ label: "Foto's", waarde: `${c.imageUris.length} gekozen` }]} style={{ marginTop: 10, flexGrow: 0 }} /> : null}
      </NieuwVoorwerp>
    ) : (soort === "link" || soort === "muziek") && c.slotImage ? (
      <NieuwVoorwerp>
        <Foto b={250} h={160} beeld={c.slotImage} />
      </NieuwVoorwerp>
    ) : null;

  const velden =
    soort === "foto"
      ? // Het ontwerp toont alleen het bijschrift; de titel blijft eronder, zodat een foto er nog een kan krijgen.
        [veld("Bijschrift", c.caption, c.setCaption, "Schrijf er iets bij"), veld("Titel", c.title, c.setTitle, "Titel (mag leeg)")]
      : soort === "tekst"
        ? [veld("Titel", c.title, c.setTitle, "Titel"), veld("Tekst", c.body, c.setBody, "Wat wil je zeggen?", true)]
        : soort === "poll"
          ? [veld("Vraag", c.title, c.setTitle, "Wat wil je weten?"), ...c.pollOptions.map((o, i) => veld(`Keuze ${i + 1}`, o, (v) => c.setPollOption(i, v), `Keuze ${i + 1}`))]
          : [
              veld("Adres", c.url, c.setUrl, soort === "muziek" ? "Link naar het nummer" : "https://"),
              veld("Titel", c.title, c.setTitle, "Titel"),
              veld("Bijschrift", c.caption, c.setCaption, "Schrijf er iets bij"),
            ];

  // De staat in de taakbalk: rust, bezig ("Foto 2 van 4…" bij een album), gelukt of fout.
  const staat: Staat = c.published ? "gelukt" : c.submitting ? "bezig" : c.error ? "fout" : "rust";
  const staatTekst = c.published
    ? "Geplaatst"
    : c.submitting
      ? c.busyLabel === "Bezig…"
        ? "Bezig met plaatsen…"
        : c.busyLabel
      : c.error
        ? "Niet geplaatst"
        : "Nog niet geplaatst";

  // Wie ziet dit: al je lincs of een groep; een poll gaat altijd naar al je lincs.
  const kiesbaar = soort !== "poll" && c.audiences.length > 1;
  const laag = (
    <>
      {weg}
      <GlasBlad open={blad === "wie"} sluit={() => setBlad(null)} kop="Wie ziet dit">
        {c.audiences.map((a) => (
          <GlasRegel
            key={a.id ?? "alle"}
            label={`${a.label} · ${a.n}${a.id === c.audience ? "  ✓" : ""}`}
            onPress={() => {
              c.setAudience(a.id);
              setBlad(null);
            }}
          />
        ))}
      </GlasBlad>
      <GlasBlad open={blad === "kleur"} sluit={() => setBlad(null)} kop="Kleur">
        {HUES.map((h) => (
          <GlasRegel
            key={h}
            label={`${KLEUR_NAAM[h][0].toUpperCase()}${KLEUR_NAAM[h].slice(1)}${kleurGekozen && h === c.hue ? "  ✓" : ""}`}
            onPress={() => {
              c.setHue(h);
              setKleurGekozen(true);
              setBlad(null);
            }}
          />
        ))}
      </GlasBlad>
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <NieuwFotoView
        kop={[
          { label: "Nieuwe bijdrage", waarde: "Stap 2 van 2" },
          { label: "Soort", waarde: soort },
        ]}
        sluit={sluit}
        vorige={() => setStap(1)}
        plaats={c.publish}
        kanPlaatsen={c.canSubmit && !c.published}
        staat={staat}
        staatTekst={staatTekst}
        laag={laag}
      >
        {voorwerp}
        {velden}
        {soort === "poll" && c.pollOptions.length < POLL_MAX ? <ExtraRegel label="Nog een keuze" rechts="+" onPress={c.addPollOption} /> : null}
        {soort === "poll" ? (
          <>
            <NieuwKeuze label="Meer dan één keuze" rechts={<Schakelaar aan={c.pollMulti} onWissel={c.setPollMulti} label="Meer dan één keuze" />} />
            <NieuwKeuze label="Anoniem stemmen" rechts={<Schakelaar aan={c.pollAnon} onWissel={c.setPollAnon} label="Anoniem stemmen" />} />
            <NieuwKeuze label="Lincs voegen keuzes toe" rechts={<Schakelaar aan={c.pollProposals} onWissel={c.setPollProposals} label="Lincs voegen keuzes toe" />} />
          </>
        ) : null}
        <NieuwKeuze label="Wie ziet dit" waarde={c.audienceLabel} open={kiesbaar ? () => setBlad("wie") : undefined} />
        <NieuwKeuze
          label="Kleur"
          waarde={kleurGekozen ? KLEUR_NAAM[c.hue] : "Jouw kleur"}
          voor={kleurGekozen ? <View style={{ width: 12, height: 12, backgroundColor: hueKleur(c.hue) }} /> : null}
          open={() => setBlad("kleur")}
        />
        {c.error ? <Stand tekst={c.error} /> : null}
        {c.dirty && !c.published ? <ExtraRegel label="Bewaar als concept" onPress={c.keep} /> : null}
      </NieuwFotoView>
    </KeyboardAvoidingView>
  );
}
