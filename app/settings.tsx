import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";

import { LincinScreen, vfade } from "@/components/lincin/Chrome";
import { SettingsModern, type SettingsGroupData } from "@/components/lincin/modern/SettingsModern";
import { Label as OLabel } from "@/components/lincin/magazine/Omslag";
import { MagazineHead } from "@/components/lincin/magazine/Spread";
import { useLincinTheme } from "@/components/lincin/ThemeProvider";
import { BORDER, Body, GUTTER, Mono, Segment, line } from "@/components/lincin/ui";
import { listMyFriendships } from "@/lib/api/friends";
import { useAuth } from "@/lib/auth/provider";
import { confirm } from "@/lib/confirm";
import { OMSLAG, THEMES, color, setPreference, themeSpec, usePreference, type LincinTheme, type ThemePreference } from "@/lib/design/theme";
import { setLang, useLang, useT, type Lang } from "@/lib/i18n";
import { setAppLock, useAppLock } from "@/lib/app-lock";
import { tick } from "@/lib/haptics";
import { pushOn, setPref, setPushPref, usePrefs, type PushKind, type TogglePref } from "@/lib/lincin/prefs";
import { ensurePushPermission } from "@/lib/push";
import { useIsDesktop } from "@/lib/lincin/desktop";
import { DesktopSettings } from "@/components/lincin/desktop/DesktopSettings";
import { usePageTitle } from "@/lib/page-title";
import { listMySharedLists } from "@/lib/api/shared-lists";
import Constants from "expo-constants";
import { InstellingenView, type Instelling } from "@/components/lincin/catalogus/schermen/OverigeViews";
import { UitlogBlad } from "@/components/lincin/catalogus/schermen/JijViews";
import { InstellingenDesktopEcht } from "@/components/lincin/catalogus/desktop/echt";
import { useCatalogusDesktop } from "@/components/lincin/catalogus/desktop/weergave";
import { safeBack } from "@/lib/nav";

/**
 * Instellingen (README §08).
 *
 * Drie groepen, elk een mono-etiket en een kader met rijen: hoe het
 * eruitziet (thema, taal, licht of donker, blad kleurt mee), meldingen,
 * en wie wat ziet. Onderaan uitloggen en "Lincin 2.0 · versleuteld op je
 * toestel". Het thema (HANDOFF §Themes) staat op het profiel en wisselt
 * zonder herlaad. Licht of donker gaat via `setPreference()`;
 * `lib/lincin/prefs.ts` luistert mee en bewaart hem als `scheme` per
 * gebruiker, zodat een tweede toestel dezelfde stand krijgt.
 *
 * "Lincs zien mijn bijdragen" (`visible`) staat er niet meer: geen RLS-regel
 * of query leest die voorkeur, dus de schakelaar beloofde iets wat de app
 * niet deed. De sleutel blijft in `prefs.ts` zodat bewaarde rijen geldig
 * blijven.
 */

const THEME_NEXT: Record<ThemePreference, ThemePreference> = { system: "light", light: "dark", dark: "system" };

export default function SettingsScreen() {
  usePageTitle("Instellingen");
  const desktop = useIsDesktop();
  if (desktop) return <DesktopSettings />;
  return <SettingsMobile />;
}

