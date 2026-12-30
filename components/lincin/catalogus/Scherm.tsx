import { createContext, useContext, useState, type ReactNode, type Ref } from "react";
import { ScrollView, View, type LayoutChangeEvent, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { KOP_ZWEEF, useCat, VOET_ZWEEF } from "./stijl";

/** Kop en voet zweven over de inhoud (glas); de inhoud schuift eronder door. */
export type Zwevend = { boven: number; onder: number };

/**
 * Het kader van een catalogusscherm: kop bovenaan, inhoud, en onderaan de
 * tabbalk of een invoerregel.
 *
 * In de app schuift de inhoud tussen kop en voet. De testpagina's
 * (app/dev/catalogus) zetten `vast`: dan staat alles op zijn volle hoogte
 * onder elkaar, zoals in de referentiebeelden, en bepaalt `hoogte` (uit
 * schermen.json) of er een vaste maat is waarbinnen de voet onderaan zakt.
 */
type Vast = { hoogte?: number } | null;
const VastCtx = createContext<Vast>(null);

export function VastScherm({ hoogte, children }: { hoogte?: number; children: ReactNode }) {
  return <VastCtx.Provider value={{ hoogte }}>{children}</VastCtx.Provider>;
}

export function useVast(): boolean {
  return useContext(VastCtx) !== null;
}

export function Scherm({
  kop,
  voet,
  laag,
  children,
  scrollProps,
  zwevend,
  scrollRef,
}: {
  kop: ReactNode;
  voet?: ReactNode;
  /** Wat over het hele scherm ligt: een dimlaag, een menu. */
  laag?: ReactNode;
  children: ReactNode;
  scrollProps?: Omit<ScrollViewProps, "children">;
  /** Vaste maten voor kop en voet; zonder: gemeten. `false`: kop en voet in de stroom (oude vorm). */
  zwevend?: Zwevend | false;
  scrollRef?: Ref<ScrollView>;
}) {
  const c = useCat();
  const vast = useContext(VastCtx);
  const insets = useSafeAreaInsets();
  // Sinds het ontwerp "app vanuit de code" zweven kop en voet op elk
  // scherm als glas. Zonder vaste maten meet het scherm ze zelf.
  const [gemeten, setGemeten] = useState({ boven: KOP_ZWEEF, onder: voet ? VOET_ZWEEF : 0 });
  if (zwevend !== false) {
    const maat = zwevend ?? gemeten;
    const meet = (k: "boven" | "onder") => (e: LayoutChangeEvent) => {
      const h = Math.round(e.nativeEvent.layout.height);
      if (!zwevend && h !== gemeten[k]) setGemeten((g) => ({ ...g, [k]: h }));
    };
    const boven = (
      <View onLayout={meet("boven")} style={{ position: "absolute", left: 0, right: 0, top: 0, zIndex: 4 }}>
        {kop}
      </View>
    );
    const onder = voet ? (
      <View onLayout={meet("onder")} style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 3 }}>
        {voet}
      </View>
    ) : null;
    const inhoud = { paddingTop: maat.boven, paddingBottom: voet ? maat.onder : 0 };
    if (vast) {
      return (
        <View testID="scherm" style={{ width: "100%", height: vast.hoogte, backgroundColor: c.vlak, position: "relative", overflow: "hidden" }}>
          <View style={[{ flex: 1, minHeight: 0 }, inhoud]}>{children}</View>
          {boven}
          {onder}
          {laag}
        </View>
      );
    }
    return (
      <View testID="scherm" style={{ flex: 1, backgroundColor: c.vlak, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={[{ flexGrow: 1 }, inhoud]} keyboardShouldPersistTaps="handled" {...scrollProps}>
            {children}
          </ScrollView>
          {boven}
          {onder}
          {laag}
        </View>
      </View>
    );
  }
  if (vast) {
    return (
      <View testID="scherm" style={{ width: "100%", height: vast.hoogte, backgroundColor: c.vlak, flexDirection: "column", position: "relative" }}>
        {kop}
        <View style={vast.hoogte ? { flex: 1, minHeight: 0 } : undefined}>{children}</View>
        {voet}
        {laag}
      </View>
    );
  }
  return (
    <View testID="scherm" style={{ flex: 1, backgroundColor: c.vlak, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      {kop}
      <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" {...scrollProps}>
        {children}
      </ScrollView>
      {voet}
      {laag}
    </View>
  );
}
