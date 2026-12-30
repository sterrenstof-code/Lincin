import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { GlasBlad, GlasRegel } from "../Blad";
import { Band } from "../Delen";
import { Kop } from "../Kop";
import { Rij, UitlegRij, VeldRij } from "../Rij";
import { Scherm } from "../Scherm";
import { tekst, useCat } from "../stijl";
import { Taakbalk, type TaakKnop, type Staat } from "../Taakbalk";
import { Naad } from "../Vak";
import { Linc } from "../Voorwerp";
import type { LincBeeld } from "./LijstViews";

/**
 * De pagina's onder Jij › Instellingen (ontwerp "app vanuit de code"): het
 * blad Uitloggen?, Herstelcode en Profiel bewerken. Alleen weergave; de
 * gegevens en handelingen komen uit app/settings.tsx, app/recovery-code.tsx
 * en app/profile-edit.tsx (of uit de voorbeelden van de testpagina's).
 */

// ---------------------------------------------------------------
// Uitloggen?
// ---------------------------------------------------------------

/** Het blad over Instellingen: Uitloggen in de gevarenkleur, Blijf ingelogd sluit het. */
export function UitlogBlad({ open, sluit, uitloggen }: { open: boolean; sluit: () => void; uitloggen: () => void }) {
  const c = useCat();
  return (
    <GlasBlad open={open} sluit={sluit} kop="Uitloggen?">
      <Text style={[tekst(15, 400, 1.4), { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 16, color: c.tekstTweede }]}>Je kunt daarna opnieuw inloggen.</Text>
      <GlasRegel label="Uitloggen" gevaar onPress={uitloggen} />
      <GlasRegel label="Blijf ingelogd" onPress={sluit} />
    </GlasBlad>
  );
}

// ---------------------------------------------------------------
// Herstelcode
// ---------------------------------------------------------------

/**
 * Herstelcode (ontwerp "Herstelcode, licht"): de uitleg, de code op een wit
 * vlak, en onderaan de taakbalk. Het vak met de staat kopieert ("tik om te
 * kopiëren"); Klaar bewaart de code en gaat terug.
 */
export function HerstelcodeView({
  terug,
  status,
  code,
  opmerking,
  fout,
  staat,
  staatTekst,
  kopieer,
  knop,
}: {
  terug: () => void;
  /** In het kaartje: "nog niet" tot de code bewaard is. */
  status: string;
  code: string;
  /** Een tweede regel onder de uitleg (de vorige code vervalt). */
  opmerking?: string;
  fout?: string | null;
  staat: Staat;
  staatTekst: string;
  kopieer: () => void;
  knop: TaakKnop;
}) {
  const c = useCat();
  return (
    <Scherm
      kop={
        <Kop
          links="terug"
          onLinks={terug}
          regels={[
            { label: "Instellingen", waarde: "Herstelcode" },
            { label: "Status", waarde: status },
          ]}
        />
      }
      voet={<Taakbalk staat={staat} tekst={staatTekst} onTekst={kopieer} knoppen={[{ breed: 96, ...knop }]} />}
    >
      <Band style={{ paddingVertical: 24, paddingHorizontal: 12, rowGap: 16 }}>
        <Text style={[tekst(16, 400, 1.45), { color: c.inkt }]}>Met deze code open je je gesprekken op een nieuw toestel. Bewaar hem op een veilige plek.</Text>
        {opmerking ? <Text style={[tekst(14, 400, 1.4), { color: c.tekstTweede }]}>{opmerking}</Text> : null}
        <View style={{ paddingVertical: 20, paddingHorizontal: 12, backgroundColor: c.kaart }}>
          <Text selectable style={[tekst(20), { letterSpacing: 1.6, textAlign: "center", color: c.inkt }]}>
            {code}
          </Text>
        </View>
      </Band>
      {fout ? <UitlegRij tekst={fout} gevaar /> : null}
      <Naad />
    </Scherm>
  );
}

// ---------------------------------------------------------------
// Profiel bewerken
// ---------------------------------------------------------------

export type ProfielVeld = { waarde: string; zet: (v: string) => void; fout?: string | null };

/**
 * Profiel bewerken (ontwerp "Profiel bewerken, licht" en de drie standen
 * van Bewaar): Naam, Gebruikersnaam, en Foto "wijzig" die de fotokiezer
 * opent. Onderaan de taakbalk: "Wijzigingen niet bewaard" en Bewaar →
 * "Bezig met bewaren…" → "Bewaard · 14:02" en Klaar, of "Niet bewaard ·
 * …" en Opnieuw. Wat de app nog meer kan (bio, links, wachtwoord,
 * geblokkeerd, account verwijderen) staat eronder in dezelfde rijen.
 */
export function ProfielBewerkenView({
  terug,
  status,
  naam,
  gebruiker,
  foto,
  kiesFoto,
  staat,
  staatTekst,
  knop,
  melding,
  children,
}: {
  terug: () => void;
  /** In het kaartje: niet bewaard, bezig, bewaard. */
  status: string;
  naam: ProfielVeld;
  gebruiker: ProfielVeld;
  foto: LincBeeld;
  kiesFoto: () => void;
  staat: Staat;
  staatTekst: string;
  knop: TaakKnop | null;
  /** Op de plek van het formulier: laden, of waarom het er niet is. */
  melding?: { tekst: string; gevaar?: boolean } | null;
  children?: ReactNode;
}) {
  return (
    <Scherm
      kop={
        <Kop
          links="terug"
          onLinks={terug}
          regels={[
            { label: "Instellingen", waarde: "Profiel bewerken" },
            { label: "Status", waarde: status },
          ]}
        />
      }
      voet={<Taakbalk staat={staat} tekst={staatTekst} knoppen={knop ? [knop] : []} />}
    >
      {melding ? (
        <UitlegRij tekst={melding.tekst} gevaar={melding.gevaar} />
      ) : (
        <>
          <VeldRij label="Naam" value={naam.waarde} onChangeText={naam.zet} placeholder="bv. Tom" maxLength={48} fout={naam.fout} />
          <VeldRij
            label="Gebruikersnaam"
            value={gebruiker.waarde}
            onChangeText={gebruiker.zet}
            placeholder="kies een handle"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={32}
            fout={gebruiker.fout}
          />
          <Rij label="Foto" waarde="wijzig" onPress={kiesFoto} toegank="Profielfoto wijzigen" voor={<Linc maat={32} letterMaat={12} {...foto} />} />
          {children}
        </>
      )}
      <Naad />
    </Scherm>
  );
}
