import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { CATALOGUS } from "@/lib/design/theme";

import { Kruis, Lach, PlusLijn } from "../Pictogram";
import { kaartjeTekst, letter, NAAD, tekst, useCat, wazig } from "../stijl";
import { Linc, type Beeld } from "../Voorwerp";

/**
 * De invoer van een open gesprek in catalogus (ontwerp "Gesprek, licht"):
 * de schrijfbalk van glas en wat erboven of eronder schuift — het
 * antwoord, "Bericht verwijderd", de lijst om iemand te noemen en het
 * paneel met emoji. Alleen vorm; app/chat/[id].tsx doet het werk.
 */

/** De rand van een blad van glas. */
const GLASRAND = "rgba(255,255,255,.3)";

/** Een strook van glas boven de schrijfbalk (antwoord, verwijderd). */
function GlasStrook({ children, rol }: { children: ReactNode; rol?: "status" }) {
  const c = useCat();
  return (
    <View
      accessibilityRole={rol === "status" ? "alert" : undefined}
      style={[{ height: 56, flexDirection: "row", alignItems: "stretch", backgroundColor: c.bladGlas, borderTopWidth: 1, borderTopColor: GLASRAND }, wazig(24, 2.2)]}
    >
      {children}
    </View>
  );
}

/**
 * De schrijfbalk: vakken op glas met een naad van 2 — +, ☺, het veld en
 * Stuur (64 × 64 in de accentkleur). Leeg staat op de plek van Stuur de
 * microfoon, voor een spraakbericht.
 */
export function Schrijfbalk({
  veld,
  plusOpen,
  onPlus,
  emojiOpen,
  onEmoji,
  kanSturen,
  bezig,
  onStuur,
  onSpraak,
  uit,
}: {
  /** Het tekstveld zelf (zonder rand); het vak eromheen tekent deze balk. */
  veld: ReactNode;
  plusOpen: boolean;
  onPlus: () => void;
  emojiOpen: boolean;
  onEmoji: () => void;
  kanSturen: boolean;
  bezig: boolean;
  onStuur: () => void;
  onSpraak: () => void;
  uit?: boolean;
}) {
  const c = useCat();
  const knop = (aan: boolean) => ({ width: 48, minHeight: 64, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: aan ? c.inkt : c.vlak });
  return (
    <View style={[{ minHeight: 64 + NAAD, paddingTop: NAAD, flexDirection: "row", alignItems: "stretch", columnGap: NAAD, backgroundColor: c.glas }, wazig(8)]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Voeg iets toe" accessibilityState={{ expanded: plusOpen }} onPress={onPlus} disabled={uit} style={knop(plusOpen)}>
        <PlusLijn kleur={plusOpen ? c.tekstOpInkt : c.inkt} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Emoji en GIF" accessibilityState={{ selected: emojiOpen }} onPress={onEmoji} style={knop(emojiOpen)}>
        <Lach kleur={emojiOpen ? c.tekstOpInkt : c.inkt} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, minHeight: 64, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 10, backgroundColor: c.vlak }}>{veld}</View>
      {kanSturen || bezig ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bericht versturen"
          onPress={onStuur}
          disabled={bezig || !kanSturen}
          style={{ width: 64, minHeight: 64, alignItems: "center", justifyContent: "center", backgroundColor: c.accent, opacity: bezig ? 0.6 : 1 }}
        >
          <Text style={[kaartjeTekst, letter(600), { fontSize: 11, lineHeight: 11 * 1.7, letterSpacing: 1.1, color: CATALOGUS.lincInkt }]}>{bezig ? "Bezig" : "Stuur"}</Text>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Spraakbericht opnemen" onPress={onSpraak} disabled={uit} style={{ width: 64, minHeight: 64, alignItems: "center", justifyContent: "center", backgroundColor: c.vlak }}>
          <Ionicons name="mic-outline" color={c.inkt} size={22} />
        </Pressable>
      )}
    </View>
  );
}

/** "Antwoord aan Noor" boven de schrijfbalk, met het bericht in één regel en een kruis. */
export function AntwoordBalk({ naam, tekst: t, onStop }: { naam: string; tekst: string; onStop: () => void }) {
  const c = useCat();
  return (
    <GlasStrook>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", columnGap: 10, paddingLeft: 12 }}>
        <View style={{ alignSelf: "stretch", marginVertical: 10, width: 2, backgroundColor: c.inkt }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[kaartjeTekst, { color: c.inkt }]}>
            {naam === "Jij" ? "Antwoord aan jezelf" : `Antwoord aan ${naam}`}
          </Text>
          <Text numberOfLines={1} style={[tekst(13, 400, 1.25), { color: c.label }]}>
            {t}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Stop met antwoorden" onPress={onStop} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Kruis kleur={c.inkt} />
        </Pressable>
      </View>
    </GlasStrook>
  );
}

