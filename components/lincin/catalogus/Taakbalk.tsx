import { Pressable, Text, View } from "react-native";

import { CATALOGUS } from "@/lib/design/theme";

import { kaartjeTekst, letter, NAAD, useCat, VOET_ZWEEF, wazig } from "./stijl";
import { Klopt } from "./Tabbalk";

/**
 * De taakbalk (ontwerp "app vanuit de code"): onderaan een subpagina of
 * taak, op de plek van de tabbalk, als glas. Links een vak dat zegt hoe het
 * ervoor staat, rechts de handeling(en).
 *
 * De staat:
 *   rust    alleen de tekst ("Nog niet geantwoord")
 *   bezig   een kloppend puntje in de accentkleur ("Bezig met bewaren…"); de knop wacht
 *   gelukt  een puntje in inkt ("Bewaard · 14:02")
 *   fout    een puntje in de gevarenkleur, de tekst in het midden ("Niet bewaard · geen verbinding")
 */
export type Staat = "rust" | "bezig" | "gelukt" | "fout";

export type TaakKnop = {
  label: string;
  onPress?: () => void;
  /** `hoofd`: inkt (Bewaar, Ik kom); `accent`: de accentkleur (Plaats); `stil`: het vlak (Kan niet). */
  soort?: "hoofd" | "accent" | "stil";
  breed?: number;
  uit?: boolean;
};

export function Taakbalk({
  staat = "rust",
  tekst,
  knoppen,
  links,
  onTekst,
}: {
  staat?: Staat;
  tekst: string;
  knoppen: TaakKnop[];
  /** Een knop vóór het vak met de staat ("← Vorige" in stap 2 van een taak). */
  links?: TaakKnop;
  /** Het vak met de staat is zelf een knop ("tik om te kopiëren" op Herstelcode). */
  onTekst?: () => void;
}) {
  const c = useCat();
  const knop = (k: TaakKnop, breed: number) => {
    const soort = k.soort ?? "hoofd";
    const achter = soort === "hoofd" ? c.inkt : soort === "accent" ? c.accent : c.vlak;
    const voor = soort === "hoofd" ? c.tekstOpInkt : soort === "accent" ? CATALOGUS.lincInkt : c.inkt;
    return (
      <Pressable
        key={k.label}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!k.uit }}
        disabled={k.uit}
        onPress={k.onPress}
        style={{ width: k.breed ?? breed, alignItems: "center", justifyContent: "center", backgroundColor: achter, opacity: k.uit ? 0.4 : 1 }}
      >
        <Text
          style={
            soort === "stil"
              ? [kaartjeTekst, { color: voor }]
              : { ...letter(600), fontSize: 11, letterSpacing: 1.1, lineHeight: 11 * 1.7, textTransform: "uppercase", color: voor }
          }
        >
          {k.label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View testID="taakbalk" style={[{ height: VOET_ZWEEF, paddingTop: NAAD, flexDirection: "row", alignItems: "stretch", columnGap: NAAD, backgroundColor: c.glas }, wazig(8)]}>
      {links ? knop(links, 96) : null}
      <Pressable
        accessibilityRole={onTekst ? "button" : "text"}
        accessibilityLiveRegion="polite"
        disabled={!onTekst}
        onPress={onTekst}
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: staat === "fout" ? "center" : "flex-start",
          columnGap: 8,
          paddingHorizontal: 12,
          backgroundColor: c.vlak,
        }}
      >
        {staat === "bezig" ? <Klopt maat={7} /> : null}
        {staat === "gelukt" || staat === "fout" ? (
          <View style={{ width: 7, height: 7, borderRadius: 2, backgroundColor: staat === "fout" ? c.gevaar : c.inkt }} />
        ) : null}
        <Text numberOfLines={1} style={[kaartjeTekst, { color: c.inkt, flexShrink: 1 }]}>
          {tekst}
        </Text>
      </Pressable>
      {knoppen.map((k) => knop(k, knoppen.length > 1 || links ? 96 : 112))}
    </View>
  );
}
