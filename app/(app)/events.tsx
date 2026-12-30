import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";

import { EventsModern, type EventTileData } from "@/components/lincin/modern/EventsModern";
import { EventsMagazine } from "@/components/lincin/magazine/Pages";
import { EventsCatalogus } from "@/components/lincin/catalogus/schermen/Lijsten";
import { lincKleur } from "@/components/lincin/catalogus/stijl";
import { useEventRsvps, type EventRsvp, type RsvpStatus } from "@/lib/api/event-rsvps";
import { listMyEvents, type EventWithMeta } from "@/lib/api/events";
import { getProfiles } from "@/lib/api/profiles";
import { useAuth } from "@/lib/auth/provider";
import { useScheme, useThemeSpec } from "@/lib/design/theme";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { displayName, hhmm } from "@/lib/lincin/model";
import { DesktopEvents } from "@/components/lincin/desktop/DesktopEvents";
import { useIsDesktop } from "@/lib/lincin/desktop";
import { EventsDesktopEcht } from "@/components/lincin/catalogus/desktop/echt";
import { useCatalogusDesktop } from "@/components/lincin/catalogus/desktop/weergave";
import { usePageTitle } from "@/lib/page-title";
import { useToast } from "@/lib/toast";

/**
 * Events (README §06; mobile-app.dc.html, `start: events`).
 *
 * Per event de dag in de kleur van wie uitnodigt, wie en wanneer, de
 * titel, de plek en wie er komt, en "Ik kom" / "Misschien" (0072,
 * `event_rsvps`): een tik zet je antwoord, nog een tik wist het. Wat nu
 * bezig is staat bovenaan; wat voorbij is eronder, zonder antwoordknoppen.
 * Een tik op het event zelf opent het; de host kan van hieruit de code
 * delen.
 */

const LOCALE: Record<Lang, string> = { nl: "nl-BE", en: "en-GB", de: "de-DE" };

export default function EventsScreen() {
  usePageTitle("Events");
  const desktop = useIsDesktop();
  if (desktop) return <DesktopEvents />;
  return <EventsMobile />;
}

