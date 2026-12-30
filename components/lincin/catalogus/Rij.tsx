import type { ReactNode } from "react";
import { Platform, Pressable, Text, TextInput, View, type TextInputProps, type TextStyle } from "react-native";

import { Band, Schakelaar } from "./Delen";
import { GlasBlad } from "./Blad";
import { kaartjeTekst, NAAD, tekst, useCat } from "./stijl";

/**
 * De rijen van Jij, Instellingen en Profiel bewerken (ontwerp "app vanuit
 * de code"): een band van 60 met een naad erboven, links de tekst van 16,
 * rechts de waarde in kaartjesletter (hoogstens 170 breed) en een ›.
 */
export function Rij({
  label,
  waarde,
  pijl = true,
  gevaar = false,
  onPress,
  voor,
  uit = false,
  toegank,
}: {
  label: string;
  waarde?: string;
  /** Zonder pijl: een regel die alleen iets zegt (Versleuteling) of zelf de handeling is (Uitloggen). */
  pijl?: boolean;
  gevaar?: boolean;
  onPress?: () => void;
  /** Iets kleins vóór de waarde (de foto op Profiel bewerken). */
  voor?: ReactNode;
  uit?: boolean;
  /** Een eigen label voor de schermlezer. */
  toegank?: string;
}) {
  const c = useCat();
  return (
    <Band
      hoogte={60}
      onPress={uit ? undefined : onPress}
      label={toegank ?? (waarde ? `${label}, ${waarde}` : label)}
      style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12, opacity: uit ? 0.4 : 1 }}
    >
      <Text numberOfLines={1} style={[tekst(16), { flex: 1, minWidth: 0, color: gevaar ? c.gevaar : c.inkt }]}>
        {label}
      </Text>
      {voor}
      {waarde ? (
        <Text numberOfLines={1} style={[kaartjeTekst, { color: c.label, maxWidth: 170 }]}>
          {waarde}
        </Text>
      ) : null}
      {pijl ? <Text style={[tekst(18), { color: c.label }]}>›</Text> : null}
    </Band>
  );
}

/** Een rij met een schakelaar: de tekst, eronder een uitleg, rechts de schakelaar. */
export function SchakelRij({ label, uitleg, aan, zet }: { label: string; uitleg?: string; aan: boolean; zet: (v: boolean) => void }) {
  const c = useCat();
  return (
    <Band hoogte={60} style={{ flexDirection: "row", alignItems: "center", columnGap: 12, paddingHorizontal: 12 }}>
      <View style={{ flex: 1, minWidth: 0, rowGap: 3 }}>
        <Text numberOfLines={1} style={[tekst(16), { color: c.inkt }]}>
          {label}
        </Text>
        {uitleg ? (
          <Text numberOfLines={1} style={[tekst(13), { color: c.tekstTweede }]}>
            {uitleg}
          </Text>
        ) : null}
      </View>
      <Schakelaar aan={aan} onWissel={zet} label={label} />
    </Band>
  );
}

/** De kop van een groep rijen: 40 hoog, kaartjesletter in de labelkleur. */
export function GroepKop({ titel }: { titel: string }) {
  const c = useCat();
  return (
    <Band hoogte={40} style={{ justifyContent: "center", paddingHorizontal: 12 }}>
      <Text accessibilityRole="header" style={[kaartjeTekst, { color: c.label }]}>
        {titel}
      </Text>
    </Band>
  );
}

/** Een keuze in een blad van glas: de opties onder elkaar, de gekozen met een vinkje. */
export function KeuzeBlad({
  open,
  sluit,
  kop,
  opties,
}: {
  open: boolean;
  sluit: () => void;
  kop: string;
  opties: { label: string; aan: boolean; kies: () => void }[];
}) {
  const c = useCat();
  return (
    <GlasBlad open={open} sluit={sluit} kop={kop}>
      {opties.map((o) => (
        <Pressable
          key={o.label}
          accessibilityRole="radio"
          accessibilityState={{ selected: o.aan }}
          onPress={() => {
            o.kies();
            sluit();
          }}
          style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.haarlijn }}
        >
          <Text style={[tekst(16), { flex: 1, color: c.inkt }]}>{o.label}</Text>
          {o.aan ? <Text style={[tekst(16), { color: c.inkt }]}>✓</Text> : null}
        </Pressable>
      ))}
    </GlasBlad>
  );
}

/**
 * Een veld als in Profiel bewerken: het label in kaartjesletter, eronder
 * de invoer van 16 zonder kader (44 hoog), in een band met 14 marge.
 * `fout` staat er in de gevarenkleur onder; anders `uitleg`.
 */
export function VeldRij({
  label,
  fout,
  uitleg,
  voor,
  hoogte = 44,
  ...invoer
}: TextInputProps & { label: string; fout?: string | null; uitleg?: string; voor?: string; hoogte?: number }) {
  const c = useCat();
  return (
    <View testID="band" style={{ flexShrink: 0, rowGap: 6, paddingVertical: 14, paddingHorizontal: 12, borderTopWidth: NAAD, borderTopColor: c.naad }}>
      <Text style={[kaartjeTekst, { color: c.label }]}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: invoer.multiline ? "flex-start" : "center", minHeight: hoogte }}>
        {voor ? <Text style={[tekst(16), { color: c.tekstTweede }]}>{voor}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.tekstTweede}
          {...invoer}
          style={[
            {
              flex: 1,
              minWidth: 0,
              minHeight: hoogte,
              padding: 0,
              borderWidth: 0,
              backgroundColor: "transparent",
              color: c.inkt,
              ...tekst(16),
              ...(invoer.multiline ? { paddingTop: 12, textAlignVertical: "top" as const } : null),
              ...(Platform.OS === "web" ? { outlineStyle: "none" } : null),
            } as unknown as TextStyle,
            invoer.style,
          ]}
        />
      </View>
      {fout ? (
        <Text style={[tekst(13, 400, 1.35), { color: c.gevaar }]}>{fout}</Text>
      ) : uitleg ? (
        <Text style={[tekst(13, 400, 1.35), { color: c.tekstTweede }]}>{uitleg}</Text>
      ) : null}
    </View>
  );
}

/** Een regel lopende tekst tussen de rijen: een uitleg, of wat er misging. */
export function UitlegRij({ tekst: t, gevaar = false }: { tekst: string; gevaar?: boolean }) {
  const c = useCat();
  return (
    <Band style={{ paddingVertical: 14, paddingHorizontal: 12 }}>
      <Text style={[tekst(15, 400, 1.4), { color: gevaar ? c.gevaar : c.tekstTweede }]}>{t}</Text>
    </Band>
  );
}
