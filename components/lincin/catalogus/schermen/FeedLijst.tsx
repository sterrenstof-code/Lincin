import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { Kaartje, type Regel } from "../Kaartje";
import { Kop, Meldingen, Plus } from "../Kop";
import { Doorsturen, HartHoekig, Praat, Puntjes } from "../Pictogram";
import { Scherm } from "../Scherm";
import { kaartjeTekst, KOP_ZWEEF, letter, NAAD, tekst, titel, useCat, VOET_ZWEEF, wazig } from "../stijl";
import { Tabbalk, type CatTab } from "../Tabbalk";
import { Linc } from "../Voorwerp";
import type { LincBeeld } from "./LijstViews";

/**
 * De feed (ontwerp "app vanuit de code", Feed licht en donker).
 *
 * Eén kolom: per bijdrage een kop met de maker en zijn kaartje, het
 * voorwerp groot in het midden (een foto zoomt heel langzaam), de
 * handelingen Leuk, reacties en Stuur door, en daaronder wie het leuk vond,
 * het bijschrift en "Bekijk alle n reacties". Kop en tabbalk zweven als
 * glas boven de lijst. De reacties openen als blad over de feed
 * (`ReactiesBlad`), zodat je niet weg hoeft.
 */

export type FeedRij = {
  id: string;
  voorwerp: ReactNode;
  /** Een foto: die zoomt langzaam (het ontwerp: 16 s heen en weer). */
  foto: boolean;
  linc: LincBeeld;
  regels: Regel[];
  label: string;
  vindIkLeuk: boolean;
  /** Mag je hier een hartje op zetten (een poll stemt). */
  leukbaar: boolean;
  reacties: number;
  /** "Geliked door **x** en **n anderen**"; null als nog niemand. */
  gelikedDoor: { naam: string; rest: number } | null;
  wie: string;
  gebruiker: string | null;
  bijschrift: string;
  eigen: boolean;
};

export type FeedDoe = {
  open: (id: string) => void;
  leuk: (id: string) => void;
  /** Dubbel tikken op het beeld: alleen aanzetten. */
  dubbel: (id: string) => void;
  reacties: (id: string) => void;
  doorsturen: (id: string) => void;
  meer: (id: string) => void;
  profiel: (gebruiker: string) => void;
  meldingen: () => void;
  nieuw: () => void;
  tab: (t: CatTab) => void;
};

export function FeedLijst({
  regels,
  rijen,
  nieuweMeldingen,
  ongelezen,
  berichten = 0,
  laden = false,
  fout,
  verbinding,
  laag,
  onScroll,
  doe,
}: {
  regels: Regel[];
  rijen: FeedRij[];
  nieuweMeldingen: number;
  ongelezen: boolean;
  /** Het aantal ongelezen berichten, bij Gesprekken in de tabbalk. */
  berichten?: number;
  laden?: boolean;
  fout?: { tekst: string; opnieuw: () => void };
  /**
   * Geen verbinding (ontwerp "Geen verbinding, licht"): een balk van glas
   * boven de tabbalk met de stand en "Opnieuw". `null`: alles in orde.
   */
  verbinding?: { tekst: string; opnieuw: () => void; bezig?: boolean } | null;
  /** Wat over de feed ligt: het reactieblad. */
  laag?: ReactNode;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  doe: FeedDoe;
}) {
  const c = useCat();
  // Eén tik opent (na 280 ms), twee tikken is een hartje — zoals in HomeView.
  const vorige = useRef<{ id: string; t: number } | null>(null);
  const wacht = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (wacht.current) clearTimeout(wacht.current);
    },
    [],
  );
  const tik = (id: string) => {
    const nu = Date.now();
    if (vorige.current?.id === id && nu - vorige.current.t < 280) {
      if (wacht.current) clearTimeout(wacht.current);
      wacht.current = null;
      vorige.current = null;
      doe.dubbel(id);
      return;
    }
    vorige.current = { id, t: nu };
    wacht.current = setTimeout(() => {
      wacht.current = null;
      doe.open(id);
    }, 280);
  };

  const kop = (
    <Kop
      glas
      regels={regels}
      rechts={
        <>
          <Meldingen nieuw={nieuweMeldingen} onPress={doe.meldingen} />
          <Plus onPress={doe.nieuw} />
        </>
      }
    />
  );
  const tabbalk = <Tabbalk glas actief="feed" ongelezen={ongelezen} berichten={berichten} onKies={doe.tab} />;
  // De verbindingsbalk staat in de voet, recht boven de tabbalk; de lijn schuift er ook onder door.
  const voet = verbinding ? (
    <>
      <GeenVerbinding {...verbinding} />
      {tabbalk}
    </>
  ) : (
    tabbalk
  );
  const zwevend = { boven: KOP_ZWEEF, onder: VOET_ZWEEF + (verbinding ? VERBINDING_HOOG : 0) };

  let inhoud: ReactNode;
  if (fout && rijen.length === 0) {
    inhoud = (
      <View testID="band" style={{ flex: 1, borderTopWidth: NAAD, borderTopColor: c.naad, padding: 12, alignItems: "center", justifyContent: "center", rowGap: 20 }}>
        <Text style={[tekst(15, 400, 1.35), { color: c.inkt, textAlign: "center" }]}>{fout.tekst}</Text>
        {/* Met de verbindingsbalk staat "Opnieuw" daar al; niet twee keer. */}
        {verbinding ? null : <Pressable accessibilityRole="button" onPress={fout.opnieuw} style={{ height: 44, paddingHorizontal: 18, borderWidth: 1, borderColor: c.inkt, justifyContent: "center" }}>
          <Text style={[kaartjeTekst, { color: c.inkt }]}>Opnieuw</Text>
        </Pressable>}
      </View>
    );
  } else if (laden && rijen.length === 0) {
    inhoud = <View style={{ flex: 1, borderTopWidth: NAAD, borderTopColor: c.naad }} />;
  } else if (rijen.length === 0) {
    inhoud = (
      <View testID="band" style={{ flex: 1, borderTopWidth: NAAD, borderTopColor: c.naad, padding: 12, alignItems: "center", justifyContent: "center", rowGap: 28 }}>
        <View style={{ width: 200, height: 250, borderWidth: 1, borderStyle: "dashed", borderColor: c.inkt }} />
        <Text style={[titel(34, 1), { color: c.inkt, textAlign: "center" }]}>{"Nog niets nieuws\nvandaag."}</Text>
        <Pressable accessibilityRole="button" onPress={doe.nieuw} style={{ height: 48, paddingHorizontal: 20, backgroundColor: c.inkt, justifyContent: "center" }}>
          <Text style={[kaartjeTekst, { color: c.tekstOpInkt }]}>+ Maak zelf iets</Text>
        </Pressable>
      </View>
    );
  } else {
    inhoud = rijen.map((r) => <Blok key={r.id} r={r} doe={doe} tik={tik} />);
  }

  return (
    <Scherm kop={kop} voet={voet} laag={laag} zwevend={zwevend} scrollProps={onScroll ? { onScroll, scrollEventThrottle: 32 } : undefined}>
      {inhoud}
    </Scherm>
  );
}

