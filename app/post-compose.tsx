import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { LincinScreen, TopRow } from "@/components/lincin/Chrome";
import { BORDER, Box, Btn, GUTTER, Mono, Serif, VerticalLabel, line } from "@/components/lincin/ui";
import { SafeImage } from "@/components/SafeImage";
import { MAX_PHOTOS, POLL_MAX, POLL_MIN } from "@/lib/lincin/compose";
import { chatTitle, listMyChats } from "@/lib/api/chats";
import { listMyFriendships } from "@/lib/api/friends";
import { createPoll } from "@/lib/api/polls";
import { createFind, listUserPosts, type FindKind } from "@/lib/api/posts";
import { findUrl, unfurl, type LinkPreview } from "@/lib/api/unfurl";
import { useAuth } from "@/lib/auth/provider";
import { color, friendColor, HUES, hueFor, useScheme, useThemeSpec, type Hue } from "@/lib/design/theme";
import { lincinType } from "@/lib/design/type";
import { useT } from "@/lib/i18n";
import { humanizeError } from "@/lib/errors";
import { done as doneHaptic } from "@/lib/haptics";
import { safeBack } from "@/lib/nav";
import { usePageTitle } from "@/lib/page-title";
import { invalidatePostCaches } from "@/lib/post-cache";
import { useToast } from "@/lib/toast";
import { useUnsavedGuard } from "@/lib/unsaved";
import { DesktopCompose } from "@/components/lincin/desktop/DesktopCompose";
import { PhotoSlots } from "@/components/lincin/compose/PhotoSlots";
import { PollEditor } from "@/components/lincin/compose/PollEditor";
import { useIsDesktop } from "@/lib/lincin/desktop";
import { prepareImagesForUpload } from "@/lib/image-prep";
import { NieuwCatalogus } from "@/components/lincin/catalogus/schermen/NieuwCatalogus";
import { NieuwDesktopEcht } from "@/components/lincin/catalogus/desktop/echt";
import { useCatalogusDesktop } from "@/components/lincin/catalogus/desktop/weergave";

/**
 * Nieuwe bijdrage (README §10).
 *
 * Bovenaan de poster zoals hij straks op de kaart staat: links een paneel
 * in de gekozen kleur met de soort gedraaid, rechts het beeld. Daaronder
 * de titel (groot, alleen een onderstreep), één zin, de kleur, de soort.
 * Onderaan `KLAD` en `DEEL MET JE VRIENDEN` → "GEDEELD ✓".
 *
 * Wat de backend nu draagt: foto (tot 6, een album), tekst, link, muziek
 * (een link naar een nummer) en poll. Krabbel, spraak en plek staan er als
 * soort bij maar zijn nog niet aan te zetten.
 *
 * Nieuw in 2.1: `poll` opent geen apart scherm meer maar ruilt het
 * beeldvak voor een keuze-editor (2–4 keuzes, één stem ↔ meerdere); de
 * vraag is de titel. En een foto-bijdrage mag meerdere foto's dragen.
 */

type Kind = "foto" | "krabbel" | "tekst" | "spraak" | "poll" | "link" | "plek" | "muziek";
const KINDS: Kind[] = ["foto", "krabbel", "tekst", "spraak", "poll", "link", "plek", "muziek"];
const SUPPORTED = new Set<Kind>(["foto", "tekst", "link", "muziek", "poll"]);

type Draft = { kind: Kind; title: string; caption: string; body: string; url: string; hue: Hue; huePicked?: boolean };

/**
 * Wat een nieuwe bijdrage is en kan: de velden, het klad, het delen —
 * los van hoe het scherm eruitziet. De telefoon (hieronder) en desktop
 * (`components/lincin/desktop/DesktopCompose.tsx`) tekenen er elk hun
 * eigen blad omheen.
 */
