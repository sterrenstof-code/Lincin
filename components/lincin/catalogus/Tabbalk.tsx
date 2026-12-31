import { useEffect } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { CATALOGUS } from "@/lib/design/theme";

import { letter, NAAD, tabTekst, useCat, VOET_ZWEEF, wazig } from "./stijl";

export type CatTab = "feed" | "chats" | "events" | "you";

const TABS: { tab: CatTab; label: string }[] = [
  { tab: "feed", label: "Feed" },
  { tab: "chats", label: "Gesprekken" },
  { tab: "events", label: "Events" },
  { tab: "you", label: "Jij" },
];

/**
 * De tabbalk (ontwerp 3e): 64 px, vier gelijke kolommen. Het actieve
 * tabblad is onderstreept; een vierkantje in de accentkleur zegt dat er in
 * de gesprekken iets ongelezen is, of dat er in de feed iets nieuws staat.
 */
export function Tabbalk({
  actief,
  ongelezen,
  feedNieuw = false,
  onKies,
  glas = true,
  berichten = 0,
}: {
  actief: CatTab;
  ongelezen: boolean;
  feedNieuw?: boolean;
  onKies?: (tab: CatTab) => void;
  /** Zwevend glas: elk tabblad een eigen vak, Gesprekken breder, het puntje klopt. */
  glas?: boolean;
  /** Het aantal ongelezen berichten: staat als getal bij Gesprekken. */
  berichten?: number;
}) {
  const c = useCat();
  return (
    <View
      testID="tabbalk"
      accessibilityRole="tablist"
      style={[
        { height: 64, flexShrink: 0, flexDirection: "row", backgroundColor: c.vlak },
        glas && [{ height: VOET_ZWEEF, paddingTop: NAAD, columnGap: NAAD, backgroundColor: c.glas }, wazig(8)],
      ]}
    >
      {TABS.map(({ tab, label }) => {
        const aan = tab === actief;
        const punt = (tab === "chats" && ongelezen) || (tab === "feed" && feedNieuw && !aan);
        const woord = <Text style={[tabTekst, { color: c.inkt }]}>{label}</Text>;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: aan }}
            accessibilityLabel={
              tab === "chats" && berichten > 0 ? `${label}, ${berichten} ongelezen` : punt ? `${label}, ${tab === "feed" ? "nieuw" : "ongelezen"}` : label
            }
            onPress={() => onKies?.(tab)}
            style={[
              { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center" },
              glas && { flex: tab === "chats" ? 1.7 : 1, backgroundColor: c.vlak },
            ]}
          >
            {aan ? <View style={{ borderBottomWidth: 2, borderBottomColor: c.inkt, paddingBottom: 3 }}>{woord}</View> : woord}
            {tab === "chats" && berichten > 0 ? (
              <Aantal n={berichten} />
            ) : punt ? glas ? <Klopt style={{ marginLeft: 6 }} /> : <View style={{ width: 6, height: 6, backgroundColor: c.accent, marginLeft: 6 }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Het puntje dat klopt: een ring in de accentkleur die uitdijt en verdwijnt
 * (2,4 s), hoeken van 2. Bij Gesprekken in de tabbalk en bij de meldingen.
 */
export function Klopt({ maat = 6, style }: { maat?: number; style?: StyleProp<ViewStyle> }) {
  const c = useCat();
  const rustig = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (rustig) return;
    t.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.ease) }), -1, false);
  }, [rustig, t]);
  const ring = useAnimatedStyle(() => {
    const v = Math.min(1, t.value / 0.7);
    return { transform: [{ scale: 1 + v * (22 / maat) }], opacity: 0.75 * (1 - v) };
  });
  const vlak = { width: maat, height: maat, borderRadius: 2, backgroundColor: c.accent };
  return (
    <View pointerEvents="none" style={[{ width: maat, height: maat }, style]}>
      <Animated.View style={[vlak, { position: "absolute", left: 0, top: 0 }, ring]} />
      <View style={vlak} />
    </View>
  );
}

/** Het aantal ongelezen berichten: een blokje in de accentkleur, zoals de teller op desktop. */
function Aantal({ n }: { n: number }) {
  return (
    <View style={{ marginLeft: 6, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 2, backgroundColor: CATALOGUS.light.accent, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ ...letter(700), fontSize: 10, color: CATALOGUS.lincInkt, fontVariant: ["tabular-nums"] }}>{n > 99 ? "99+" : n}</Text>
    </View>
  );
}
