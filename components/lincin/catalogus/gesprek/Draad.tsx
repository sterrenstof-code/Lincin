import { useEffect } from "react";
import { Pressable, Text, View, type AccessibilityProps } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { Lach } from "../Pictogram";
import { kaartjeTekst, letter, tekst, useCat } from "../stijl";

/**
 * De draad van een open gesprek in catalogus (ontwerp "Gesprek, licht"):
 * de dagregel, wie er typt, het citaat in een bubbel, de regel onder een
 * bericht (reacties en tijd) en de status onder je eigen laatste bericht.
 * Alleen vorm; de gegevens en handelingen komen uit app/chat/[id].tsx.
 */

/** De kleine kapitalen onder een bericht: 11 px, 500, .1em. */
const statusTekst = { ...letter(500), fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase" as const, lineHeight: 11 * 1.7 };

/** Een dag (of "N nieuwe berichten"): 28 hoog, in het midden, zonder lijnen. */
export function DagRegel({ tekst: t, accent = false }: { tekst: string; accent?: boolean }) {
  const c = useCat();
  return (
    <View accessibilityRole="header" style={{ height: 28, alignItems: "center", justifyContent: "center" }}>
      <Text style={[kaartjeTekst, { color: accent ? c.accent : c.label }]}>{t}</Text>
    </View>
  );
}

/** Wie typt: drie vierkantjes van 6 in de kleur van de typist die op en neer gaan, en "Noor typt…". */
export function Typt({ tekst: t, kleur }: { tekst: string; kleur: string }) {
  const c = useCat();
  const rustig = useReducedMotion();
  const fase = useSharedValue(0);
  useEffect(() => {
    if (rustig) return;
    fase.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.linear }), -1, false);
  }, [rustig, fase]);
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ height: 32, flexDirection: "row", alignItems: "center", columnGap: 10, paddingHorizontal: 12 }}>
      <View style={{ flexDirection: "row", columnGap: 4 }}>
        {[0, 1, 2].map((i) => (
          <Stip key={i} fase={fase} wacht={i * 0.125} kleur={kleur} stil={rustig} />
        ))}
      </View>
      <Text style={[statusTekst, { color: c.tekstTweede }]}>{t}</Text>
    </View>
  );
}

function Stip({ fase, wacht, kleur, stil }: { fase: SharedValue<number>; wacht: number; kleur: string; stil: boolean }) {
  // Zoals `ltyp` in het ontwerp: tot 30 % omhoog (5 px, vol), tot 60 % terug, dan stil op .35.
  const stijl = useAnimatedStyle(() => {
    if (stil) return { opacity: 1, transform: [{ translateY: 0 }] };
    const p = (((fase.value - wacht) % 1) + 1) % 1;
    const op = p < 0.3 ? p / 0.3 : p < 0.6 ? 1 - (p - 0.3) / 0.3 : 0;
    return { opacity: 0.35 + 0.65 * op, transform: [{ translateY: -5 * op }] };
  });
  return <Animated.View style={[{ width: 6, height: 6, backgroundColor: kleur }, stijl]} />;
}

/** Leesbare woorden voor een citaat van een bijlage ("[image]" uit de preview). */
export function citaatTekst(t: string): string {
  const soort: Record<string, string> = { "[image]": "Foto", "[video]": "Video", "[audio]": "Spraakbericht", "[file]": "Bestand" };
  return soort[t] ?? t;
}

/**
 * Het aangehaalde bericht in een bubbel: een rug van 2 in de tekstkleur,
 * de naam als kaartje en één tot twee regels van 13.
 */
