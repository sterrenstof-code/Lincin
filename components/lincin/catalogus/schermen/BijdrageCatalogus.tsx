import { useLocalSearchParams, useRouter } from "expo-router";
import { KeyboardAvoidingView, Platform } from "react-native";

import { EditPost } from "@/components/lincin/EditPost";
import { PrivateSheet } from "@/components/lincin/PrivateSheet";
import { LIKE } from "@/lib/lincin/likes";
import { displayName } from "@/lib/lincin/model";
import { safeBack } from "@/lib/nav";
import { usePageTitle } from "@/lib/page-title";

import { CardVoorwerp, datumVan, titelVan } from "../kaart";
import { lincKleur, useSchermBreedte } from "../stijl";
import { ExtraRegel, Stand } from "./Lijsten";
import { BijdrageView } from "./BijdrageView";
import type { FeedRij } from "./FeedLijst";
import { useBijdrage } from "./useBijdrage";

/**
 * De bijdrage in catalogus op echte gegevens (`useBijdrage`: dezelfde haken
 * als app/post/[id].tsx), in de vorm van ontwerp "Bijdrage, licht": de
 * bijdrage zoals in de feed, met de reacties eronder.
 */
export function BijdrageCatalogus({ id }: { id: string }) {
  const { reageer } = useLocalSearchParams<{ reageer?: string }>();
  const router = useRouter();
  const breedte = useSchermBreedte();
  const b = useBijdrage(id);
  const { t, p, card } = b;
  usePageTitle(card?.title ?? null);

  const terug = () => safeBack(router, "/feed");
  // `?reageer=1`: het invoerveld meteen in focus.
  const focus = b.focus + (reageer ? 1 : 0);

  // Wie het leuk vond: jij eerst, anders de eerste, en hoeveel anderen (zoals in de feed).
  const fans = b.likes.reactors.filter((r) => r.emojis.includes(LIKE));
  const eerste = fans.find((r) => r.me) ?? fans[0];

  const fotoB = breedte - 60;
  const rij: FeedRij | null =
    p && card
      ? {
          id: card.id,
          voorwerp: <CardVoorwerp card={card} plek="uitgelicht" fotoMaat={{ b: fotoB, h: Math.round(fotoB * 1.2) }} />,
          foto: card.media.kind === "foto",
          linc: { beeld: card.avatarUrl, kleur: lincKleur(card.authorId), initiaal: card.initial },
          regels: [
            { label: "Wie", waarde: b.naam, profiel: p.author?.username },
            { label: "Soort", waarde: card.kind },
            { label: "Datum", waarde: datumVan(card) },
          ],
          label: `${titelVan(card)}, ${b.naam}`,
          vindIkLeuk: b.likes.liked,
          leukbaar: card.reactable,
          reacties: b.comments.total,
          gelikedDoor: eerste ? { naam: eerste.me ? "jou" : displayName(eerste.profile), rest: fans.length - 1 } : null,
          wie: b.naam,
          gebruiker: p.author?.username ?? null,
          // Het bijschrift en de tekst van de bijdrage; zonder bijschrift de titel, zoals in de feed.
          bijschrift: b.onder || (card.untitled || card.title === card.kind ? "" : card.title),
          eigen: b.own,
        }
      : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <BijdrageView
        kop={[
          { label: "Feed", waarde: "Bijdrage" },
          ...(p && card
            ? [
                { label: "Wie", waarde: b.naam, profiel: p.author?.username },
                { label: "Datum", waarde: datumVan(card) },
              ]
            : []),
        ]}
        rij={rij}
        totaal={b.comments.total}
        reacties={b.reacties(true)}
        antwoordAan={b.antwoordNaam}
        invoer={b.draft}
        focus={focus}
        boven={
          !p || !card ? (
            <Stand tekst={b.post.isError ? t.failed : t.loading} />
          ) : b.bewerk ? (
            <EditPost post={p} onDone={() => b.setBewerk(false)} />
          ) : null
        }
        meer={b.comments.hasMore ? <ExtraRegel label="Meer reacties" rechts={`${b.comments.moreCount} →`} onPress={b.comments.loadMore} /> : null}
        menu={b.menu && card ? { kop: `${datumVan(card)} · ${b.naam}`, regels: b.menuRegels } : null}
        doe={{
          terug,
          meer: () => b.setMenu(true),
          sluitMenu: () => b.setMenu(false),
          leuk: () => card?.reactable && b.likes.toggle(LIKE),
          dubbel: () => card?.reactable && !b.likes.liked && b.likes.toggle(LIKE),
          reacties: () => b.setFocus((n) => n + 1),
          bericht: () => b.praatOver(),
          leukReactie: (cid) => b.comments.toggleLike(cid),
          kies: (cid, e) => void b.comments.pickReaction(cid, e),
          antwoord: b.antwoord,
          stopAntwoord: b.stopAntwoord,
          profiel: (gebruiker) => router.push(`/user/${gebruiker}` as never),
          tekst: b.setDraft,
          stuur: b.stuur,
        }}
      />
      <PrivateSheet target={b.sheet} onClose={() => b.setSheet(null)} />
    </KeyboardAvoidingView>
  );
}
