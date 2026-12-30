import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { View } from "react-native";

import { useUnread } from "@/components/lincin/Chrome";
import { YouModern } from "@/components/lincin/modern/YouModern";
import { YouMagazine } from "@/components/lincin/magazine/Pages";
import { Initial, Mono, Serif } from "@/components/lincin/ui";
import { SafeImage } from "@/components/SafeImage";
import { listMyFriendships } from "@/lib/api/friends";
import { listUserPosts, type PostWithAuthor } from "@/lib/api/posts";
import { getProfile } from "@/lib/api/profiles";
import { useAuth } from "@/lib/auth/provider";
import { color, friendColor, hueFor, useScheme, useThemeSpec } from "@/lib/design/theme";
import { useLang, useT, type Lang } from "@/lib/i18n";
import { displayName, fromPost } from "@/lib/lincin/model";
import { DesktopYou } from "@/components/lincin/desktop/DesktopYou";
import { openPost, useIsDesktop } from "@/lib/lincin/desktop";
import { usePageTitle } from "@/lib/page-title";
import { JijCatalogus } from "@/components/lincin/catalogus/schermen/Lijsten";
import { lincKleur } from "@/components/lincin/catalogus/stijl";
import { JijDesktopEcht } from "@/components/lincin/catalogus/desktop/echt";
import { useCatalogusDesktop } from "@/components/lincin/catalogus/desktop/weergave";

/**
 * Jij (README §07).
 *
 * Je naam in serif op twee regels (de achternaam cursief, gedempt) naast
 * je avatar; drie cijfers in één kader; je laatste bijdragen als smalle
 * posters met een gedraaide titel; en de lijst: Instellingen, Meldingen,
 * Lincs & uitnodigingen, Mijn QR-code.
 */

const LOCALE: Record<Lang, string> = { nl: "nl-BE", en: "en-GB", de: "de-DE" };

export default function YouScreen() {
  usePageTitle("Jij");
  const desktop = useIsDesktop();
  if (desktop) return <DesktopYou />;
  return <YouMobile />;
}

