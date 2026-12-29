import { Fragment } from "react";
import { Text, type GestureResponderEvent, type StyleProp, type TextProps, type TextStyle } from "react-native";

import { openProfile } from "@/lib/lincin/desktop";
import { openExternal } from "@/lib/safe-url";

// Niet op een punt eindigen: "zie @tom." is @tom aan het eind van een zin.
const MENTION_REGEX = /@([a-z0-9._]{2,31}[a-z0-9_])/gi;
const URL_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;
// Leestekens die vaak direct na een URL staan en er niet bij horen
const TRAILING_PUNCT = /[.,;:!?)\]}>'"]+$/;

export type Part =
  | { type: "text"; value: string }
  | { type: "mention"; value: string }
  | { type: "url"; value: string };

/** Tekst in stukken: gewone tekst, @namen en links. Ook gebruikt door catalogus op desktop. */
export function tokenize(text: string): Part[] {
  const parts: Part[] = [];
  let lastIndex = 0;

  // Eerst URLs, daarna mentions binnen de overgebleven tekst
  for (const match of text.matchAll(URL_REGEX)) {
    const idx = match.index ?? 0;
    let url = match[0];
    const trailing = url.match(TRAILING_PUNCT)?.[0] ?? "";
    url = url.slice(0, url.length - trailing.length);

    if (idx > lastIndex) {
      pushTextWithMentions(parts, text.slice(lastIndex, idx));
    }
    parts.push({ type: "url", value: url });
    if (trailing) parts.push({ type: "text", value: trailing });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    pushTextWithMentions(parts, text.slice(lastIndex));
  }
  return parts;
}

function pushTextWithMentions(parts: Part[], text: string) {
  let lastIndex = 0;
  for (const match of text.matchAll(MENTION_REGEX)) {
    const idx = match.index ?? 0;
    // "a@bcd.nl" is een mailadres, geen vermelding van @bcd.nl.
    if (idx > 0 && /[a-z0-9._]/i.test(text[idx - 1])) continue;
    if (idx > lastIndex) {
      parts.push({ type: "text", value: text.slice(lastIndex, idx) });
    }
    parts.push({ type: "mention", value: match[1] });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", value: text.slice(lastIndex) });
  }
}

function openUrl(url: string) {
  openExternal(/^https?:\/\//i.test(url) ? url : `https://${url}`);
}

/**
 * Rendert tekst en maakt @handles tappable (naar /user/{handle})
 * en URLs (https://… of www.…) klikbaar — opent in de browser.
 * Werkt zowel op web als native.
 */
export function MentionsText({
  text,
  className,
  mineClass,
  otherClass,
  isMine,
  mentionStyle,
  linkStyle,
  ...rest
}: {
  text: string;
  className?: string;
  mineClass?: string;
  otherClass?: string;
  isMine?: boolean;
  /** Een eigen vorm voor @namen (catalogus: 600 in de tekstkleur van de bubbel, ook in donker). */
  mentionStyle?: StyleProp<TextStyle>;
  /** Een eigen vorm voor links. */
  linkStyle?: StyleProp<TextStyle>;
} & TextProps) {
  const parts = tokenize(text);
  /**
   * Een genoemde naam is vet, geen link in een andere kleur. Blauw is in
   * dit ontwerp alleen het merk en de e2e-badge, en een onderstreepte
   * blauwe naam midden in een reactie leest als een website die je
   * verlaat. Een URL blíjft onderstreept — die gaat wél ergens heen.
   */
  const mentionClass = isMine ? "text-cream font-bold" : "text-ink font-bold";
  const urlClass = isMine ? "text-cream underline" : "text-ink-soft underline";

  return (
    <Text {...rest} className={className} selectable>
      {parts.map((part, i) =>
        part.type === "mention" ? (
          <Text
            key={i}
            // Een naam in een bubbel of kaart neemt zelf de tik: niet ook de bubbel selecteren of de bijdrage openen.
            onPress={(e: GestureResponderEvent) => {
              e?.stopPropagation?.();
              openProfile(part.value.toLowerCase());
            }}
            accessibilityRole="link"
            accessibilityLabel={`Profiel van @${part.value}`}
            className={mentionStyle ? undefined : mentionClass}
            style={mentionStyle}
          >
            @{part.value}
          </Text>
        ) : part.type === "url" ? (
          <Text
            key={i}
            onPress={(e: GestureResponderEvent) => {
              e?.stopPropagation?.();
              openUrl(part.value);
            }}
            className={linkStyle ? undefined : urlClass}
            style={linkStyle}
          >
            {part.value}
          </Text>
        ) : (
          <Fragment key={i}>{part.value}</Fragment>
        )
      )}
    </Text>
  );
}