export function useCompose() {
  const router = useRouter();
  const qc = useQueryClient();
  const t = useT();
  const toast = useToast();
  const scheme = useScheme();
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const draftKey = `lincin.draft.${myUserId}`;
  // "№ 24": de bijdrage die dit wordt — één meer dan je er al hebt.
  const mine = useQuery({ queryKey: ["posts-by-user", myUserId], queryFn: () => listUserPosts(myUserId, 200), staleTime: 60_000 });
  const number = String((mine.data?.length ?? 0) + 1).padStart(2, "0");

  const [kind, setKind] = useState<Kind>("foto");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [hue, setHueState] = useState<Hue>(hueFor(myUserId));
  // Alleen een échte keuze kleurt de kaart in de feed; zonder keuze volgt
  // hij de kleur die elke lezer jou gaf.
  const [huePicked, setHuePicked] = useState(false);
  const setHue = (h: Hue) => {
    setHueState(h);
    setHuePicked(true);
  };
  const swatch = huePicked ? hue : null;
  const [imageUris, setImageUris] = useState<string[]>([]);
  const imageUri = imageUris[0] ?? null;
  const setImageUri = (uri: string | null) => setImageUris(uri ? [uri] : []);
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollMulti, setPollMulti] = useState(false);
  /** 0085 — anoniem, en of vrienden een eigen keuze mogen toevoegen. */
  const [pollAnon, setPollAnon] = useState(false);
  const [pollProposals, setPollProposals] = useState(false);
  const [preview, setPreview] = useState<LinkPreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [published, setPublished] = useState(false);
  /** Bij meer foto's: hoeveel er al geüpload zijn — zes op 4G duurt even. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const fc = friendColor(hue, scheme);

  /**
   * Wie ziet het (0074): al je lincs, of één groep. Per groep telt hoeveel
   * van zijn leden je lincs zijn — dat zijn de mensen die hem écht zien; een
   * groepslid dat geen linc van je is ziet hem niet (RLS op `posts`).
   * Een poll gaat altijd naar al je lincs.
   */
  const [audience, setAudience] = useState<string | null>(null);
  const chats = useQuery({ queryKey: ["chats", myUserId], queryFn: () => listMyChats(myUserId), staleTime: 60_000 });
  const friendships = useQuery({ queryKey: ["friendships", myUserId], queryFn: () => listMyFriendships(myUserId), staleTime: 60_000 });
  const audiences = useMemo(() => {
    const lincs = new Set((friendships.data ?? []).filter((f) => f.status === "accepted").map((f) => f.other.id));
    const groups = (chats.data ?? [])
      .filter((c) => c.type === "group")
      .map((c) => ({ id: c.id as string | null, label: c.name?.trim() || chatTitle(c, myUserId), n: c.members.filter((m) => lincs.has(m.id)).length }));
    return [{ id: null as string | null, label: t.allLincs, n: lincs.size }, ...groups];
  }, [chats.data, friendships.data, myUserId, t.allLincs]);
  const audienceLabel = audiences.find((a) => a.id === audience)?.label ?? t.allLincs;

  // Wat er via "delen met…" binnenkomt (share target).
  const shared = useLocalSearchParams<{ title?: string; text?: string; url?: string }>();
  const sharedHandled = useRef(false);
  useEffect(() => {
    if (sharedHandled.current) return;
    const text = typeof shared.text === "string" ? shared.text : "";
    const u = typeof shared.url === "string" ? shared.url : findUrl(text) ?? "";
    const ti = typeof shared.title === "string" ? shared.title : "";
    if (!text && !u && !ti) return;
    sharedHandled.current = true;
    if (u) {
      setKind("link");
      setUrl(u);
    }
    if (ti) setTitle(ti);
    if (text && text !== u) setCaption(text);
  }, [shared.text, shared.url, shared.title]);

  // Een bewaard klad komt terug.
  useEffect(() => {
    AsyncStorage.getItem(draftKey)
      .then((raw) => {
        if (!raw || sharedHandled.current) return;
        const d = JSON.parse(raw) as Partial<Draft>;
        if (d.kind && KINDS.includes(d.kind)) setKind(d.kind);
        if (d.title) setTitle(d.title);
        if (d.caption) setCaption(d.caption);
        if (d.body) setBody(d.body);
        if (d.url) setUrl(d.url);
        if (d.hue && HUES.includes(d.hue)) {
          setHueState(d.hue);
          setHuePicked(!!d.huePicked);
        }
        setKept(true);
      })
      .catch(() => {});
  }, [draftKey]);

  // Een link ontvouwen zodra hij er staat.
  const lastUnfurled = useRef("");
  useEffect(() => {
    if (kind !== "link" && kind !== "muziek") return;
    const u = url.trim();
    if (!u || u === lastUnfurled.current || !/^https?:\/\//i.test(u)) return;
    lastUnfurled.current = u;
    unfurl(u)
      .then((p) => {
        setPreview(p);
        if (p?.kind === "music") setKind("muziek");
        if (p?.title && !title) setTitle(p.title);
      })
      .catch(() => setPreview(null));
  }, [url, kind, title]);

  const dirty = !!(
    title.trim() ||
    caption.trim() ||
    body.trim() ||
    url.trim() ||
    imageUris.length ||
    (kind === "poll" && pollOptions.some((o) => o.trim()))
  );
  useUnsavedGuard(dirty && !submitting && !published && !kept, {
    message: "Je bijdrage is nog niet gedeeld. Weggaan betekent dat je hem kwijt bent — of bewaar hem als klad.",
  });

  /**
   * Foto's kiezen, tot er zes zijn. Een lege bijdrage begint bij de eerste;
   * `+ foto erbij` vult aan.
   */
  async function addPhotos() {
    await pickPhotos(false);
  }

  /** Het ene beeld vervangen (de catalogus-opmaak toont er maar één). */
  async function replacePhotos() {
    await pickPhotos(true);
  }

  async function pickPhotos(replace: boolean) {
    if (preparing) return;
    const room = replace ? MAX_PHOTOS : MAX_PHOTOS - imageUris.length;
    if (room <= 0) return;
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        allowsMultipleSelection: room > 1,
        selectionLimit: room,
        orderedSelection: true,
      });
      // Verkleind meteen bij het kiezen: wat in het vak staat is wat de
      // bucket in gaat, en zes originelen van 10 MB uploaden duurt op 4G minuten.
      const assets = result.canceled ? [] : (result.assets ?? []).filter((a) => !!a.uri);
      if (!assets.length) return;
      // Zolang dit loopt staat het vak nog leeg; zonder deze stand tikte je
      // opnieuw, of deelde je (met alleen een bijschrift) zonder de foto's.
      setPreparing(true);
      const prepared = await prepareImagesForUpload(assets);
      const picked = prepared.map((p) => p.uri);
      // De soort blijft wat hij was: de fotobalk staat bij elke soort.
      setImageUris((u) => (replace ? picked : [...u, ...picked]).slice(0, MAX_PHOTOS));
    } catch (e) {
      // Op iOS laat één foto die niet uit iCloud komt de hele keuze mislukken;
      // dat was een tik waarna niets gebeurde.
      setError(humanizeError(e, "post-compose", "Die foto's konden niet geladen worden. Probeer het opnieuw."));
    } finally {
      setPreparing(false);
    }
  }

  /** De eerste foto opnieuw kiezen, als het vak nog leeg is. */
  const pickImage = addPhotos;

  /** `−` haalt de laatste weg, zoals in het prototype. */
  function removePhoto(index = imageUris.length - 1) {
    setImageUris((u) => u.filter((_, i) => i !== index));
  }

  function setPollOption(i: number, text: string) {
    setPollOptions((o) => o.map((v, j) => (j === i ? text : v)));
  }
  function addPollOption() {
    setPollOptions((o) => (o.length >= POLL_MAX ? o : [...o, ""]));
  }
  function removePollOption(i: number) {
    setPollOptions((o) => (o.length <= POLL_MIN ? o : o.filter((_, j) => j !== i)));
  }

  async function keep() {
    const d: Draft = { kind, title, caption, body, url, hue, huePicked };
    try {
      await AsyncStorage.setItem(draftKey, JSON.stringify(d));
    } catch {
      // Niet weggaan: dan was je hem kwijt terwijl je dacht dat hij bewaard was.
      toast.error("Het klad kon niet bewaard worden.");
      return;
    }
    setKept(true);
    toast.show("Bewaard als klad.");
    safeBack(router, "/feed");
  }

  const filledOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
  const canSubmit =
    !submitting &&
    !preparing &&
    (kind === "foto"
      ? !!imageUri || !!caption.trim()
      : kind === "tekst"
        ? !!(body.trim() || caption.trim() || title.trim())
        : kind === "poll"
          ? !!title.trim() && filledOptions.length >= POLL_MIN
          : !!url.trim());

  function findKind(): FindKind {
    switch (kind) {
      case "foto":
        return "image";
      case "tekst":
        return "note";
      case "muziek":
        return "music";
      case "link":
        return preview?.kind === "video" ? "video" : preview?.kind === "music" ? "music" : "link";
      default:
        return "note";
    }
  }

  async function publish() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      if (kind === "poll") {
        // De vraag is de titel; lege keuzes tellen niet mee.
        await createPoll({
          userId: myUserId,
          question: title.trim(),
          options: filledOptions,
          allowMultiple: pollMulti,
          anonymous: pollAnon,
          allowProposals: pollProposals,
          swatch,
        });
        await AsyncStorage.removeItem(draftKey).catch(() => {});
        setPublished(true);
        // Je gaat zo naar de feed: daar staat niet dát het gelukt is.
        toast.show("Poll gedeeld met je lincs.");
        doneHaptic();
        await invalidatePostCaches(qc);
        setTimeout(() => safeBack(router, "/feed"), 1200);
        return;
      }
      await createFind({
        userId: myUserId,
        kind: findKind(),
        // Foto's gaan mee bij elke soort die ze kreeg (de balk staat overal).
        imageUris: imageUris.length ? imageUris : undefined,
        caption: caption.trim() || null,
        bodyText: kind === "tekst" ? body.trim() || null : null,
        linkUrl: kind === "link" || kind === "muziek" ? url.trim() || null : null,
        sourceTitle: title.trim() || null,
        meta: { ...(preview ?? {}), ...(swatch ? { swatch } : null) } as Partial<LinkPreview>,
        visibility: "feed",
        audienceChatId: audience,
        onProgress: imageUris.length > 1 ? (n, total) => setProgress({ done: n, total }) : undefined,
      });
      await AsyncStorage.removeItem(draftKey).catch(() => {});
      setPublished(true);
      setProgress(null);
      toast.show(audience ? `Gedeeld in ${audienceLabel}.` : "Gedeeld met je lincs.");
      doneHaptic();
      await invalidatePostCaches(qc);
      setTimeout(() => safeBack(router, "/feed"), 1200);
    } catch (e) {
      setError(humanizeError(e, "post-compose", "Je bijdrage kon niet gedeeld worden. Probeer het opnieuw."));
      setProgress(null);
      setSubmitting(false);
    }
  }

  /** Wat de deelknop zegt terwijl hij bezig is: "Foto 2 van 4…" bij een album. */
  const busyLabel = progress ? `Foto ${Math.min(progress.done + 1, progress.total)} van ${progress.total}…` : "Bezig…";

  const slotImage = kind === "foto" ? imageUri : preview?.image_url ?? null;
  const [panelW, setPanelW] = useState(0);
  const green = friendColor("green", scheme).fill;

  return { audience: kind === "poll" ? null : audience, setAudience, audiences, audienceLabel, router, qc, t, scheme, myUserId, number, kind, setKind, title, setTitle, caption, setCaption, body, setBody, url, setUrl, hue, setHue, imageUri, setImageUri, imageUris, addPhotos, replacePhotos, preparing, removePhoto, pollOptions, setPollOption, addPollOption, removePollOption, pollMulti, setPollMulti, pollAnon, setPollAnon, pollProposals, setPollProposals, preview, submitting, busyLabel, published, error, kept, fc, pickImage, keep, canSubmit, publish, slotImage, panelW, setPanelW, green, dirty };
}

