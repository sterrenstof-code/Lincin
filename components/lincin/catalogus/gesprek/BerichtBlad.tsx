import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GlasBlad, GlasRegel } from "../Blad";
import { Lach } from "../Pictogram";
import { useCat } from "../stijl";

/** De zes snelle reacties van het blad; de zevende cel opent alle emoji. */
export const SNELLE_REACTIES = ["❤️", "🥹", "🔥", "👏", "😂", "🎉"];

/**
 * Lang drukken op een bericht (ontwerp "Reageren, licht"): een blad van
 * glas met "Bericht · jij · 16:56", een rij van zeven vakken voor een
 * reactie, en daaronder alleen de handelingen die bij dit bericht kunnen.
 */
export function BerichtBlad({
  open,
  sluit,
  kop,
  mijnReacties,
  alleEmoji,
  onReageer,
  onAntwoord,
  onKopieer,
  onBewerk,
  onVerwijder,
}: {
  open: boolean;
  sluit: () => void;
  kop: string;
  /** De reacties die al van jou zijn: hun vak staat aan. */
  mijnReacties: string[];
  /** Alle emoji voor "Meer emoji". */
  alleEmoji: string[];
  onReageer: (emoji: string) => void;
  onAntwoord?: () => void;
  onKopieer?: () => void;
  onBewerk?: () => void;
  onVerwijder?: () => void;
}) {
  const c = useCat();
  const [meer, setMeer] = useState(false);
  useEffect(() => {
    if (!open) setMeer(false);
  }, [open]);
  const vak = (emoji: string) => {
    const aan = mijnReacties.includes(emoji);
    return (
      <Pressable
        key={emoji}
        accessibilityRole="button"
        accessibilityLabel={`Reageer met ${emoji}`}
        accessibilityState={{ selected: aan }}
        onPress={() => onReageer(emoji)}
        style={{ flex: 1, height: 56, alignItems: "center", justifyContent: "center", backgroundColor: aan ? c.kaart : c.emojiVak }}
      >
        <Text style={{ fontSize: 24, lineHeight: 30 }}>{emoji}</Text>
      </Pressable>
    );
  };
  return (
    <GlasBlad open={open} sluit={sluit} kop={kop} label="Handelingen voor dit bericht">
      {meer ? (
        <ScrollView style={{ height: 184 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 4, paddingBottom: 8 }}>
          {alleEmoji.map((e, i) => (
            <Pressable key={`${e}-${i}`} accessibilityRole="button" accessibilityLabel={`Reageer met ${e}`} onPress={() => onReageer(e)} style={{ width: "12.5%", height: 44, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 23, lineHeight: 28 }}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View accessibilityRole="toolbar" accessibilityLabel="Reageer met een emoji" style={{ flexDirection: "row", columnGap: 1, paddingTop: 1 }}>
          {SNELLE_REACTIES.map(vak)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Meer emoji"
            onPress={() => setMeer(true)}
            style={{ flex: 1, height: 56, alignItems: "center", justifyContent: "center", backgroundColor: c.emojiVak }}
          >
            <Lach kleur={c.inkt} />
          </Pressable>
        </View>
      )}
      {onAntwoord ? <GlasRegel label="Antwoord" onPress={onAntwoord} /> : null}
      {onKopieer ? <GlasRegel label="Kopiëren" onPress={onKopieer} /> : null}
      {onBewerk ? <GlasRegel label="Bewerken" onPress={onBewerk} /> : null}
      {onVerwijder ? <GlasRegel label="Verwijderen" gevaar onPress={onVerwijder} /> : null}
    </GlasBlad>
  );
}
