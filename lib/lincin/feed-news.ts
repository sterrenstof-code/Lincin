import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "expo-router";
import { useEffect, useMemo, useState } from "react";

import { listUnifiedFeed } from "@/lib/api/posts";
import { useAuth } from "@/lib/auth/provider";
import { useT } from "@/lib/i18n";
import { toCardPost } from "@/lib/lincin/model";
import { supabase } from "@/lib/supabase/client";

/**
 * Wat er nieuw is in de feed sinds je er de laatste keer keek: nieuwe
 * bijdragen van je lincs en nieuwe reacties onder een bijdrage. Het getal
 * staat bij "Feed" in de navigatie, zoals de ongelezen berichten bij
 * Gesprekken.
 *
 * "De laatste keer" is het moment dat je de feed verliet of opende
 * (`markFeedSeen`), per gebruiker op dit toestel. Wat je zelf deelde of
 * schreef, telt nooit mee. Wie nog nooit keek, begint bij nu: een eerste
 * bezoek is geen berg nieuws.
 */

const KEY = (uid: string) => `lincin.feed-seen.v1.${uid}`;

const seenAt = new Map<string, number>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

async function load(uid: string): Promise<number> {
  const known = seenAt.get(uid);
  if (known !== undefined) return known;
  let ms = 0;
  try {
    ms = Number(await AsyncStorage.getItem(KEY(uid))) || 0;
  } catch {
    // Onleesbare opslag: dan begint de teller gewoon bij nu.
  }
  if (!ms) {
    ms = Date.now();
    AsyncStorage.setItem(KEY(uid), String(ms)).catch(() => {});
  }
  // Intussen al gemarkeerd? Dan wint het latere moment.
  const now = seenAt.get(uid);
  if (now === undefined || ms > now) seenAt.set(uid, ms);
  return seenAt.get(uid)!;
}

/** De feed is gezien: wat tot nu gedeeld of geschreven is, is niet meer nieuw. */
export function markFeedSeen(uid: string) {
  const ms = Date.now();
  seenAt.set(uid, ms);
  AsyncStorage.setItem(KEY(uid), String(ms)).catch(() => {});
  emit();
}

function useFeedSeenAt(uid: string): number | null {
  const [ms, setMs] = useState<number | null>(() => seenAt.get(uid) ?? null);
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    const fn = () => alive && setMs(seenAt.get(uid) ?? null);
    listeners.add(fn);
    load(uid).then(fn);
    return () => {
      alive = false;
      listeners.delete(fn);
    };
  }, [uid]);
  return ms;
}

/** Het aantal nieuwe bijdragen en reacties in de feed; 0 terwijl je erop staat. */
export function useFeedNews(): number {
  const { session } = useAuth();
  const myId = session?.user.id ?? "";
  const t = useT();
  const onFeed = usePathname() === "/feed";
  const since = useFeedSeenAt(myId);

  // Dezelfde sleutel als de feed zelf, dus dit vraagt niets extra zolang die open staat.
  const feed = useQuery({
    queryKey: ["unified-feed", myId],
    queryFn: () => listUnifiedFeed(myId),
    enabled: !!myId,
    staleTime: 60_000,
    refetchInterval: 3 * 60_000,
  });
  const cards = useMemo(
    () => (feed.data ?? []).map((i) => toCardPost(i, t)).filter((c) => !!c),
    [feed.data, t],
  );

  const posts = since === null ? 0 : cards.filter((c) => c.authorId !== myId && new Date(c.createdAt).getTime() > since).length;

  const ids = useMemo(() => cards.map((c) => c.id).sort(), [cards]);
  const comments = useQuery({
    queryKey: ["feed-news-comments", myId, since, ids.join(",")],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("entity_comments")
        .select("id", { count: "exact", head: true })
        .in("entity_id", ids)
        .neq("user_id", myId)
        .gt("created_at", new Date(since!).toISOString());
      if (error) throw error;
      return count ?? 0;
    },
    enabled: !!myId && since !== null && ids.length > 0,
    staleTime: 60_000,
    refetchInterval: 3 * 60_000,
  });

  if (onFeed) return 0;
  return posts + (comments.data ?? 0);
}