const VERBINDING_HOOG = 56;

/** De balk boven de tabbalk als de feed geen verbinding heeft: de stand links, "Opnieuw" in inkt rechts. */
function GeenVerbinding({ tekst: t, opnieuw, bezig = false }: { tekst: string; opnieuw: () => void; bezig?: boolean }) {
  const c = useCat();
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        { height: VERBINDING_HOOG, flexDirection: "row", alignItems: "stretch", backgroundColor: c.bladGlas, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,.3)" },
        wazig(24, 2.2),
      ]}
    >
      <View style={{ flex: 1, minWidth: 0, justifyContent: "center", paddingHorizontal: 12 }}>
        <Text numberOfLines={1} style={[tekst(15), { color: c.inkt }]}>
          {t}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: bezig, busy: bezig }}
        disabled={bezig}
        onPress={opnieuw}
        style={{ paddingHorizontal: 16, justifyContent: "center", backgroundColor: c.inkt, opacity: bezig ? 0.6 : 1 }}
      >
        <Text style={{ ...letter(600), fontSize: 11, letterSpacing: 1.1, lineHeight: 11 * 1.7, textTransform: "uppercase", color: c.tekstOpInkt }}>Opnieuw</Text>
      </Pressable>
    </View>
  );
}

/** Wat een bijdrage-blok kan: dezelfde handelingen in de feed en op de bijdragepagina. */
export type BlokDoe = Pick<FeedDoe, "leuk" | "reacties" | "doorsturen" | "meer" | "profiel">;

/**
 * Eén bijdrage in de feed. Ook de bijdragepagina tekent hem zo (`pagina`):
 * dan zonder ⋯ in de kop (die staat in de paginakop), zonder zoom en
 * zonder "Bekijk alle n reacties" (die staan er al onder).
 */