function SettingsMobile() {
  const { session, signOut } = useAuth();
  const catalogusDesktop = useCatalogusDesktop();
  const myUserId = session?.user.id ?? "anon";
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const theme = usePreference();
  const prefs = usePrefs(myUserId);
  const lincin = useLincinTheme();
  const spec = lincin.spec;

  const friendships = useQuery({
    queryKey: ["friendships", myUserId],
    queryFn: () => listMyFriendships(myUserId),
    enabled: !!session,
  });
  const lincs = (friendships.data ?? []).filter((f) => f.status === "accepted").length;
  // Wie op jou wacht, net als op het brede scherm (DesktopYou). Zonder dit
  // is een inkomend verzoek op de telefoon nergens te zien.
  const pendingIn = (friendships.data ?? []).filter(
    (f) => f.status === "pending" && f.addressee_id === myUserId
  ).length;
  // Face ID / vingerafdruk: alleen als dit toestel het heeft en er iets
  // ingesteld is (lib/app-lock.ts; op web nooit).
  const lock = useAppLock();
  const lockLabel = lock.biometry ? `${t.lockWith} ${lock.biometry.label}` : "";
  // Catalogus op de telefoon: Uitloggen? als blad van glas in plaats van een vraagvenster.
  const [uitlog, setUitlog] = useState(false);
  const flipLock = () => void setAppLock(!lock.enabled).then((ok) => ok && tick());
  const lincsSub = `${lincs} ${t.friends}${pendingIn ? ` · ${pendingIn} ${t.waitsForYou}` : ""}`;
  const lists = useQuery({
    queryKey: ["shared-lists", myUserId],
    queryFn: () => listMySharedLists(myUserId),
    enabled: !!myUserId,
  });
  const listCount = (lists.data ?? []).length;
  const listsSub = listCount === 0 ? t.noListsYet : `${listCount} ${listCount === 1 ? t.list : t.lists}`;

  const themeLabel = theme === "system" ? t.followsDevice : theme === "light" ? t.light : t.dark;

  async function logout() {
    const ok = await confirm("Uitloggen?", "Je berichten blijven versleuteld op dit toestel staan tot je weer inlogt.", {
      affirmativeLabel: "Uitloggen",
      destructive: true,
    });
    if (ok) signOut();
  }

  // Een schakelaar springt meteen om en wordt op de achtergrond bewaard;
  // de tik zegt dat hij het hoorde, een melding erbij zou te veel zijn.
  const toggle = (name: TogglePref) => () => {
    tick();
    setPref(myUserId, name, !prefs[name]);
    if (name === "pushNew" && !prefs[name]) void ensurePushPermission(myUserId).catch(() => {});
  };
  const flipPush = (kind: PushKind) => () => {
    const on = !pushOn(prefs, kind);
    tick();
    setPushPref(myUserId, kind, on);
    if (on) void ensurePushPermission(myUserId).catch(() => {});
  };
  const pushRows: { kind: PushKind; label: string; sub: string }[] = [
    { kind: "messages", label: t.pushMessages, sub: t.pushMessagesSub },
    { kind: "comments", label: t.pushComments, sub: t.pushCommentsSub },
    { kind: "mentions", label: t.pushMentions, sub: t.pushMentionsSub },
    { kind: "likes", label: t.pushLikes, sub: t.pushLikesSub },
  ];

  /**
   * De vier groepen als gegevens. Magazine zet ze in kaders,
   * modern in tegels met gestippelde scheidingen (2.2 §1). Dezelfde rijen,
   * dezelfde schakelaars, dezelfde handelingen.
   */
  const arrow = (red = false) => (
    <Mono variant="meta" tone={red ? "red" : "ink"} style={{ textTransform: "none" }}>
      →
    </Mono>
  );
  const groups: SettingsGroupData[] = [
    {
      title: t.lookTitle,
      rows: [
        {
          key: "theme",
          label: t.theme,
          sub: `${t.themeSub} · Catalogus`,
          right: (
            <Segment<LincinTheme>
              options={[
                { value: "magazine", label: t.themeMagazine },
                { value: "modern", label: t.themeModern },
                { value: "catalogus", label: "Catalogus" },
              ]}
              value={lincin.theme}
              onChange={lincin.choose}
            />
          ),
        },
        {
          key: "lang",
          label: t.language,
          sub: t.languageSub,
          right: (
            <Segment<Lang>
              options={[
                { value: "nl", label: "NL" },
                { value: "en", label: "EN" },
                { value: "de", label: "DE" },
              ]}
              value={lang}
              onChange={setLang}
            />
          ),
        },
        {
          key: "stand",
          label: t.lightDark,
          sub: t.followsDevice,
          onPress: () => setPreference(THEME_NEXT[theme]),
          right: (
            <Mono variant="meta" style={{ textTransform: "none" }}>
              {themeLabel} →
            </Mono>
          ),
        },
        { key: "openDefault", label: t.openDef, sub: t.openDefSub, onPress: toggle("openDefault"), right: <Toggle on={prefs.openDefault} /> },
      ],
    },
    {
      title: t.notifTitle,
      rows: [
        ...pushRows.map((r) => ({ key: `push-${r.kind}`, label: r.label, sub: r.sub, onPress: flipPush(r.kind), right: <Toggle on={pushOn(prefs, r.kind)} /> })),
        { key: "pushNew", label: t.newPosts, sub: t.newPostsSub, onPress: toggle("pushNew"), right: <Toggle on={prefs.pushNew} /> },
        { key: "quiet", label: t.quiet, sub: t.quietSub, onPress: toggle("quiet"), right: <Toggle on={prefs.quiet} /> },
      ],
    },
    {
      title: t.whoTitle,
      rows: [
        {
          key: "lincs",
          label: t.myLincs,
          sub: lincsSub,
          onPress: () => router.push("/friends"),
          right: (
            <Mono variant="meta" style={{ textTransform: "none" }}>
              {lincs} →
            </Mono>
          ),
        },
        {
          key: "lists",
          label: t.myLists,
          sub: listsSub,
          onPress: () => router.push("/lists"),
          right: (
            <Mono variant="meta" style={{ textTransform: "none" }}>
              {listCount} →
            </Mono>
          ),
        },
      ],
    },
    {
      title: "Account",
      rows: [
        { key: "edit", label: "Profiel bewerken", sub: session?.user.email ?? "", onPress: () => router.push("/profile-edit"), right: arrow() },
        ...(lock.biometry?.available
          ? [{ key: "lock", label: lockLabel, sub: t.lockSub, onPress: flipLock, right: <Toggle on={!!lock.enabled} /> }]
          : []),
        { key: "device", label: "Toestel koppelen", sub: "Je sleutels naar een tweede toestel", onPress: () => router.push("/device-link"), right: arrow() },
        { key: "recovery", label: "Herstelcode", sub: "Een nieuwe code maken", onPress: () => router.push("/recovery-code"), right: arrow() },
        ...(Platform.OS === "web"
          ? [{ key: "passkey", label: "Passkey", sub: "Je sleutel terug met je vingerafdruk", onPress: () => router.push("/passkey"), right: arrow() }]
          : []),
        { key: "logout", label: "Uitloggen", sub: "Op dit toestel", onPress: logout, right: arrow(true) },
      ],
    },
  ];

  if (spec.layout === "catalogus") {
    const TALEN: Lang[] = ["nl", "en", "de"];
    const THEMA: Record<LincinTheme, string> = { magazine: t.themeMagazine, modern: t.themeModern, catalogus: "Catalogus" };
    // Thema, stand en taal tonen elk al hun opties naast elkaar, zodat je ziet waaruit je kiest.
    const regels: Instelling[] = [
      { soort: "groep", titel: t.lookTitle },
      { soort: "keuze", label: t.theme, opties: THEMES.map((th) => ({ label: THEMA[th], aan: lincin.theme === th, kies: () => lincin.choose(th) })) },
      {
        soort: "keuze",
        label: "Stand",
        opties: [
          { label: t.light, aan: theme === "light", kies: () => setPreference("light") },
          { label: t.dark, aan: theme === "dark", kies: () => setPreference("dark") },
          { label: "Toestel", aan: theme === "system", kies: () => setPreference("system") },
        ],
      },
      { soort: "keuze", label: t.language, opties: TALEN.map((l) => ({ label: l.toUpperCase(), aan: lang === l, kies: () => setLang(l) })) },
      { soort: "schakelaar", label: t.openDef, waarde: t.openDefSub, aan: prefs.openDefault, zet: toggle("openDefault") },
      { soort: "groep", titel: t.notifTitle },
      { soort: "schakelaar", label: t.newPosts, waarde: t.newPostsSub, aan: prefs.pushNew, zet: toggle("pushNew") },
      ...pushRows.map((r) => ({ soort: "schakelaar" as const, label: r.label, waarde: r.sub, aan: pushOn(prefs, r.kind), zet: flipPush(r.kind) })),
      { soort: "schakelaar", label: t.quiet, waarde: t.quietSub, aan: prefs.quiet, zet: toggle("quiet") },
      { soort: "groep", titel: "Privé" },
      { soort: "regel", label: "Versleuteling", waarde: "Alleen jij en je lincs", pijl: false },
      { soort: "regel", label: "Sleutel", waarde: "Herstelcode maken", open: () => router.push("/recovery-code") },
      { soort: "regel", label: "Toestel", waarde: "Toestel koppelen", open: () => router.push("/device-link") },
      ...(lock.biometry?.available ? [{ soort: "schakelaar" as const, label: "Slot", waarde: lockLabel, aan: !!lock.enabled, zet: flipLock }] : []),
      { soort: "groep", titel: t.whoTitle },
      { soort: "regel", label: t.myLincs, waarde: lincsSub, open: () => router.push("/friends") },
      { soort: "regel", label: t.myLists, waarde: listsSub, open: () => router.push("/lists") },
      { soort: "groep", titel: "Account" },
      { soort: "regel", label: "Profiel", waarde: "Profiel bewerken", open: () => router.push("/profile-edit") },
      { soort: "regel", label: "Uitloggen", waarde: "", open: logout },
    ];
    if (catalogusDesktop) {
      return (
        <InstellingenDesktopEcht
          kop={[
            ["Versie", Constants.expoConfig?.version ?? "—"],
            ["Account", session?.user.email ?? "—"],
          ]}
          regels={regels}
        />
      );
    }
    // De telefoon (ontwerp "Instellingen, licht"): de rijen en groepen van het ontwerp, met wat de app
    // nog meer kan (meldingen, slot, lijsten) in dezelfde vorm ertussen. Uitloggen opent een blad.
    const mobiel: Instelling[] = [
      { soort: "groep", titel: "Weergave" },
      { soort: "keuze", label: "Thema", opties: THEMES.map((th) => ({ label: THEMA[th], aan: lincin.theme === th, kies: () => lincin.choose(th) })) },
      {
        soort: "keuze",
        label: "Stand",
        opties: [
          { label: t.light, aan: theme === "light", kies: () => setPreference("light") },
          { label: t.dark, aan: theme === "dark", kies: () => setPreference("dark") },
          { label: "Toestel", aan: theme === "system", kies: () => setPreference("system") },
        ],
      },
      { soort: "keuze", label: "Taal", opties: TALEN.map((l) => ({ label: l.toUpperCase(), aan: lang === l, kies: () => setLang(l) })) },
      { soort: "schakelaar", label: t.openDef, waarde: t.openDefSub, aan: prefs.openDefault, zet: toggle("openDefault") },
      { soort: "groep", titel: t.notifTitle },
      { soort: "schakelaar", label: t.newPosts, waarde: t.newPostsSub, aan: prefs.pushNew, zet: toggle("pushNew") },
      ...pushRows.map((r) => ({ soort: "schakelaar" as const, label: r.label, waarde: r.sub, aan: pushOn(prefs, r.kind), zet: flipPush(r.kind) })),
      { soort: "schakelaar", label: t.quiet, waarde: t.quietSub, aan: prefs.quiet, zet: toggle("quiet") },
      { soort: "groep", titel: "Privé" },
      { soort: "regel", label: "Versleuteling", waarde: "Alleen jij en je lincs", pijl: false },
      { soort: "regel", label: "Herstelcode", waarde: "", open: () => router.push("/recovery-code") },
      { soort: "regel", label: "Toestel koppelen", waarde: "", open: () => router.push("/device-link") },
      ...(Platform.OS === "web" ? [{ soort: "regel" as const, label: "Passkey", waarde: "", open: () => router.push("/passkey") }] : []),
      ...(lock.biometry?.available ? [{ soort: "schakelaar" as const, label: lockLabel, waarde: t.lockSub, aan: !!lock.enabled, zet: flipLock }] : []),
      { soort: "groep", titel: t.whoTitle },
      { soort: "regel", label: t.myLincs, waarde: lincsSub, open: () => router.push("/friends") },
      { soort: "regel", label: t.myLists, waarde: listsSub, open: () => router.push("/lists") },
      { soort: "groep", titel: "Account" },
      { soort: "regel", label: "Profiel bewerken", waarde: "", open: () => router.push("/profile-edit") },
      { soort: "regel", label: "Uitloggen", waarde: "", open: () => setUitlog(true), gevaar: true },
    ];
    return (
      <InstellingenView
        kop={[
          { label: "Jij", waarde: t.settings },
          { label: "Versie", waarde: Constants.expoConfig?.version ?? "—" },
        ]}
        terug={() => safeBack(router, "/profile")}
        regels={mobiel}
        laag={
          <UitlogBlad
            open={uitlog}
            sluit={() => setUitlog(false)}
            uitloggen={() => {
              setUitlog(false);
              void signOut();
            }}
          />
        }
      />
    );
  }

  if (spec.layout === "bento") {
    return <SettingsModern groups={groups} footer={t.footerNote} t={t} />;
  }
  return (
    <LincinScreen
      tab="you"
      counter={t.settings}
      back="/profile"
      header={
        // De omslag: de paginatitel rood in Archivo 900, zoals Gesprekken en Events.
        <MagazineHead kicker={`${t.edition} · ${t.settings}`} title={t.settings} sub={t.remembered} />
      }
    >
      <ScrollView style={[{ flex: 1 }, vfade()]} contentContainerStyle={{ padding: GUTTER, paddingTop: 16, paddingBottom: 20, gap: 16 }}>
        <Group title={t.lookTitle}>
          <Row label={t.theme} sub={`${t.themeSub} · Catalogus`}>
            <Segment<LincinTheme>
              options={[
                { value: "magazine", label: t.themeMagazine },
                { value: "modern", label: t.themeModern },
                { value: "catalogus", label: "Catalogus" },
              ]}
              value={lincin.theme}
              onChange={lincin.choose}
            />
          </Row>
          <Row label={t.language} sub={t.languageSub}>
            <Segment<Lang>
              options={[
                { value: "nl", label: "NL" },
                { value: "en", label: "EN" },
                { value: "de", label: "DE" },
              ]}
              value={lang}
              onChange={setLang}
            />
          </Row>
          <Row label={t.lightDark} sub={t.followsDevice} onPress={() => setPreference(THEME_NEXT[theme])}>
            <Val>
              {themeLabel} →
            </Val>
          </Row>
          <Row label={t.openDef} sub={t.openDefSub} onPress={toggle("openDefault")} last>
            <Toggle on={prefs.openDefault} />
          </Row>
        </Group>

        <Group title={t.notifTitle}>
          {pushRows.map((r) => (
            <Row key={r.kind} label={r.label} sub={r.sub} onPress={flipPush(r.kind)}>
              <Toggle on={pushOn(prefs, r.kind)} />
            </Row>
          ))}
          <Row label={t.newPosts} sub={t.newPostsSub} onPress={toggle("pushNew")}>
            <Toggle on={prefs.pushNew} />
          </Row>
          <Row label={t.quiet} sub={t.quietSub} onPress={toggle("quiet")} last>
            <Toggle on={prefs.quiet} />
          </Row>
        </Group>

        <Group title={t.whoTitle}>
          <Row label={t.myLincs} sub={lincsSub} onPress={() => router.push("/friends")}>
            <Val>
              {lincs} →
            </Val>
          </Row>
          {/* Dezelfde rij als in modern: anders is Lijsten in magazine op de telefoon onvindbaar. */}
          <Row label={t.myLists} sub={listsSub} onPress={() => router.push("/lists")} last>
            <Val>
              {listCount} →
            </Val>
          </Row>
        </Group>

        <Group title="Account">
          <Row label="Profiel bewerken" sub={session?.user.email ?? ""} onPress={() => router.push("/profile-edit")}>
            <Val>
              →
            </Val>
          </Row>
          {lock.biometry?.available ? (
            <Row label={lockLabel} sub={t.lockSub} onPress={flipLock}>
              <Toggle on={!!lock.enabled} />
            </Row>
          ) : null}
          <Row label="Toestel koppelen" sub="Je sleutels naar een tweede toestel" onPress={() => router.push("/device-link")}>
            <Val>
              →
            </Val>
          </Row>
          <Row label="Herstelcode" sub="Een nieuwe code maken" onPress={() => router.push("/recovery-code")}>
            <Val>
              →
            </Val>
          </Row>
          {Platform.OS === "web" ? (
            <Row label="Passkey" sub="Je sleutel terug met je vingerafdruk" onPress={() => router.push("/passkey")}>
              <Val>
                →
              </Val>
            </Row>
          ) : null}
          <Row label="Uitloggen" sub="Op dit toestel" onPress={logout} last>
            <Val red>
              →
            </Val>
          </Row>
        </Group>

        <Mono variant="micro" tone="dim" style={{ textAlign: "center", paddingTop: 6, textTransform: "none" }}>
          {t.footerNote}
        </Mono>
      </ScrollView>
    </LincinScreen>
  );
}

