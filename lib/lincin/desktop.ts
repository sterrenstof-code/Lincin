import { router } from "expo-router";
import { useWindowDimensions } from "react-native";

import { useThemeSpec } from "@/lib/design/theme";

/**
 * Desktop (handoff 23 sep): vanaf 1024px breed een balk bovenaan met de
 * vier tabbladen (components/lincin/desktop/Shell.tsx) en daaronder de
 * pagina, hoogstens 1440 breed.
 *
 * Een bijdrage, een gesprek of een profiel zijn gewone schermen —
 * `/post/[id]`, `/chat/[id]`, `/user/[username]` — die op desktop hun
 * desktopvorm tekenen. De URL is waar je bent, en de terugknop van de
 * browser werkt.
 */

const DESKTOP_MIN = 1024;
/** De lijst links op Gesprekken. */
export const LIST_W = 280;
/** De commentkolom op een bijdrage. */
export const COMMENTS_W = 420;

function isDesktopWidth(width: number): boolean {
  return width >= DESKTOP_MIN;
}

export function useIsDesktop(): boolean {
  const { width } = useWindowDimensions();
  // Catalogus heeft geen desktopvorm: op een breed scherm staat de telefoonvorm in een kolom (app/_layout.tsx).
  const catalogus = useThemeSpec().layout === "catalogus";
  return !catalogus && isDesktopWidth(width);
}

/** Een bijdrage: op een telefoon het scherm, op desktop dat scherm op volle breedte. */
export function openPost(id: string) {
  router.push(`/post/${id}` as never);
}

export function openProfile(username: string) {
  router.push(`/user/${username}` as never);
}

export function openThread(chatId: string) {
  router.push(`/chat/${chatId}` as never);
}

const LAATSTE_KEY = "lincin.laatste-gesprek.v1";

/** Het gesprek dat je op dit toestel het laatst open had (web; leeg als de opslag niet kan). */
export function laatsteGesprek(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(LAATSTE_KEY);
  } catch {
    return null;
  }
}

/** Onthoud dit gesprek als het laatst geopende. */
export function bewaarLaatsteGesprek(chatId: string | null) {
  if (!chatId) return;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(LAATSTE_KEY, chatId);
  } catch {
    // Niet kunnen bewaren: dan opent Gesprekken de volgende keer zoals voorheen.
  }
}

/**
 * Welk gesprek Gesprekken toont als er niets gekozen is. De lijst is
 * nieuwste-eerst gesorteerd.
 *
 * Eerst het gesprek dat je de vorige keer open had (Tom, 30 nov 2026: "open
 * de laatste die open was"), zolang het nog in de lijst staat — ook als er
 * elders iets ongelezen is.
 *
 * Zonder zo'n gesprek: het laatste, maar alleen als er niets ongelezen is.
 * Vroeger opende het juist het laatste ongelezen — en openen is lezen: je
 * kwam naar Gesprekken om te zien wat er nieuw was, en het was al weg voor
 * je het zag. Is er iets ongelezen, dan opent er niets en kies je zelf.
 */
export function pickThread(chatId: string | null, sorted: { id: string; unread_count?: number | null }[]): string | null {
  if (chatId) return chatId;
  const laatste = laatsteGesprek();
  if (laatste && sorted.some((c) => c.id === laatste)) return laatste;
  if (sorted.some((c) => (c.unread_count ?? 0) > 0)) return null;
  return sorted[0]?.id ?? null;
}