export function Citaat({ naam, tekst: t, mijn, onPress }: { naam: string; tekst: string; mijn: boolean; onPress?: () => void }) {
  const c = useCat();
  const inkt = mijn ? c.tekstOpInkt : c.inkt;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Antwoord op ${naam}: ${citaatTekst(t)}`} onPress={onPress} style={{ flexDirection: "row", alignItems: "stretch", columnGap: 8, marginBottom: 8 }}>
      <View style={{ width: 2, backgroundColor: inkt }} />
      <View style={{ flexShrink: 1, minWidth: 0, justifyContent: "center" }}>
        <Text numberOfLines={1} selectable={false} style={[kaartjeTekst, { color: inkt }]}>
          {naam}
        </Text>
        <Text numberOfLines={2} selectable={false} style={[tekst(13, 400, 1.25), mijn ? { color: inkt, opacity: 0.72 } : { color: c.label }]}>
          {citaatTekst(t)}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Welke reacties (bericht, teken, aantal) al eens opsprongen. Een rij die
 * bij het scrollen opnieuw verschijnt springt zo niet nog een keer.
 */
const gesprongen = new Set<string>();

/**
 * Een reactie in de regel onder het bericht: het teken (16) en het aantal
 * (12, 700), zonder kader. Het teken springt op als hij erbij komt.
 */
export function ReactieKnop({
  sleutel,
  emoji,
  aantal,
  vanMij,
  onPress,
  onLongPress,
  a11y,
}: {
  /** Het bericht waar de reactie onder staat. */
  sleutel: string;
  emoji: string;
  aantal: number;
  vanMij: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  a11y?: AccessibilityProps & Record<string, unknown>;
}) {
  const c = useCat();
  const rustig = useReducedMotion();
  const maat = useSharedValue(1);
  useEffect(() => {
    const k = `${sleutel}|${emoji}|${aantal}`;
    if (rustig || gesprongen.has(k)) return;
    gesprongen.add(k);
    // `lhart`: .6 → 1.4 → .92 → 1 in 0,6 s.
    maat.value = 0.6;
    maat.value = withSequence(
      withTiming(1.4, { duration: 270, easing: Easing.out(Easing.ease) }),
      withTiming(0.92, { duration: 150 }),
      withTiming(1, { duration: 180 }),
    );
  }, [sleutel, emoji, aantal, rustig, maat]);
  const stijl = useAnimatedStyle(() => ({ transform: [{ scale: maat.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${emoji} ${aantal}${vanMij ? ", ook van jou" : ""}`}
      accessibilityState={{ selected: vanMij }}
      {...a11y}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      style={{ height: 44, marginVertical: -14, flexDirection: "row", alignItems: "center", columnGap: 5 }}
    >
      <Animated.Text style={[{ fontSize: 16, lineHeight: 18 }, stijl]}>{emoji}</Animated.Text>
      <Text style={[tekst(12, 700), { color: c.inkt }]}>{aantal}</Text>
    </Pressable>
  );
}

/** Nog geen reactie: een lege lach van 18 die het blad met handelingen opent. */
export function ReageerKnop({ onPress }: { onPress?: () => void }) {
  const c = useCat();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Reageer met een emoji"
      onPress={onPress}
      style={{ width: 44, height: 44, marginVertical: -14, marginLeft: -12, marginRight: -12, alignItems: "center", justifyContent: "center" }}
    >
      <Lach maat={18} kleur={c.tekstTweede} />
    </Pressable>
  );
}

/** De tijd onder een bericht (kaartjesletter, labelkleur). */
export function Tijd({ tekst: t }: { tekst: string }) {
  const c = useCat();
  return <Text style={[kaartjeTekst, { color: c.label }]}>{t}</Text>;
}

/** De status onder je eigen laatste bericht: "Gelezen · 16:56", "Verzonden · nu". */
export function Status({ tekst: t }: { tekst: string }) {
  const c = useCat();
  return <Text style={[statusTekst, { color: c.tekstTweede }]}>{t}</Text>;
}

/** Niet verzonden: het woord in de gevarenkleur en een ronde knop van 44 om het opnieuw te proberen. */
export function NietVerzonden({ onOpnieuw }: { onOpnieuw?: () => void }) {
  const c = useCat();
  const woord = { ...letter(600), fontSize: 11, letterSpacing: 0.88, textTransform: "uppercase" as const, lineHeight: 11 * 1.7, color: c.gevaar };
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Text accessibilityRole="alert" style={[woord, { marginTop: 4 }]}>
        Niet verzonden
      </Text>
      {onOpnieuw ? (
        <Pressable
          accessibilityRole="button"
          onPress={onOpnieuw}
          style={{ height: 44, marginTop: 4, marginBottom: 8, paddingHorizontal: 18, justifyContent: "center", borderWidth: 1, borderColor: c.gevaar, borderRadius: 22 }}
        >
          <Text style={woord}>Opnieuw proberen</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
