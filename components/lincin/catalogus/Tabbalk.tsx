import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { NAAD, tabTekst, useCat, VOET_ZWEEF, wazig } from "./stijl";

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
  glas = false,
}: {
  actief: CatTab;
  ongelezen: boolean;
  feedNieuw?: boolean;
  onKies?: (tab: CatTab) => void;
  /** Zwevend glas: elk tabblad een eigen vak, Gesprekken breder, het puntje klopt. */
  glas?: boolean;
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
            accessibilityLabel={punt ? `${label}, ${tab === "feed" ? "nieuw" : "ongelezen"}` : label}
            onPress={() => onKies?.(tab)}
            style={[
              { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center" },
              glas && { flex: tab === "chats" ? 1.7 : 1, backgroundColor: c.vlak },
            ]}
          >
            {aan ? <View style={{ borderBottomWidth: 2, borderBottomColor: c.inkt, paddingBottom: 3 }}>{woord}</View> : woord}
            {punt ? glas ? <Klopt /> : <View style={{ width: 6, height: 6, backgroundColor: c.accent, marginLeft: 6 }} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Het puntje dat klopt: een ring in de accentkleur die uitdijt en verdwijnt (1,8 s). */
function Klopt() {
  const c = useCat();
  const rustig = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (rustig) return;
    t.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.ease) }), -1, false);
  }, [rustig, t]);
  const ring = useAnimatedStyle(() => {
    const v = Math.min(1, t.value / 0.7);
    return { transform: [{ scale: 1 + v * (22 / 6) }], opacity: 0.75 * (1 - v) };
  });
  return (
    <View style={{ width: 6, height: 6, marginLeft: 6 }}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: 6, height: 6, backgroundColor: c.accent }, ring]} />
      <View style={{ width: 6, height: 6, backgroundColor: c.accent }} />
    </View>
  );
}
