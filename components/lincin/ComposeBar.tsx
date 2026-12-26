import * as ImagePicker from "expo-image-picker";
import { useEffect, useState, type ReactNode, type Ref } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { color, line, useThemeSpec } from "@/lib/design/theme";
import { lincinType, sans, serif } from "@/lib/design/type";
import { emojiVoorstellen, replaceEmoticons, zetEmoji } from "@/lib/emoji";
import { useT } from "@/lib/i18n";
import { useToast } from "@/lib/toast";

import { EmojiPicker } from "./EmojiPicker";
import { MentionSuggestions, useMentionSuggest } from "./MentionSuggest";
import { BORDER, Btn, GUTTER, Mono } from "./ui";
import { prepareImageForUpload } from "@/lib/image-prep";

/**
 * De balk onderaan een bladzijde en een gesprek (README §02, §05):
 * `☺` 44 · invoer 44 · `↑` 44, één doorlopende rij zonder kieren.
 *
 * `☺` opent het reactievak erboven: Emoji | GIF | Sticker | ×. Wat een
 * emoji dóet bepaalt de aanroeper — op een bladzijde is het een reactie
 * op de bijdrage, in een gesprek gaat hij in het bericht.
 */

/** De hoogte van de magazinebalk (Bijdrage Voorbeeld). */
const MAG_BAR = 64;

const EMOJI = ["🔥", "❤️", "😂", "😮", "🥹", "👏", "🌊", "🌅", "☕", "🛶", "🎧", "✨"];

/** `:naam` aan het eind van wat je typt: dat is een emoji die je zoekt. */

/**
 * Emoji-suggesties bij het typen, zoals in een gesprek.
 *
 * Het gesprek had ze al (`app/chat/[id].tsx`): `:monk` toont 🐒 erboven,
 * Tab neemt de eerste, en `:)` wordt 🙂. Deze balk — reacties op een
 * bijdrage of poll — had er niets van, dus werkte hetzelfde gebaar op de
 * ene plek wel en een scherm verder niet. De lijst wordt afgeleid van de
 * tekst, niet bewaard: wat je typt ís de toestand.
 */
export function useEmojiSuggest(value: string, onChange: (v: string) => void) {
  const list = emojiVoorstellen(value);
  const apply = (emoji: string) => onChange(zetEmoji(value, emoji));
  const onChangeText = (text: string) => onChange(replaceEmoticons(text));
  // Op web: Tab neemt de eerste suggestie, zoals in een gesprek.
  const onKeyPress = (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
    if (Platform.OS !== "web" || e.nativeEvent.key !== "Tab" || list.length === 0) return;
    e.preventDefault?.();
    apply(list[0].emoji);
  };
  return { list, apply, onChangeText, onKeyPress };
}

/**
 * Emoji én @-namen in één: de lijst die er staat, en één Tab die de
 * voorgekozen suggestie neemt — eerst een naam, anders een emoji.
 */
export function useComposeSuggest(value: string, onChange: (v: string) => void) {
  const emoji = useEmojiSuggest(value, onChange);
  const mention = useMentionSuggest(value, onChange);
  const onKeyPress = (e: { nativeEvent: { key: string }; preventDefault?: () => void }) => {
    if (mention.onKeyPress(e)) return;
    emoji.onKeyPress(e);
  };
  return { ...emoji, onKeyPress, mention };
}

/**
 * Een invoer die meerdere regels toelaat, zoals in een gesprek.
 *
 * Een comment was één regel en Return verstuurde meteen — wie een tweede
 * zin op een nieuwe regel wou zetten, had zijn comment al gepost. Nu
 * werkt het als in een gesprek: op web verstuurt Enter en maakt
 * Shift+Enter een nieuwe regel; op een telefoon is Return een nieuwe regel
 * en verstuurt de ↑. Het veld groeit mee tot `maxH` en scrolt daarna.
 */
