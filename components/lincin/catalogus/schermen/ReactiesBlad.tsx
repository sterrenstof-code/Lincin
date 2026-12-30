import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { MentionsText } from "@/components/MentionsText";
import { CATALOGUS } from "@/lib/design/theme";
import { DRAWER_EMOJI } from "@/lib/lincin/likes";
import { openProfile } from "@/lib/lincin/desktop";

import { Veld } from "../Delen";
import { Hart, Kruis } from "../Pictogram";
import { kaartjeTekst, letter, tekst, useCat, wazig } from "../stijl";
import { Linc } from "../Voorwerp";
import type { Reactie } from "./BijdrageView";
import { Klop } from "./FeedLijst";
import { useBijdrage } from "./useBijdrage";

/**
 * De reacties als blad over de feed (ontwerp "app vanuit de code",
 * Reacties licht en donker): de feed blijft er gedimd boven zichtbaar.
 *
 * Per reactie de naam en tijd, de tekst, "n likes", Antwoord en Emoji, en
 * rechts een hartje (vasthouden opent de emoji). Antwoorden hangen
 * ingesprongen aan een draad en klappen in en uit. Onderaan een rij snelle
 * emoji voor in je reactie, het veld en "Plaats".
 *
 * Leest uit `useBijdrage`, net als de bijdragepagina en het paneel op desktop.
 */

const BOVEN = 150;
const SNEL = [...DRAWER_EMOJI, "😍", "😮"];

export function ReactiesBlad({ id, onSluit }: { id: string; onSluit: () => void }) {
  const b = useBijdrage(id);
  const m = b.comments;
  return (
    <ReactiesBladView
      totaal={m.total}
      laden={m.isLoading}
      reacties={b.reacties(true)}
      isOpen={m.isOpen}
      zetOpen={m.setOpen}
      meer={m.hasMore ? { aantal: m.moreCount, laad: m.loadMore } : null}
      antwoordNaam={b.antwoordNaam}
      invoer={b.draft}
      focus={b.focus}
      doe={{
        sluit: onSluit,
        kies: (rid, e) => void m.pickReaction(rid, e),
        leuk: (rid) => void m.toggleLike(rid),
        antwoord: b.antwoord,
        stopAntwoord: b.stopAntwoord,
        tekst: b.setDraft,
        voegToe: (e) => b.setDraft((d) => d + e),
        stuur: b.stuur,
      }}
    />
  );
}

export type ReactiesDoe = {
  sluit: () => void;
  kies: (id: string, emoji: string) => void;
  leuk: (id: string) => void;
  antwoord: (id: string) => void;
  stopAntwoord: () => void;
  tekst: (v: string) => void;
  voegToe: (emoji: string) => void;
  stuur: () => void;
};

