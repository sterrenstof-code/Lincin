import { useEffect, useState, type KeyboardEvent } from "react";

import { emojiVoorstellen, zetEmoji } from "@/lib/emoji";

/**
 * `:` begint overal een emoji, ook in de velden op desktop: een reactie, een
 * antwoord, een bericht, een reactie die je aanpast. Boven het veld komt een
 * lijst; ↑ ↓ kiest, Enter of Tab neemt hem, Esc laat hem weg tot je verder
 * typt, en een klik neemt hem ook. De lijst volgt uit de tekst zelf
 * (`emojiVoorstellen`), zoals op de telefoon.
 *
 * Het veld zet `onKeyDown` door; geeft die `true`, dan was de toets voor de
 * lijst en doet het veld er zelf niets meer mee.
 */
export function useEmojiVoorstel(waarde: string, zet: (v: string) => void) {
  const lijst = emojiVoorstellen(waarde);
  const [keuze, setKeuze] = useState(0);
  const [weg, setWeg] = useState<string | null>(null);
  useEffect(() => setKeuze(0), [waarde]);
  const open = lijst.length > 0 && weg !== waarde;
  const kies = (emoji: string) => zet(zetEmoji(waarde, emoji));
  const onKeyDown = (e: KeyboardEvent): boolean => {
    if (!open) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const d = e.key === "ArrowDown" ? 1 : -1;
      setKeuze((k) => (k + d + lijst.length) % lijst.length);
      return true;
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      kies(lijst[Math.min(keuze, lijst.length - 1)].emoji);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setWeg(waarde);
      return true;
    }
    return false;
  };
  return { open, lijst, keuze, kies, onKeyDown };
}

/** De lijst boven het veld; de ouder staat `position: relative`. */
export function EmojiLijst({ v }: { v: ReturnType<typeof useEmojiVoorstel> }) {
  if (!v.open) return null;
  return (
    <span className="emojilijst" role="listbox" aria-label="Emoji">
      {v.lijst.map((x, i) => (
        <button
          key={x.emoji}
          type="button"
          role="option"
          aria-selected={i === v.keuze}
          // Het veld houdt de focus: je typt gewoon verder.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => v.kies(x.emoji)}
        >
          <span style={{ fontSize: 20 }}>{x.emoji}</span>
          {x.name ? <span className="dim">:{x.name}</span> : null}
        </button>
      ))}
    </span>
  );
}