/** Een groep in magazine (modern tekent zijn eigen tegels in `SettingsModern`). */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  // De omslag: de kop in Archivo 700 met een lijn van 2 eronder, de rijen
  // in een kader van een haarlijn.
  return (
    <View>
      <View style={{ paddingBottom: 7, marginBottom: 16, borderBottomWidth: OMSLAG.rule, borderBottomColor: color("ink") }}>
        <OLabel size={11}>{title}</OLabel>
      </View>
      <View style={{ borderWidth: 1, borderColor: color("ink", "postRule"), backgroundColor: color("paper") }}>{children}</View>
    </View>
  );
}

function Row({
  label,
  sub,
  children,
  onPress,
  last = false,
}: {
  label: string;
  sub?: string;
  children: React.ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        padding: 12,
        borderBottomWidth: last ? 0 : BORDER,
        borderBottomColor: color("ink", "postRule"),
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Body>{label}</Body>
        {sub ? (
          <Body small tone="dim" style={{ fontSize: 12, lineHeight: 16 }}>
            {sub}
          </Body>
        ) : null}
      </View>
      {children}
    </Pressable>
  );
}

/**
 * De schakelaar. Magazine (mobile-app.dc.html, `tg()` bij mag): een lijn van
 * 2 over 44 breed met een vierkante knop van 12 die van links (uit, dim)
 * naar rechts (aan, inkt) schuift — geen blok. Modern: het kader van 44×24
 * met een knop van 16. De hele rij is het tikvlak, dus de lijn mag dun zijn.
 */