function EventsMobile() {
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const router = useRouter();
  const toast = useToast();
  const t = useT();
  const lang = useLang();
  const scheme = useScheme();
  const spec = useThemeSpec();
  const catalogusDesktop = useCatalogusDesktop();

  const events = useQuery({
    queryKey: ["events", myUserId],
    queryFn: () => listMyEvents(myUserId),
    refetchOnWindowFocus: true,
  });
  const data = useMemo(() => events.data ?? [], [events.data]);
  const ids = useMemo(() => data.map((e) => e.id), [data]);
  // Dezelfde haak als DesktopEvents en de eventpagina: optimistisch, met rollback.
  const onRsvpError = useCallback((err: unknown) => toast.error(err instanceof Error ? err.message : t.failed), [toast, t.failed]);
  const rsvp = useEventRsvps(ids, myUserId, onRsvpError);

  // Namen voor "wie nodigt uit" en "wie komt": de hosts en wie antwoordde.
  const peopleIds = useMemo(
    () => Array.from(new Set([...data.map((e) => e.host_user_id), ...rsvp.rsvps.map((r) => r.user_id)])),
    [data, rsvp.rsvps],
  );
  const people = useQuery({ queryKey: ["profiles", peopleIds], queryFn: () => getProfiles(peopleIds), enabled: peopleIds.length > 0, staleTime: 60_000 });
  const nameOf = useMemo(() => {
    const m = new Map((people.data ?? []).map((p) => [p.id, displayName(p)]));
    return (id: string) => (id === myUserId ? t.me.toLowerCase() : m.get(id) ?? "linc");
  }, [people.data, myUserId, t.me]);
  const handleOf = useMemo(() => {
    const m = new Map((people.data ?? []).map((p) => [p.id, p.username]));
    return (id: string) => m.get(id) ?? null;
  }, [people.data]);
  const byEvent = useMemo(() => {
    const m = new Map<string, EventRsvp[]>();
    for (const r of rsvp.rsvps) m.set(r.event_id, [...(m.get(r.event_id) ?? []), r]);
    return m;
  }, [rsvp.rsvps]);

  /**
   * De tegels, gememoiseerd: de lijst is gevirtualiseerd en de tegels zijn
   * `memo`, en dat helpt alleen als een tegel (met zijn `onOpen` en
   * `onAnswer`) hetzelfde object blijft zolang er niets aan veranderde.
   * `dataUpdatedAt` erbij: na een refetch moet "voorbij" opnieuw tellen,
   * ook als React Query dezelfde `data` teruggeeft.
   */
  const { mine: rsvpMine, answer: rsvpAnswer } = rsvp;
  const { active, upcoming, tiles, pastTiles } = useMemo(() => {
    const now = Date.now();
    const active = data.filter((e) => e.is_active);
    const upcoming = data
      .filter((e) => !e.is_active && new Date(e.starts_at).getTime() > now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const past = data
      .filter((e) => !e.is_active && new Date(e.ends_at).getTime() <= now)
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    const tile = (e: EventWithMeta, live: boolean, isPast: boolean) =>
      tileData(e, {
        t,
        lang,
        router,
        live,
        past: isPast,
        host: e.is_host ? t.me : nameOf(e.host_user_id),
        hostUsername: handleOf(e.host_user_id),
        going: (byEvent.get(e.id) ?? []).filter((r) => r.status === "yes").map((r) => nameOf(r.user_id)),
        mine: rsvpMine(e.id),
        onAnswer: (s) => rsvpAnswer(e.id, s),
      });
    return {
      active,
      upcoming,
      tiles: [...active, ...upcoming].map((e) => tile(e, e.is_active, false)),
      pastTiles: past.map((e) => tile(e, false, true)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, t, lang, router, nameOf, handleOf, byEvent, rsvpMine, rsvpAnswer, events.dataUpdatedAt]);
  const planNew = useCallback(() => router.push("/event-create"), [router]);
  const waiting = data.reduce((n, e) => n + (e.is_host ? e.pending_requests_count : 0), 0);
  const state = events.isLoading ? t.loading : events.isError ? t.failed : null;

  if (spec.layout === "catalogus") {
    const dag = (iso: string) => new Date(iso).toLocaleDateString(LOCALE[lang], { weekday: "short" }).replace(".", "");
    const wanneer = (e: EventWithMeta) => {
      const zelfde = new Date(e.starts_at).toDateString() === new Date(e.ends_at).toDateString();
      return zelfde ? `${dag(e.starts_at)} · ${hhmm(e.starts_at)}` : `${dag(e.starts_at)} tot ${dag(e.ends_at)}`;
    };
    const rij = (e: EventWithMeta, voorbij: boolean) => {
      const start = new Date(e.starts_at);
      const ja = (byEvent.get(e.id) ?? []).filter((r) => r.status === "yes").map((r) => r.user_id);
      // Wie komt: eerst de anderen in hun kleur, jij als laatste in het grijs (ontwerp 03).
      const anderen = ja.filter((id) => id !== myUserId);
      const komen = [
        ...anderen.map((id) => ({ kleur: lincKleur(id), initiaal: nameOf(id).slice(0, 1).toUpperCase(), naam: nameOf(id) })),
        ...(ja.includes(myUserId) ? [{ kleur: null, initiaal: t.me.slice(0, 1).toUpperCase(), naam: t.me.toLowerCase() }] : []),
      ];
      return {
        id: e.id,
        dag: String(start.getDate()),
        maand: start.toLocaleDateString(LOCALE[lang], { month: "short" }).replace(".", ""),
        titel: e.name,
        regels: [
          { label: "Wanneer", waarde: wanneer(e) },
          { label: "Waar", waarde: e.place?.trim() || "—" },
          { label: "Van", waarde: e.is_host ? t.me : nameOf(e.host_user_id) },
        ],
        // Het korte kaartje in de lijst (ontwerp "Events, licht"): waar, en je antwoord.
        kort: [
          { label: "Waar", waarde: e.place?.trim() || "—" },
          { label: "Jij", waarde: voorbij ? "voorbij" : rsvpMine(e.id) === "yes" ? "komt" : rsvpMine(e.id) === "maybe" ? "misschien" : "nog niet" },
        ],
        komen,
        jijKomt: rsvpMine(e.id) === "yes",
        voorbij,
        open: () => router.push(`/event/${e.id}` as never),
        kom: () => rsvpAnswer(e.id, "yes"),
        komNiet: () => rsvpAnswer(e.id, null),
      };
    };
    const now = Date.now();
    const verleden = data
      .filter((e) => !e.is_active && new Date(e.ends_at).getTime() <= now)
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    const eerst = upcoming[0] ?? active[0];
    if (catalogusDesktop) {
      // Desktop (events.png): de komende rijen, en de maand met een punt per eventdag.
      const komend = [...active, ...upcoming];
      const jij = komend.filter((e) => rsvpMine(e.id) === "yes").length;
      return (
        <EventsDesktopEcht
          rijen={[...komend.map((e) => rij(e, false)), ...verleden.map((e) => rij(e, true))].map((r) => ({
            ...r,
            komen: r.komen.map((k) => ({ kleur: k.kleur, initiaal: k.initiaal })),
          }))}
          kop={[
            ["Gepland", `${komend.length} ${komend.length === 1 ? "event" : "events"}`],
            ["Eerstvolgende", eerst ? `${dag(eerst.starts_at)} ${new Date(eerst.starts_at).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short" }).replace(".", "")}` : "—"],
            ["Jij komt", `${jij} van ${komend.length}`],
          ]}
          dagen={komend.map((e) => ({ van: e.starts_at, tot: e.ends_at, kleur: lincKleur(e.host_user_id) }))}
          stand={state ?? (data.length === 0 ? "Nog geen events." : null)}
        />
      );
    }
    return (
      <EventsCatalogus
        rijen={[...active.map((e) => rij(e, false)), ...upcoming.map((e) => rij(e, false)), ...verleden.map((e) => rij(e, true))]}
        eerstvolgende={eerst ? new Date(eerst.starts_at).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short" }).replace(".", "") : ""}
        stand={state ?? (data.length === 0 ? "Nog geen events." : null)}
        plan={planNew}
      />
    );
  }

  if (spec.layout === "spread") {
    return (
      <EventsMagazine
        events={tiles}
        past={pastTiles}
        planned={upcoming.length + active.length}
        waiting={waiting}
        scheme={scheme}
        t={t}
        state={state}
        onPlanNew={planNew}
      />
    );
  }

  return (
    <EventsModern
      events={tiles}
      past={pastTiles}
      planned={upcoming.length + active.length}
      liveCount={active.length}
      waiting={waiting}
      scheme={scheme}
      t={t}
      state={state}
      onPlanNew={planNew}
    />
  );
}

/**
 * De afgeleide waarden van één event: de datum uit elkaar, wie hem maakt,
 * wanneer hij loopt, je antwoord en de knoppen. `EventsMagazine` (spread)
 * en `EventsModern` (bento) lezen allebei hieruit, zodat de twee vormen
 * dezelfde gegevens tonen.
 */
function tileData(
  e: EventWithMeta,
  o: {
    t: ReturnType<typeof useT>;
    lang: Lang;
    router: ReturnType<typeof useRouter>;
    live: boolean;
    past: boolean;
    host: string;
    hostUsername: string | null;
    going: string[];
    mine: RsvpStatus | null;
    onAnswer: (s: RsvpStatus | null) => void;
  },
): EventTileData {
  const { t, lang, router, live, past } = o;
  const start = new Date(e.starts_at);
  const end = new Date(e.ends_at);
  const sameDay = start.toDateString() === end.toDateString();
  const day = start.toLocaleDateString(LOCALE[lang], { weekday: "short" }).replace(".", "");
  const when = sameDay
    ? `${day} ${hhmm(e.starts_at)}`
    : `${day} — ${end.toLocaleDateString(LOCALE[lang], { weekday: "short" }).replace(".", "")}`;
  // Zoals het prototype: "Marken · jij, Noor, Sem". Wie "ik kom" zei, en
  // zolang niemand antwoordde het aantal lincs. De plek (0073); voor oudere
  // events de eerste regel van de beschrijving.
  const who = o.going.length ? o.going.join(", ") : `${e.members_count} ${e.members_count === 1 ? "linc" : "lincs"}`;
  const place = e.place?.trim() || (e.description ?? "").split("\n")[0].trim();
  const open = () => router.push(`/event/${e.id}` as never);
  return {
    key: e.id,
    hostId: e.host_user_id,
    day: String(start.getDate()).padStart(2, "0"),
    month: start.toLocaleDateString(LOCALE[lang], { month: "short" }).replace(".", ""),
    by: o.host,
    byUsername: o.hostUsername,
    when,
    title: e.name,
    sub: `${place ? `${place} · ` : ""}${who}${e.contributions_count ? ` · ${e.contributions_count} foto's` : ""}`,
    live,
    waiting: e.is_host ? e.pending_requests_count : 0,
    past,
    onOpen: open,
    mine: o.mine,
    // Op een voorbij event valt niets meer te antwoorden.
    onAnswer: past ? undefined : o.onAnswer,
    // "Deel code" opende `/event-link` — dat is "link toevoegen" aan het
    // event, niet de uitnodiging. De code met QR staat op `/event-qr`.
    actions: e.is_host && !past ? [{ label: t.shareEventCode, onPress: () => router.push(`/event-qr/${e.id}` as never) }] : [],
  };
}