export function useMultilineInput({
  value,
  onSend,
  suggest,
  minH,
  maxH = 120,
}: {
  value: string;
  onSend: () => void;
  suggest: ReturnType<typeof useComposeSuggest>;
  minH: number;
  maxH?: number;
}) {
  const [h, setH] = useState(minH);
  // Na versturen is het veld leeg: terug naar één regel.
  useEffect(() => {
    if (!value) setH(minH);
  }, [value, minH]);
  const onKeyPress = (e: { nativeEvent: { key: string; shiftKey?: boolean }; preventDefault?: () => void }) => {
    if (Platform.OS !== "web") return;
    if (e.nativeEvent.key === "Enter" && !e.nativeEvent.shiftKey) {
      e.preventDefault?.();
      onSend();
      return;
    }
    suggest.onKeyPress(e);
  };
  return {
    multiline: true as const,
    onKeyPress,
    // Alleen bij een echte verandering, anders kan de gemeten hoogte het
    // veld blijven doen groeien.
    onContentSizeChange: (e: { nativeEvent: { contentSize: { height: number } } }) => {
      const next = Math.ceil(e.nativeEvent.contentSize.height);
      setH((prev) => (Math.abs(prev - next) <= 1 ? prev : next));
    },
    height: Math.min(maxH, Math.max(minH, h)),
    scrollEnabled: h > maxH,
    // Op web telt de rand van het veld niet mee in de gemeten hoogte, dus
    // stond er bij één regel al een schuifbalk. Pas scrollen als het moet.
    overflow: (h > maxH ? "scroll" : "hidden") as "scroll" | "hidden",
  };
}