function Toggle({ on }: { on: boolean }) {
  const mag = themeSpec().id === "magazine";
  if (mag)
    return (
      <View accessibilityRole="switch" accessibilityState={{ checked: on }} style={{ width: 44, height: 12, justifyContent: "center" }}>
        <View style={{ height: 2, backgroundColor: color("ink", "postRule") }} />
        <View
          style={{
            position: "absolute",
            top: 0,
            left: on ? 32 : 0,
            width: 12,
            height: 12,
            backgroundColor: on ? color("ink") : color("ink", "inkDim"),
          }}
        />
      </View>
    );
  return (
    <View
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      style={{ width: 44, height: 24, borderWidth: BORDER, borderColor: line(), backgroundColor: on ? color("ink") : "transparent" }}
    >
      <View
        style={{
          position: "absolute",
          top: 2.5,
          left: on ? 22.5 : 2.5,
          width: 16,
          height: 16,
          backgroundColor: on ? color("paper") : color("ink"),
        }}
      />
    </View>
  );
}

/** De waarde rechts in een rij (magazine): Archivo op .16em (`--mf`). */
function Val({ children, red = false }: { children: React.ReactNode; red?: boolean }) {
  return (
    <OLabel size={11} weight={500} ls={0.16} color={red ? color("red") : color("ink")} style={{ textTransform: "none" }}>
      {children}
    </OLabel>
  );
}
