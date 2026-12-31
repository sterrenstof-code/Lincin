import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { PrivateSheet } from "@/components/lincin/PrivateSheet";
import { useFeed } from "@/components/lincin/feed/useFeed";
import { listMyEvents } from "@/lib/api/events";
import { getProfiles } from "@/lib/api/profiles";
import { getLang } from "@/lib/i18n";
import { LIKE } from "@/lib/lincin/likes";
import { displayName, relTime, shortDate, type CardPost } from "@/lib/lincin/model";
import { openProfile } from "@/lib/lincin/desktop";
import { useIsOnline } from "@/lib/online";

import { CardVoorwerp, datumVan, titelVan } from "../kaart";
import { useCatNav } from "../nav";
import { lincKleur, useSchermBreedte } from "../stijl";
import { FeedLijst, type FeedRij } from "./FeedLijst";
import { ReactiesBlad } from "./ReactiesBlad";

const LOCALE = { nl: "nl-NL", en: "en-GB", de: "de-DE" } as const;

/** "ma 9 nov 2026" */
export function vandaag(): string {
  const d = new Date();
  const loc = LOCALE[getLang() as keyof typeof LOCALE] ?? "nl-NL";
  const dag = d.toLocaleDateString(loc, { weekday: "short" }).replace(".", "");
  const rest = d.toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" }).replace(".", "");
  return `${dag} ${rest}`;
}

/**
 * De feed van catalogus op echte gegevens (`useFeed`): één kolom, nieuwste
 * eerst (`FeedLijst`). De kop zegt wat er nieuw is, van wie het laatste
 * kwam en wat er straks is; de reacties openen als blad over de feed.
 */
export function FeedCatalogus() {
  const f = useFeed();
  const nav = useCatNav();
  const breedte = useSchermBreedte();
  const [reactiesVan, setReactiesVan] = useState<string | null>(null);
  // Geen verbinding, of de feed laadde niet: de balk boven de tabbalk, met "Opnieuw".
  const online = useIsOnline();
  const zonder = !online || f.feed.isError;

  const perId = useMemo(() => new Map(f.byTime.map((c) => [c.id, c])), [f.byTime]);
  const hart = (c: CardPost) => f.reactions.grouped(c.id).find((g) => g.emoji === LIKE);

  // Wie het leuk vond: jij eerst, anders de eerste. Eén vraag voor de namen van de hele feed.
  const eersten = useMemo(() => {
    const ids = new Set<string>();
    for (const c of f.byTime) {
      const h = hart(c);
      if (h && !h.mine && h.userIds[0]) ids.add(h.userIds[0]);
    }
    return [...ids].sort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.byTime, f.reactions]);
  const namen = useQuery({
    queryKey: ["profiles", "likers", eersten.join(",")],
    queryFn: () => getProfiles(eersten),
    enabled: eersten.length > 0,
    staleTime: 60_000,
  });
  const naamVan = useMemo(() => new Map((namen.data ?? []).map((p) => [p.id, displayName(p)])), [namen.data]);

  // Straks: het eerstvolgende event waar je bij hoort (dezelfde vraag als Events).
  const events = useQuery({ queryKey: ["events", f.myUserId], queryFn: () => listMyEvents(f.myUserId), enabled: !!f.myUserId });
  const straks = useMemo(() => {
    const nu = Date.now();
    return (events.data ?? []).filter((e) => new Date(e.starts_at).getTime() > nu).sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1))[0] ?? null;
  }, [events.data]);

  const fotoB = breedte - 60;
  const rijen: FeedRij[] = f.byTime.map((c) => {
    const h = hart(c);
    const anderen = h ? h.count - 1 : 0;
    const eerste = h ? (h.mine ? "jou" : naamVan.get(h.userIds[0]) ?? null) : null;
    return {
      id: c.id,
      voorwerp: <CardVoorwerp card={c} plek="uitgelicht" fotoMaat={{ b: fotoB, h: Math.round(fotoB * 1.2) }} />,
      foto: c.media.kind === "foto",
      linc: { beeld: c.avatarUrl, kleur: lincKleur(c.authorId), initiaal: c.initial },
      regels: [
        { label: "Wie", waarde: c.authorName, profiel: c.authorUsername },
        { label: "Soort", waarde: c.kind },
        { label: "Datum", waarde: datumVan(c) },
      ],
      label: `${titelVan(c)}, ${c.authorName}`,
      vindIkLeuk: !!h?.mine,
      leukbaar: c.reactable,
      reacties: c.commentCount,
      gelikedDoor: h && h.count > 0 && eerste ? { naam: eerste, rest: anderen } : h && h.count > 0 ? { naam: `${h.count} ${h.count === 1 ? "persoon" : "mensen"}`, rest: 0 } : null,
      wie: c.authorName,
      gebruiker: c.authorUsername,
      bijschrift: c.untitled ? "" : c.caption || (c.title !== c.kind ? c.title : ""),
      eigen: f.isMine(c.authorId),
    };
  });

  const met = (id: string, fn: (c: CardPost) => void) => {
    const c = perId.get(id);
    if (c) fn(c);
  };
  const leuk = (c: CardPost) => {
    if (c.reactable) f.reactions.toggle(c.id, LIKE);
  };

  const laatste = f.byTime[0];
  const lang = getLang();

  return (
    <>
      <FeedLijst
        regels={[
          { label: "Nieuw", waarde: f.fresh ? `${f.fresh} ${f.fresh === 1 ? "bijdrage" : "bijdragen"}` : "niets nieuws" },
          { label: "Laatst", waarde: laatste ? `${laatste.authorName} · ${relTime(laatste.createdAt, f.t, f.lang)}` : "—" },
          { label: "Straks", waarde: straks ? `${straks.name} · ${shortDate(straks.starts_at, lang)}` : "geen events" },
        ]}
        rijen={rijen}
        nieuweMeldingen={nav.nieuweMeldingen}
        ongelezen={nav.ongelezen}
        berichten={nav.berichten}
        laden={f.feed.isLoading}
        fout={zonder && !f.cards.length ? { tekst: "De bijdragen laadden niet.", opnieuw: () => f.refresh() } : undefined}
        verbinding={zonder ? { tekst: online ? "De feed laadde niet" : "Geen verbinding", opnieuw: () => void f.refresh(), bezig: f.feed.isFetching } : null}
        laag={reactiesVan ? <ReactiesBlad id={reactiesVan} onSluit={() => setReactiesVan(null)} /> : null}
        doe={{
          open: (id) => met(id, (c) => f.openPost(c)),
          leuk: (id) => met(id, leuk),
          dubbel: (id) =>
            met(id, (c) => {
              if (!hart(c)?.mine) leuk(c);
            }),
          // Een poll heeft geen reacties maar stemmen: die opent zijn eigen bladzijde.
          reacties: (id) => met(id, (c) => (c.kind === "poll" ? f.openPost(c) : setReactiesVan(c.id))),
          doorsturen: (id) => met(id, (c) => f.privateAbout({ authorId: c.authorId, name: c.authorName }, c)),
          meer: (id) => met(id, (c) => f.openPost(c)),
          profiel: (g) => openProfile(g),
          meldingen: nav.meldingen,
          nieuw: f.compose,
          tab: nav.tab,
        }}
      />
      <PrivateSheet target={f.sheet} onClose={() => f.setSheet(null)} />
    </>
  );
}