export function EmojiSuggestions({
  list,
  onPick,
  round,
  pad = GUTTER,
}: {
  list: { name: string; emoji: string }[];
  onPick: (emoji: string) => void;
  /** Modern: pillen. Kleur en magazine: vakjes met een rand. */
  round: boolean;
  /** De zijmarge van de rij; het desktoppaneel gebruikt 20. */
  pad?: number;
}) {
  if (list.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={{ gap: 6, paddingHorizontal: pad, paddingTop: 8 }}
    >
      {list.map(({ name, emoji }) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          accessibilityLabel={`${emoji} :${name}`}
          onPress={() => onPick(emoji)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            height: 34,
            paddingHorizontal: 10,
            backgroundColor: round ? color("paper", "glass") : color("paper"),
            ...(round
              ? { borderRadius: 999, borderWidth: 1, borderColor: color("ink", "postRule") }
              : { borderWidth: BORDER, borderColor: line() }),
          }}
        >
          <Text style={{ fontSize: 18, lineHeight: 22 }}>{emoji}</Text>
          <Text style={[lincinType.meta, { textTransform: "none", color: color("ink", "inkDim") }]}>:{name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function ComposeBar({
  value,
  onChange,
  onSend,
  placeholder,
  boxOpen,
  onToggleBox,
  sending = false,
  above,
  inputRef,
}: {
  /** Het veld zelf, om het te focussen (Antwoord zet de balk in antwoord-stand). */
  inputRef?: Ref<TextInput>;
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  boxOpen: boolean;
  onToggleBox: () => void;
  sending?: boolean;
  /** De antwoordregel of het reactievak, bóven de rij. */
  above?: ReactNode;
}) {
  const spec = useThemeSpec();
  const emoji = useComposeSuggest(value, onChange);
  const field = useMultilineInput({ value, onSend, suggest: emoji, minH: MAG_BAR });
  if (spec.id === "modern") {
    return (
      <ModernBar
        value={value}
        onChange={onChange}
        onSend={onSend}
        placeholder={placeholder}
        boxOpen={boxOpen}
        onToggleBox={onToggleBox}
        sending={sending}
        above={above}
        emoji={emoji}
        inputRef={inputRef}
      />
    );
  }
  // Magazine (Bijdrage Voorbeeld): één balk van 64 onder een lijn van 2
  // inkt — ☺ in een cel van 56, het veld in serif, en rechts de verzendcel
  // van 64: grijs tot er iets te sturen is, dan rood (HANDOFF "Schrijfbalk").
  const ready = value.trim().length > 0 && !sending;
  const empty = value.length === 0;
  return (
    <View style={{ borderTopWidth: 2, borderTopColor: color("ink"), backgroundColor: color("paper") }}>
      {above}
      <EmojiSuggestions list={emoji.list} onPick={emoji.apply} round={false} />
      <MentionSuggestions list={emoji.mention.list} onPick={emoji.mention.apply} round={false} />
      <View style={{ flexDirection: "row", alignItems: "stretch", minHeight: 64 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Emoji en gifs"
          accessibilityState={{ expanded: boxOpen }}
          onPress={onToggleBox}
          style={{ width: 56, alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderRightColor: color("ink", "postRule"), backgroundColor: boxOpen ? color("ink") : "transparent" }}
        >
          <Text style={{ fontSize: 18, lineHeight: 22, color: boxOpen ? color("paper") : color("ink") }}>☺</Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={emoji.onChangeText}
          onKeyPress={field.onKeyPress}
          multiline
          onContentSizeChange={field.onContentSizeChange}
          scrollEnabled={field.scrollEnabled}
          placeholder={placeholder}
          placeholderTextColor={color("ink", "inkDim")}
          editable={!sending}
          style={[
            serif(empty),
            {
              flex: 1,
              minWidth: 0,
              alignSelf: "center",
              height: field.height,
              overflow: field.overflow,
              fontSize: 18,
              lineHeight: 22,
              paddingHorizontal: 16,
              paddingVertical: (MAG_BAR - 22) / 2,
              textAlignVertical: "top",
              color: color("ink"),
              backgroundColor: "transparent",
              ...(Platform.OS === "web" ? { outlineWidth: 0 } : null),
            } as object,
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Verstuur"
          accessibilityState={{ disabled: !ready }}
          onPress={onSend}
          disabled={!ready}
          style={{ width: 64, alignItems: "center", justifyContent: "center", backgroundColor: ready ? color("red") : color("ink", "pillSoft") }}
        >
          <Text style={{ fontSize: 18, lineHeight: 22, color: "#F7F4EE" }}>↑</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * "ANTWOORD AAN Lotte ×": boven de schrijfbalk zolang je antwoordt
 * (Bijdrage Voorbeeld 1d). Het kruisje zet hem terug op een gewone reactie.
 */
export function ReplyStrip({ label, name, onCancel }: { label: string; name: string; onCancel: () => void }) {
  return (
    <View style={{ height: 36, paddingHorizontal: GUTTER, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: color("ink", "postRule") }}>
      <Text numberOfLines={1} style={[sans(700), { flex: 1, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, textTransform: "uppercase", color: color("ink", "inkDim") }]}>
        {label} <Text style={{ color: color("ink"), textTransform: "none", letterSpacing: 0.2 }}>{name}</Text>
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Annuleer antwoord" onPress={onCancel} hitSlop={12}>
        <Text style={{ fontSize: 16, lineHeight: 20, color: color("ink") }}>×</Text>
      </Pressable>
    </View>
  );
}

/**
 * Dezelfde balk in modern: één pil van glas in plaats van drie vakken met
 * een inktrand. ☺ en ↑ zijn ronde knoppen erin, zoals de rest van modern
 * rond is; kleur en magazine houden hun rechte rij.
 */
function ModernBar({
  value,
  onChange,
  onSend,
  placeholder,
  boxOpen,
  onToggleBox,
  sending,
  above,
  emoji,
  inputRef,
}: {
  inputRef?: Ref<TextInput>;
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  boxOpen: boolean;
  onToggleBox: () => void;
  sending: boolean;
  above?: ReactNode;
  emoji: ReturnType<typeof useComposeSuggest>;
}) {
  const ink = color("ink");
  const field = useMultilineInput({ value, onSend, suggest: emoji, minH: 38 });
  const round = (fill: boolean) => ({
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: fill ? ink : "transparent",
  });
  return (
    <View style={{ paddingTop: 8, paddingBottom: 12 }}>
      {above}
      <EmojiSuggestions list={emoji.list} onPick={emoji.apply} round />
      <MentionSuggestions list={emoji.mention.list} onPick={emoji.mention.apply} round />
      <View
        // De pil zelf houdt de zijmarge; de suggesties erboven schuiven van
        // rand tot rand.
        style={{ marginHorizontal: GUTTER, marginTop: emoji.list.length || emoji.mention.list.length ? 8 : 0 }}
      >
      <View
        style={{
          flexDirection: "row",
          // Knoppen blijven onderaan als het veld meerdere regels hoog wordt,
          // en de pil wordt dan een afgeronde rechthoek.
          alignItems: "flex-end",
          gap: 4,
          padding: 4,
          borderRadius: field.height > 38 ? 23 : 999,
          borderWidth: 1,
          borderColor: color("ink", "postRule"),
          backgroundColor: color("paper", "glass"),
          ...(Platform.OS === "web"
            ? ({ backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)" } as object)
            : null),
        }}
      >
        <Pressable accessibilityRole="button" accessibilityLabel="Emoji en gifs" onPress={onToggleBox} style={round(boxOpen)}>
          <Text style={{ fontSize: 18, lineHeight: 22, color: boxOpen ? color("paper") : ink }}>☺</Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={emoji.onChangeText}
          onKeyPress={field.onKeyPress}
          multiline
          onContentSizeChange={field.onContentSizeChange}
          scrollEnabled={field.scrollEnabled}
          placeholder={placeholder}
          placeholderTextColor={color("ink", "inkDim")}
          editable={!sending}
          style={[
            lincinType.body,
            {
              flex: 1,
              minWidth: 0,
              height: field.height,
              overflow: field.overflow,
              paddingHorizontal: 6,
              paddingVertical: 9,
              textAlignVertical: "top",
              color: ink,
              backgroundColor: "transparent",
              ...(Platform.OS === "web" ? { outlineWidth: 0 } : null),
            } as object,
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Verstuur"
          accessibilityState={{ disabled: !value.trim() || sending }}
          onPress={onSend}
          disabled={!value.trim() || sending}
          style={[round(false), { backgroundColor: value.trim() && !sending ? color("red") : color("ink", "pillSoft") }]}
        >
          <Text style={{ fontSize: 17, lineHeight: 20, color: "#F7F4EE" }}>↑</Text>
        </Pressable>
      </View>
      </View>
    </View>
  );
}

/**
 * Het reactievak: Emoji | GIF | Sticker | ×.
 *
 * De GIF-tab kent geen zoekdienst; hij opent de beeldkiezer van het
 * toestel (een gif uit je eigen rol is ook een gif). Sticker is
 * uitgeschakeld, zoals in het ontwerp.
 */
export function ReactBox({
  onClose,
  onEmoji,
  onImage,
  active,
}: {
  onClose: () => void;
  onEmoji: (emoji: string) => void;
  onImage?: (uri: string) => void;
  /** Emoji die nu aan staan (een bladzijde kleurt ze zuur). */
  active?: Set<string>;
}) {
  const t = useT();
  const toast = useToast();
  const [tab, setTab] = useState<"emoji" | "gif">("emoji");
  // Verkleinen duurt bij een grote foto even; zonder deze stand tikte je nog eens.
  const [preparing, setPreparing] = useState(false);
  // "Meer": de volledige kiezer onder de twaalf vaste.
  const [more, setMore] = useState(false);
  const ink = color("ink");

  async function pick() {
    if (!onImage || preparing) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 1,
        allowsEditing: false,
        selectionLimit: 1,
      });
      const asset = result.canceled ? null : result.assets?.[0] ?? null;
      if (!asset?.uri) return;
      setPreparing(true);
      // `quality: 1` blijft: lager laat iOS een GIF omzetten naar een stilstaande
      // JPEG. Een gewone foto verkleinen we hier zelf; een GIF laat
      // prepareImageForUpload met rust.
      const prepared = await prepareImageForUpload(asset.uri, { mimeType: asset.mimeType, width: asset.width, height: asset.height });
      onImage(prepared.uri);
    } catch {
      // Een foto die niet uit iCloud komt: vroeger een tik waarna niets gebeurde.
      toast.error("Dat beeld kon niet geladen worden.", { action: { label: "Opnieuw", onPress: () => void pick() } });
    } finally {
      setPreparing(false);
    }
  }

  return (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: 8 }}>
      <View style={{ borderWidth: BORDER, borderBottomWidth: 0, borderColor: ink, backgroundColor: color("paper") }}>
        <View style={{ flexDirection: "row", borderBottomWidth: BORDER, borderBottomColor: ink }}>
          <Tab label="Emoji" on={tab === "emoji"} onPress={() => setTab("emoji")} />
          <Tab label="GIF" on={tab === "gif"} onPress={() => setTab("gif")} border />
          <Tab label="Sticker" disabled border />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.cancel}
            onPress={onClose}
            style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center", borderLeftWidth: BORDER, borderLeftColor: ink }}
          >
            <Text style={{ fontSize: 14, color: ink }}>×</Text>
          </Pressable>
        </View>
        {tab === "emoji" ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", backgroundColor: ink, gap: BORDER }}>
            {EMOJI.map((e) => {
              const on = active?.has(e);
              return (
                <Pressable
                  key={e}
                  accessibilityRole="button"
                  accessibilityLabel={e}
                  accessibilityState={{ selected: !!on }}
                  onPress={() => onEmoji(e)}
                  style={{
                    width: `${100 / 6}%`,
                    flexGrow: 1,
                    flexBasis: `${100 / 6 - 1}%`,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? color("acid") : color("paper"),
                  }}
                >
                  <Text style={{ fontSize: 24, lineHeight: 30 }}>{e}</Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.moreEmoji}
              accessibilityState={{ expanded: more }}
              onPress={() => setMore((v) => !v)}
              style={{ width: "100%", height: 36, alignItems: "center", justifyContent: "center", backgroundColor: more ? color("tint") : color("paper") }}
            >
              <Text style={[sans(700), { fontSize: 9, lineHeight: 12, letterSpacing: 1.4, textTransform: "uppercase", color: ink }]}>
                {t.moreEmoji} {more ? "▴" : "▾"}
              </Text>
            </Pressable>
            {more ? (
              <View style={{ width: "100%", backgroundColor: color("paper") }}>
                <EmojiPicker onPick={onEmoji} selected={active} height={220} />
              </View>
            ) : null}
          </View>
        ) : (
          <ScrollView horizontal={false} style={{ maxHeight: 160 }} contentContainerStyle={{ padding: 10, gap: 8 }}>
            <Mono variant="tiny" tone="dim" style={{ textTransform: "none" }}>
              {t.searchGif}
            </Mono>
            <Btn label={preparing ? "Bezig…" : "Kies een gif of beeld"} fill height={36} onPress={pick} disabled={!onImage || preparing} />
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function Tab({
  label,
  on = false,
  onPress,
  disabled = false,
  border = false,
}: {
  label: string;
  on?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  border?: boolean;
}) {
  const ink = color("ink");
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={{
        flex: 1,
        height: 34,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? ink : "transparent",
        borderLeftWidth: border ? BORDER : 0,
        borderLeftColor: ink,
      }}
    >
      <Text style={[lincinType.action, { letterSpacing: 0.6, color: on ? color("paper") : disabled ? color("ink", "inkDim") : ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}