export type Compose = ReturnType<typeof useCompose>;

export default function ComposeScreen() {
  usePageTitle("Nieuwe bijdrage");
  const desktop = useIsDesktop();
  const c = useCompose();
  const [panelH, setPanelH] = useState(297);
  const { t, scheme, number, kind, setKind, title, setTitle, caption, setCaption, body, setBody, url, setUrl, hue, setHue, submitting, busyLabel, published, error, fc, keep, canSubmit, publish, slotImage, panelW, setPanelW, green, dirty } = c;
  const catalogus = useThemeSpec().layout === "catalogus";
  const catalogusDesktop = useCatalogusDesktop();
  if (desktop) return <DesktopCompose c={c} />;
  // Catalogus op een breed scherm: één scherm met soort, voorbeeld en velden.
  if (catalogusDesktop) return <NieuwDesktopEcht c={c} />;
  if (catalogus) return <NieuwCatalogus c={c} />;
  return (
    <LincinScreen
      tab="feed"
      tint={fc.fill}
      tabTint={null}
      // Geen `counter`: de regel eronder zegt al "Nieuwe bijdrage · № 16",
      // en zonder ◉ en + stonden die twee pal onder elkaar.
      back="/feed"
      // Geen ◉ en + terwijl je een bijdrage maakt. De tabbalk valt al weg
      // omdat dit een subscherm is (`back`).
      actions={false}
      header={
        <TopRow
          right={
            <Mono variant="micro" tone="dim">
              {t.newPost} · № {number}
            </Mono>
          }
        />
      }
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: GUTTER, paddingTop: 14, gap: 16 }} keyboardShouldPersistTaps="handled">
          {/* de poster — bij een poll met de keuze-editor rechts (2.1) */}
          <Box style={kind === "poll" ? { flexDirection: "row", minHeight: 300 } : { flexDirection: "row", height: 300 }}>
            {/* Het gekleurde vlak kiest ook een foto. Gebruikers tikten erop
                en er gebeurde niets: het is het grootste, meest opvallende
                ding op het scherm, en naast een leeg fotovak leest het als
                de knop. Alleen bij foto en krabbel, waar het lege vak zelf
                ook de kiezer opent; bij de andere soorten is het een etiket. */}
            <Pressable
              disabled={!(kind === "foto" || kind === "krabbel") || c.imageUris.length >= MAX_PHOTOS}
              onPress={c.addPhotos}
              accessibilityRole="button"
              accessibilityLabel={c.imageUris.length ? t.addPhoto : "Kies een foto"}
              onLayout={(e) => {
                setPanelW(e.nativeEvent.layout.width);
                setPanelH(e.nativeEvent.layout.height - 3);
              }}
              style={{ width: "36%", backgroundColor: fc.fill, borderRightWidth: BORDER, borderRightColor: line(), overflow: "hidden" }}
            >
              <VerticalLabel
                text={kind}
                width={panelW}
                height={kind === "poll" ? Math.max(297, panelH) : 297}
                color={fc.ink}
                style={{ fontFamily: lincinType.cardTitle.fontFamily, fontSize: 26, lineHeight: 14, textTransform: "uppercase", textAlign: "center" }}
              />
              <Mono variant="micro" color={fc.ink} style={{ position: "absolute", top: 10, left: 10, textTransform: "none", letterSpacing: 0 }}>
                {number}
              </Mono>
            </Pressable>
            {kind === "poll" ? (
              <PollEditor c={c} />
            ) : (
              // De fotobalk (+ foto erbij / −) staat bij élke soort behalve
              // poll, zoals in het prototype. Zonder foto's toont het vak wat
              // bij de soort hoort: de tekst, het beeld van de link, de hoes.
              <PhotoSlots
                c={c}
                placeholder={
                  kind === "foto" || kind === "krabbel"
                    ? "foto · tik om te kiezen"
                    : kind === "tekst"
                      ? "de tekst zelf"
                      : kind === "link"
                        ? "beeld van de link"
                        : "hoes"
                }
                preview={
                  slotImage && kind !== "foto" ? (
                    <SafeImage uri={slotImage} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                  ) : kind === "tekst" && body.trim() ? (
                    <Serif variant="quote" numberOfLines={9} style={{ padding: 16 }}>
                      {body}
                    </Serif>
                  ) : null
                }
                emptyPicks={kind === "foto" || kind === "krabbel"}
              />
            )}
          </Box>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t.titlePh}
            placeholderTextColor={color("ink", "inkDim")}
            autoCapitalize="characters"
            style={[
              lincinType.cardTitle,
              { fontSize: 26, lineHeight: 30, height: 48, borderBottomWidth: BORDER, borderBottomColor: line(), color: color("ink"), ...(Platform.OS === "web" ? { outlineWidth: 0 } : null) } as object,
            ]}
          />
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder={t.captionPh}
            placeholderTextColor={color("ink", "inkDim")}
            style={[
              lincinType.quote,
              { height: 44, borderBottomWidth: BORDER, borderBottomColor: line(), color: color("ink"), ...(Platform.OS === "web" ? { outlineWidth: 0 } : null) } as object,
            ]}
          />
          {kind === "tekst" ? (
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="De tekst zelf…"
              placeholderTextColor={color("ink", "inkDim")}
              multiline
              style={[
                lincinType.quote,
                { minHeight: 120, padding: 12, textAlignVertical: "top", borderWidth: BORDER, borderColor: line(), color: color("ink"), ...(Platform.OS === "web" ? { outlineWidth: 0 } : null) } as object,
              ]}
            />
          ) : null}
          {kind === "link" || kind === "muziek" ? (
            <TextInput
              value={url}
              onChangeText={setUrl}
              placeholder={kind === "muziek" ? "Link naar het nummer (Spotify, Bandcamp…)" : "https://…"}
              placeholderTextColor={color("ink", "inkDim")}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[
                lincinType.monoBody,
                { height: 44, paddingHorizontal: 12, borderWidth: BORDER, borderColor: line(), color: color("ink"), ...(Platform.OS === "web" ? { outlineWidth: 0 } : null) } as object,
              ]}
            />
          ) : null}

          <View>
            <Mono variant="micro" tone="dim" style={{ marginBottom: 6 }}>
              {t.color}
            </Mono>
            <View style={{ flexDirection: "row", borderWidth: BORDER, borderColor: line() }}>
              {HUES.map((h, i) => {
                const c = friendColor(h, scheme);
                const on = h === hue;
                return (
                  <Pressable
                    key={h}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={h}
                    onPress={() => setHue(h)}
                    style={{ flex: 1, height: 40, backgroundColor: c.fill, alignItems: "center", justifyContent: "center", borderRightWidth: i < HUES.length - 1 ? BORDER : 0, borderRightColor: line() }}
                  >
                    {on ? <View style={{ width: 10, height: 10, backgroundColor: c.ink }} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View>
            <Mono variant="micro" tone="dim" style={{ marginBottom: 6 }}>
              {t.kind}
            </Mono>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {KINDS.map((k) => {
                const on = k === kind;
                const ok = SUPPORTED.has(k);
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: !ok }}
                    disabled={!ok}
                    onPress={() => setKind(k)}
                    style={{ height: 32, paddingHorizontal: 10, borderWidth: BORDER, borderColor: line(), backgroundColor: on ? color("ink") : "transparent", justifyContent: "center", opacity: ok ? 1 : 0.4 }}
                  >
                    <Text style={[lincinType.monoBody, { color: on ? color("paper") : color("ink") }]}>{k}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Wie ziet het (0074): al je lincs of één groep. Alleen als je in een groep zit. */}
          {c.audiences.length > 1 ? (
            <View>
              <Mono variant="micro" tone="dim" style={{ marginBottom: 6 }}>
                {t.whoSees}
              </Mono>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {c.audiences.map((a) => {
                  const on = a.id === c.audience;
                  const off = kind === "poll" && a.id !== null;
                  return (
                    <Pressable
                      key={a.id ?? "all"}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on, disabled: off }}
                      disabled={off}
                      onPress={() => c.setAudience(a.id)}
                      style={{ height: 32, paddingHorizontal: 10, borderWidth: BORDER, borderColor: line(), backgroundColor: on ? color("ink") : "transparent", justifyContent: "center", opacity: off ? 0.4 : 1 }}
                    >
                      <Text style={[lincinType.monoBody, { color: on ? color("paper") : color("ink") }]}>
                        {a.label} · {a.n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {error ? (
            <Mono variant="micro" tone="red" style={{ textTransform: "none" }}>
              {error}
            </Mono>
          ) : null}
        </ScrollView>

        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: GUTTER, paddingTop: 8, paddingBottom: 12 }}>
          <Btn label={t.draft} flex={1} onPress={keep} disabled={!dirty || submitting} />
          <Btn
            label={published ? t.published : submitting ? busyLabel : t.publish}
            fill
            flex={1.6}
            onPress={publish}
            disabled={!canSubmit}
            bg={published ? green : undefined}
          />
        </View>
      </KeyboardAvoidingView>
    </LincinScreen>
  );
}