export function Blok({ r, doe, tik, pagina = false }: { r: FeedRij; doe: BlokDoe; tik: (id: string) => void; pagina?: boolean }) {
  const c = useCat();
  const knop = { height: 44, paddingHorizontal: 10, flexDirection: "row" as const, alignItems: "center" as const, columnGap: 7 };
  return (
    <View testID="bijdrage">
      {/* De kop: 64 hoog plus 10 erboven, met een naad over de volle breedte. */}
      <View style={{ height: 64 + 10 + NAAD, flexDirection: "row", alignItems: "center", columnGap: 12, paddingTop: 10, paddingRight: 20, paddingLeft: 30, borderTopWidth: NAAD, borderTopColor: c.naad }}>
        <Pressable
          accessibilityRole={r.gebruiker ? "link" : undefined}
          accessibilityLabel={r.gebruiker ? `Profiel van ${r.wie}` : undefined}
          disabled={!r.gebruiker}
          onPress={() => r.gebruiker && doe.profiel(r.gebruiker)}
        >
          <Linc maat={46} letterMaat={pagina ? 15 : 17} {...r.linc} />
        </Pressable>
        <Kaartje regels={r.regels} style={{ flex: 1 }} />
        {pagina ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="Meer" onPress={() => doe.meer(r.id)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Puntjes kleur={c.inkt} />
          </Pressable>
        )}
      </View>

      <View style={{ alignItems: "center", paddingTop: 6, paddingBottom: 2 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={r.label} accessibilityHint="Twee keer tikken: vind ik leuk" onPress={() => tik(r.id)} style={{ overflow: "hidden" }}>
          {r.foto && !pagina ? <Zoom>{r.voorwerp}</Zoom> : r.voorwerp}
        </Pressable>
      </View>

      <View testID="actierij" style={{ height: 44, flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 2 }}>
        {r.leukbaar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={r.vindIkLeuk ? "Vind ik niet meer leuk" : "Vind ik leuk"}
            accessibilityState={{ selected: r.vindIkLeuk }}
            onPress={() => doe.leuk(r.id)}
            style={knop}
          >
            <Klop aan={r.vindIkLeuk}>
              <HartHoekig kleur={c.inkt} vol={r.vindIkLeuk} vulling={c.accent} />
            </Klop>
            <Text style={[kaartjeTekst, { color: c.inkt }]}>Leuk</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`Reacties, ${r.reacties}`} onPress={() => doe.reacties(r.id)} style={knop}>
          <Praat kleur={c.inkt} />
          <Text style={[kaartjeTekst, { color: c.inkt }]}>{r.reacties === 1 ? "1 reactie" : `${r.reacties} reacties`}</Text>
        </Pressable>
        {r.eigen ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="Stuur als bericht" onPress={() => doe.doorsturen(r.id)} style={knop}>
            <Doorsturen kleur={c.inkt} />
            <Text style={[kaartjeTekst, { color: c.inkt }]}>Stuur door</Text>
          </Pressable>
        )}
      </View>

      <View style={{ paddingHorizontal: 30, paddingBottom: pagina ? 14 : 12, rowGap: 4 }}>
        {r.gelikedDoor ? (
          <Text style={[tekst(14, 400, 1.4), { color: c.inkt }]}>
            Geliked door <Text style={letter(600)}>{r.gelikedDoor.naam}</Text>
            {r.gelikedDoor.rest > 0 ? (
              <>
                {" en "}
                <Text style={letter(600)}>{r.gelikedDoor.rest === 1 ? "1 ander" : `${r.gelikedDoor.rest} anderen`}</Text>
              </>
            ) : null}
          </Text>
        ) : null}
        {r.bijschrift ? (
          <Text style={[tekst(14, 400, 1.4), { color: c.inkt }]}>
            <Text style={letter(600)} onPress={r.gebruiker ? () => doe.profiel(r.gebruiker!) : undefined}>
              {r.wie}
            </Text>{" "}
            {r.bijschrift}
          </Text>
        ) : null}
        {r.reacties > 0 && !pagina ? (
          <Pressable accessibilityRole="button" onPress={() => doe.reacties(r.id)} style={{ height: 28, justifyContent: "center", alignSelf: "flex-start" }}>
            <Text style={[kaartjeTekst, { color: c.inkt, textDecorationLine: "underline", textUnderlineOffset: 3 } as object]}>
              {r.reacties === 1 ? "Bekijk de reactie" : `Bekijk alle ${r.reacties} reacties`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** Een foto in de feed zoomt heel langzaam in en uit (1 → 1,08 in 16 s). */
function Zoom({ children }: { children: ReactNode }) {
  const rustig = useReducedMotion();
  const s = useSharedValue(1);
  useEffect(() => {
    if (rustig) return;
    s.value = withRepeat(withTiming(1.08, { duration: 16000, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [rustig, s]);
  const stijl = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={stijl}>{children}</Animated.View>;
}

/** Het hartje springt op als het aangaat: .6 → 1.4 → .92 → 1 in 0,6 s. */
export function Klop({ aan, children }: { aan: boolean; children: ReactNode }) {
  const rustig = useReducedMotion();
  const s = useSharedValue(1);
  const was = useRef(aan);
  useEffect(() => {
    if (aan && !was.current && !rustig) {
      s.value = 0.6;
      s.value = withSequence(withTiming(1.4, { duration: 270 }), withTiming(0.92, { duration: 150 }), withTiming(1, { duration: 180 }));
    }
    was.current = aan;
  }, [aan, rustig, s]);
  const stijl = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={stijl}>{children}</Animated.View>;
}