function YouMobile() {
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const scheme = useScheme();
  const spec = useThemeSpec();
  const unread = useUnread();
  const catalogusDesktop = useCatalogusDesktop();

  const profile = useQuery({ queryKey: ["profile", myUserId], queryFn: () => getProfile(myUserId) });
  const posts = useQuery({ queryKey: ["posts-by-user", myUserId], queryFn: () => listUserPosts(myUserId, 60) });
  const friendships = useQuery({ queryKey: ["friendships", myUserId], queryFn: () => listMyFriendships(myUserId) });

  const p = profile.data;
  const name = displayName(p ?? { username: session!.user.email ?? "" });
  const [first, ...rest] = name.split(" ");
  const last = rest.join(" ");
  const fc = friendColor(hueFor(myUserId), scheme);
  const lincs = (friendships.data ?? []).filter((f) => f.status === "accepted").length;
  const pendingIn = (friendships.data ?? []).filter((f) => f.status === "pending" && f.addressee_id === myUserId).length;
  const since = new Date(session!.user.created_at);
  const yy = `'${String(since.getFullYear()).slice(2)}`;
  const mon = since.toLocaleDateString(LOCALE[lang], { month: "short" }).replace(".", "");

  const links = [
    { label: t.settings, right: "→", onPress: () => router.push("/settings" as never) },
    {
      label: t.notifications,
      right: unread.notifications > 0 ? `${unread.notifications} ${t.new} →` : "→",
      red: unread.notifications > 0,
      onPress: () => router.push("/notifications"),
    },
    {
      label: t.lincsInvites,
      right: pendingIn > 0 ? `${pendingIn} ${t.waitsForYou} →` : `${lincs} →`,
      red: pendingIn > 0,
      onPress: () => router.push("/friends"),
    },
    { label: t.myQr, right: "→", onPress: () => router.push("/qr-code") },
  ];

  const latest = (posts.data ?? []).slice(0, 8).map((post) => ({
    key: post.id,
    onPress: () => openPost(post.id),
    children: <MiniBody post={post} fill={fc.fill} ink={fc.ink} />,
  }));

  if (spec.layout === "catalogus" && catalogusDesktop) {
    // Desktop: dezelfde gegevens als hieronder, in de opbouw van Gesprekken en Events.
    const eigen = p?.username ? `/user/${p.username}` : null;
    return (
      <JijDesktopEcht
        naam={name}
        linc={{ beeld: p?.avatar_url, kleur: lincKleur(myUserId), initiaal: name.slice(0, 1).toUpperCase() }}
        regels={[
          ["Naam", name],
          ["Lincs", String(lincs)],
          ["Bijdragen", String(posts.data?.length ?? 0)],
          ["Sinds", String(since.getFullYear())],
        ]}
        ingangen={[
          // Je foto en naam: meteen vanaf Jij, niet pas onderaan Instellingen.
          { label: "Profiel en foto", rechts: "Bewerken →", open: () => router.push("/profile-edit") },
          { label: "Mijn lincs", rechts: pendingIn > 0 ? `${pendingIn} ${t.waitsForYou} →` : `${lincs} →`, nieuw: pendingIn > 0, open: () => router.push("/friends") },
          ...(eigen ? [{ label: "Mijn profiel", rechts: "Zoals lincs je zien →", open: () => router.push(eigen as never) }] : []),
          { label: "Thema en stand", rechts: `Catalogus · ${scheme === "dark" ? "Donker" : "Licht"} →`, open: () => router.push("/settings" as never) },
          { label: "Instellingen", rechts: "Privé, meldingen →", open: () => router.push("/settings" as never) },
          { label: t.myQr, rechts: "→", open: () => router.push("/qr-code") },
        ]}
        kaarten={(posts.data ?? []).map(fromPost)}
        stand={posts.isLoading ? t.loading : posts.isError ? t.failed : null}
      />
    );
  }

  if (spec.layout === "catalogus") {
    const eigen = p?.username ? `/user/${p.username}` : null;
    return (
      <JijCatalogus
        beeld={{ beeld: p?.avatar_url, kleur: lincKleur(myUserId), initiaal: name.slice(0, 1).toUpperCase() }}
        naam={name}
        regels={[
          { label: "Naam", waarde: name },
          { label: "Lincs", waarde: String(lincs) },
          { label: "Sinds", waarde: String(since.getFullYear()) },
        ]}
        onBeeld={() => router.push("/profile-edit")}
        ingangen={[
          // De rijen van het ontwerp; de waarde zonder pijl, de rij tekent zelf een ›.
          ...(eigen ? [{ label: "Mijn bijdragen", rechts: String(posts.data?.length ?? 0), open: () => router.push(eigen as never) }] : []),
          { label: "Mijn lincs", rechts: pendingIn > 0 ? `${pendingIn} ${t.waitsForYou}` : String(lincs), open: () => router.push("/friends") },
          { label: "Thema en stand", rechts: `Catalogus · ${scheme === "dark" ? "donker" : "licht"}`, open: () => router.push("/settings" as never) },
          { label: "Instellingen", rechts: "", open: () => router.push("/settings" as never) },
          // Niet in het ontwerp, wel in de app: je foto en naam meteen vanaf Jij, en je QR-code.
          { label: "Profiel en foto", rechts: "Bewerken", open: () => router.push("/profile-edit") },
          { label: t.myQr, rechts: "", open: () => router.push("/qr-code") },
        ]}
      />
    );
  }

  if (spec.layout === "spread") {
    return (
      <YouMagazine
        first={first}
        last={last}
        sub={`${posts.data?.length ?? 0} ${t.posts} · ${lincs} lincs · ${t.sinceMar} ${mon} ${yy}`}
        hue={hueFor(myUserId)}
        latest={latest}
        links={links}
        scheme={scheme}
        t={t}
      />
    );
  }

  return (
    <YouModern
      first={first}
      last={last}
      t={t}
      avatar={
        p?.avatar_url ? (
          <View style={{ width: 64, height: 64, borderRadius: 32, overflow: "hidden" }}>
            <SafeImage uri={p.avatar_url} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          </View>
        ) : (
          <Initial letter={name.slice(0, 1).toUpperCase()} size={64} bg={fc.fill} fg={fc.ink} fontSize={26} round />
        )
      }
      stats={[
        { n: String(posts.data?.length ?? 0), label: t.posts },
        { n: String(lincs), label: "lincs" },
        { n: yy, label: `${t.sinceMar} ${mon}` },
      ]}
      latest={latest}
      links={links}
    />
  );
}

/**
 * De inhoud van zo'n minikaartje, zonder kader en zonder kleurrug: de foto,
 * of de tekst, of de plaat. Modern zet hem in een tegel van 128 × 160 met
 * een ronding van 14; magazine tekent hem in `YouMagazine`.
 */
function MiniBody({ post, fill, ink }: { post: PostWithAuthor; fill: string; ink: string }) {
  const card = fromPost(post);
  return (
      <View style={{ flex: 1, backgroundColor: color("paper2") }}>
        {post.image_url ? (
          <SafeImage uri={post.image_url} cacheKey={post.image_cache_key} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        ) : card.media.kind === "tekst" && card.media.text ? (
          // Een tekstbijdrage toont de tekst zelf, niet het woord "tekst".
          <View style={{ flex: 1, padding: 10, justifyContent: "center" }}>
            <Serif variant="caption" numberOfLines={7} style={{ fontSize: 14, lineHeight: 17 }}>
              {card.media.text}
            </Serif>
          </View>
        ) : card.media.kind === "muziek" || card.media.kind === "link" ? (
          <View style={{ flex: 1, padding: 10, justifyContent: "flex-end", gap: 4 }}>
            <Serif variant="caption" numberOfLines={3} style={{ fontSize: 14, lineHeight: 17 }}>
              {card.media.kind === "muziek" ? card.media.track : card.media.title}
            </Serif>
            <Mono variant="tiny" tone="dim">
              {card.media.kind === "muziek" ? card.media.artist : card.media.site}
            </Mono>
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 8 }}>
            <Mono variant="tiny" tone="dim">
              {card.kind}
            </Mono>
          </View>
        )}
      </View>
  );
}
