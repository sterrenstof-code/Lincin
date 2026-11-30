import { useRouter } from "expo-router";

import { useFeedNews } from "@/lib/lincin/feed-news";
import { useUnread } from "@/lib/lincin/unread";

import type { CatTab } from "./Tabbalk";

const TAB_HREF: Record<CatTab, string> = {
  feed: "/feed",
  chats: "/chats",
  events: "/events",
  you: "/profile",
};

/**
 * De omlijsting van een hoofdpagina in catalogus: de tabbalk, ✳ en +.
 * Dezelfde routes en tellers als de kop en voet van de andere thema's
 * (components/lincin/chrome).
 */
export function useCatNav() {
  const router = useRouter();
  const unread = useUnread();
  const feedNieuw = useFeedNews();
  return {
    router,
    tab: (t: CatTab) => router.push(TAB_HREF[t] as never),
    meldingen: () => router.push("/notifications"),
    nieuw: () => router.push("/post-compose"),
    nieuweMeldingen: unread.notifications,
    ongelezen: unread.chats > 0,
    berichten: unread.chats,
    verzoeken: unread.friendRequests,
    /** Nieuwe bijdragen en reacties in de feed sinds je er keek. */
    feedNieuw,
  };
}

/** Terug, of naar een vaste pagina als er niets achter ligt (een gedeelde link). */
export function useTerug(standaard: string) {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace(standaard as never);
  };
}