/** Na verwijderen: "Bericht verwijderd" en een inktvlak om het ongedaan te maken. */
export function VerwijderdBalk({ onOngedaan }: { onOngedaan: () => void }) {
  const c = useCat();
  return (
    <GlasStrook rol="status">
      <View style={{ flex: 1, minWidth: 0, justifyContent: "center", paddingHorizontal: 12 }}>
        <Text style={[tekst(15), { color: c.inkt }]}>Bericht verwijderd</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onOngedaan} style={{ paddingHorizontal: 16, justifyContent: "center", backgroundColor: c.inkt }}>
        <Text style={[kaartjeTekst, { color: c.tekstOpInkt }]}>Ongedaan maken</Text>
      </Pressable>
    </GlasStrook>
  );
}

export type NoemRij = { naam: string; gebruiker: string; beeld?: Beeld; kleur?: string | null };

/**
 * Iemand noemen (ontwerp "Taggen, licht"): een blad van glas boven de
 * schrijfbalk, "Noem iemand", en rijen van 56 met de linc, de naam en
 * @gebruikersnaam. De eerste rij staat aan: Enter kiest hem.
 */
export function NoemLijst({ rijen, onKies }: { rijen: NoemRij[]; onKies: (gebruiker: string) => void }) {
  const c = useCat();
  return (
    <View accessibilityLabel="Noem iemand" style={[{ backgroundColor: c.bladGlas, borderTopWidth: 1, borderTopColor: GLASRAND }, wazig(24, 2.2)]}>
      <View style={{ height: 40, justifyContent: "center", paddingHorizontal: 12 }}>
        <Text style={[kaartjeTekst, { color: c.label }]}>Noem iemand</Text>
      </View>
      {rijen.map((r, i) => (
        <Pressable
          key={r.gebruiker}
          accessibilityRole="button"
          accessibilityState={{ selected: i === 0 }}
          accessibilityLabel={`${r.naam}, @${r.gebruiker}`}
          onPress={() => onKies(r.gebruiker)}
          style={{ height: 56, flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.haarlijn, backgroundColor: i === 0 ? c.emojiVak : "transparent" }}
        >
          <Linc maat={32} letterMaat={11} beeld={r.beeld} kleur={r.kleur} initiaal={(r.naam || "?").slice(0, 1).toUpperCase()} />
          <Text numberOfLines={1} style={[tekst(15, 500), { flex: 1, minWidth: 0, color: c.inkt }]}>
            {r.naam}
          </Text>
          <Text numberOfLines={1} style={[kaartjeTekst, { color: c.label, maxWidth: "40%" }]}>
            @{r.gebruiker}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Het paneel onder de schrijfbalk (ontwerp "Emoji, licht"): tabbladen
 * Emoji en GIF, en een raster van acht kolommen met vakken van 44.
 *
 * GIF heeft nog geen bron (er is geen GIPHY-sleutel): het tabblad staat
 * er, gedempt, en zegt dat als je het kiest.
 */
export function EmojiPaneel({ emoji, onKies }: { emoji: string[]; onKies: (e: string) => void }) {
  const c = useCat();
  const [tab, setTab] = useState<"emoji" | "gif">("emoji");
  const tabblad = (id: "emoji" | "gif", label: string, gedempt = false) => {
    const aan = tab === id;
    return (
      <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: aan }} onPress={() => setTab(id)} style={{ height: 40, justifyContent: "center" }}>
        <View style={{ paddingBottom: 3, borderBottomWidth: 2, borderBottomColor: aan ? c.inkt : "transparent" }}>
          <Text style={[kaartjeTekst, { color: gedempt && !aan ? c.label : c.inkt }]}>{label}</Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View style={[{ backgroundColor: c.bladGlas }, wazig(24, 2.2)]}>
      <View accessibilityRole="tablist" style={{ height: 40, flexDirection: "row", columnGap: 24, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.haarlijn }}>
        {tabblad("emoji", "Emoji")}
        {tabblad("gif", "GIF", true)}
      </View>
      {tab === "emoji" ? (
        <ScrollView style={{ height: 184 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 4, paddingBottom: 8 }} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
          {emoji.map((e, i) => (
            <Pressable key={`${e}-${i}`} accessibilityRole="button" accessibilityLabel={e} onPress={() => onKies(e)} style={{ width: "12.5%", height: 44, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 23, lineHeight: 28 }}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View style={{ height: 184, paddingHorizontal: 12, paddingTop: 8 }}>
          <Text style={[tekst(15, 400, 1.35), { color: c.tekstTweede }]}>GIF&apos;s kun je hier binnenkort zoeken.</Text>
        </View>
      )}
    </View>
  );
}