export function ReactiesBladView({
  totaal,
  laden,
  reacties,
  isOpen,
  zetOpen,
  meer,
  antwoordNaam,
  invoer,
  focus,
  doe,
}: {
  totaal: number;
  laden: boolean;
  /** Plat, antwoorden direct onder hun reactie (`antwoord: true`). */
  reacties: Reactie[];
  isOpen: (id: string) => boolean;
  zetOpen: (id: string, open: boolean) => void;
  meer: { aantal: number; laad: () => void } | null;
  antwoordNaam: string | null;
  invoer: string;
  focus?: number;
  doe: ReactiesDoe;
}) {
  const c = useCat();
  const [emojiOpen, setEmojiOpen] = useState<string | null>(null);
  // De reacties komen plat binnen (antwoorden direct onder hun reactie); hier
  // weer per draad, zodat de antwoorden kunnen inklappen.
  const draden: { kop: Reactie; antwoorden: Reactie[] }[] = [];
  for (const r of reacties) {
    if (r.antwoord && draden.length) draden[draden.length - 1].antwoorden.push(r);
    else draden.push({ kop: r, antwoorden: [] });
  }

  const rij = (r: Reactie) => (
    <ReactieRij
      key={r.id}
      r={r}
      emojiOpen={emojiOpen === r.id}
      onEmoji={() => setEmojiOpen((o) => (o === r.id ? null : r.id))}
      onKies={(e) => {
        doe.kies(r.id, e);
        setEmojiOpen(null);
      }}
      onLeuk={() => doe.leuk(r.id)}
      onAntwoord={() => doe.antwoord(r.id)}
    />
  );

  return (
    <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, zIndex: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Sluit de reacties" onPress={doe.sluit} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: c.bladDim }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        pointerEvents="box-none"
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: BOVEN }}
      >
        <View
          accessibilityLabel="Reacties"
          style={[{ flex: 1, backgroundColor: c.bladGlas, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.3)" }, wazig(32, 2.2)]}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Sluit de reacties" onPress={doe.sluit} style={{ alignItems: "center" }}>
            <View style={{ width: 36, height: 4, marginTop: 8, backgroundColor: c.label }} />
            <View style={{ height: 40, justifyContent: "center" }}>
              <Text accessibilityRole="header" style={[kaartjeTekst, { color: c.inkt }]}>
                Reacties · {totaal}
              </Text>
            </View>
          </Pressable>

          <ScrollView style={{ flex: 1, borderTopWidth: 1, borderTopColor: c.haarlijn }} keyboardShouldPersistTaps="handled">
            {laden && !draden.length ? null : !draden.length ? (
              <Text style={[tekst(15, 400, 1.4), { color: c.label, padding: 12 }]}>Nog geen reacties. Wees de eerste.</Text>
            ) : null}
            {draden.map(({ kop, antwoorden }) => {
              const open = isOpen(kop.id) || antwoorden.some((a) => a.id === emojiOpen);
              return (
                <View key={kop.id}>
                  {rij(kop)}
                  {antwoorden.length ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      onPress={() => zetOpen(kop.id, !open)}
                      style={{ marginLeft: 56, height: 32, flexDirection: "row", alignItems: "center", columnGap: 10, alignSelf: "flex-start" }}
                    >
                      <View style={{ width: 24, height: 1, backgroundColor: c.label }} />
                      <Text style={[kaartjeTekst, { color: c.label }]}>
                        {open ? "Antwoorden verbergen" : antwoorden.length === 1 ? "1 antwoord bekijken" : `${antwoorden.length} antwoorden bekijken`}
                      </Text>
                    </Pressable>
                  ) : null}
                  {open ? antwoorden.map(rij) : null}
                </View>
              );
            })}
            {meer ? (
              <Pressable accessibilityRole="button" onPress={meer.laad} style={{ height: 44, justifyContent: "center", paddingHorizontal: 12 }}>
                <Text style={[kaartjeTekst, { color: c.inkt, textDecorationLine: "underline" }]}>Meer reacties · {meer.aantal}</Text>
              </Pressable>
            ) : null}
          </ScrollView>

          {antwoordNaam ? (
            <View style={{ height: 40, flexDirection: "row", alignItems: "center", paddingLeft: 12, borderTopWidth: 1, borderTopColor: c.haarlijn }}>
              <Text style={[kaartjeTekst, { color: c.inkt, flex: 1 }]} numberOfLines={1}>
                Antwoord aan {antwoordNaam}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Stop met antwoorden" onPress={doe.stopAntwoord} style={{ width: 44, height: 40, alignItems: "center", justifyContent: "center" }}>
                <Kruis kleur={c.inkt} />
              </Pressable>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", columnGap: 1, paddingVertical: 1, borderTopWidth: 1, borderTopColor: c.haarlijn }}>
            {SNEL.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                accessibilityLabel={`Voeg ${e} toe`}
                onPress={() => doe.voegToe(e)}
                style={{ flex: 1, height: 48, alignItems: "center", justifyContent: "center", backgroundColor: c.emojiVak }}
              >
                <Text style={{ fontSize: 24 }}>{e}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ height: 64, flexDirection: "row", alignItems: "stretch", borderTopWidth: 1, borderTopColor: c.haarlijn }}>
            <Veld
              waarde={invoer}
              onWaarde={doe.tekst}
              plaatshouder={antwoordNaam ? `Antwoord aan ${antwoordNaam}` : "Schrijf een reactie"}
              onStuur={doe.stuur}
              focus={focus}
              style={{ flex: 1, height: "100%", borderWidth: 0, backgroundColor: "transparent", paddingHorizontal: 12 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !invoer.trim() }}
              onPress={invoer.trim() ? doe.stuur : undefined}
              style={{ width: 84, alignItems: "center", justifyContent: "center", backgroundColor: c.accent }}
            >
              <Text style={{ ...letter(600), fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase", color: CATALOGUS.lincInkt }}>Plaats</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * Eén reactie: beeld, naam en tijd, tekst, de regel eronder en rechts het
 * hartje. Ook op de bijdragepagina; daar staat een naad boven elke reactie
 * (`naad`), zoals de rijen van een lijst.
 */
export function ReactieRij({
  r,
  emojiOpen,
  onEmoji,
  onKies,
  onLeuk,
  onAntwoord,
  naad = false,
}: {
  r: Reactie;
  emojiOpen: boolean;
  onEmoji: () => void;
  onKies: (e: string) => void;
  onLeuk: () => void;
  onAntwoord: () => void;
  naad?: boolean;
}) {
  const c = useCat();
  const naarProfiel = r.gebruiker ? () => openProfile(r.gebruiker!) : undefined;
  const klein = { height: 48, minWidth: 48, justifyContent: "center" as const };
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "flex-start", columnGap: 10, paddingTop: 10, paddingLeft: r.antwoord ? 56 : 12 },
        naad && !r.antwoord ? { borderTopWidth: 2, borderTopColor: c.naad } : null,
      ]}
    >
      {/* De draad: een lijn van 2 op x 27, onder elk antwoord door. */}
      {r.antwoord ? <View pointerEvents="none" style={{ position: "absolute", left: 27, top: 0, bottom: 0, width: 2, backgroundColor: c.draad }} /> : null}
      <Pressable disabled={!naarProfiel} onPress={naarProfiel} accessibilityRole={naarProfiel ? "link" : undefined} accessibilityLabel={naarProfiel ? `Profiel van ${r.naam}` : undefined}>
        <Linc maat={r.antwoord ? 24 : 32} letterMaat={r.antwoord ? 10 : 13} {...r.linc} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", columnGap: 10 }}>
          <Text style={[kaartjeTekst, { color: c.inkt, flexShrink: 1 }]} numberOfLines={1} onPress={naarProfiel}>
            {r.naam}
          </Text>
          <Text style={[kaartjeTekst, { color: c.label }]}>{r.tijd}</Text>
        </View>
        <MentionsText text={r.tekst} style={[tekst(15, 400, 1.4), { color: c.inkt }]} />
        <View style={{ flexDirection: "row", alignItems: "center", columnGap: 14 }}>
          {r.hartjes > 0 ? <Text style={[kaartjeTekst, { color: c.label }]}>{r.hartjes === 1 ? "1 like" : `${r.hartjes} likes`}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`Antwoord aan ${r.naam}`} onPress={onAntwoord} style={klein}>
            <Text style={[kaartjeTekst, { color: c.label }]}>Antwoord</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: emojiOpen }} onPress={onEmoji} style={klein}>
            <Text style={[kaartjeTekst, { color: emojiOpen ? c.inkt : c.label }, emojiOpen ? ({ textDecorationLine: "underline", textUnderlineOffset: 3 } as object) : null]}>
              Emoji
            </Text>
          </Pressable>
        </View>
        {emojiOpen ? (
          <View accessibilityLabel="Kies een reactie" style={{ flexDirection: "row", columnGap: 1, marginTop: 2, marginBottom: 6 }}>
            {DRAWER_EMOJI.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                accessibilityLabel={`Reageer met ${e}`}
                accessibilityState={{ selected: r.mijnEmoji === e }}
                onPress={() => onKies(e)}
                style={{ flex: 1, height: 48, alignItems: "center", justifyContent: "center", backgroundColor: c.emojiVak }}
              >
                <Text style={{ fontSize: 24 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Vind deze reactie leuk; houd vast voor meer emoji"
        accessibilityState={{ selected: r.vindIkLeuk }}
        onPress={onLeuk}
        onLongPress={onEmoji}
        style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Klop aan={r.vindIkLeuk}>
          <Hart maat={18} kleur={c.label} vol={r.vindIkLeuk} vulling={c.accent} streep={1.6} />
        </Klop>
      </Pressable>
    </View>
  );
}
