import * as Sharing from "expo-sharing";
import Ionicons from "@expo/vector-icons/Ionicons";
import { emojiVoorstellen, replaceEmoticons, zetEmoji } from "@/lib/emoji";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
} from "expo-audio";
import { useVideoPlayer, VideoView } from "expo-video";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  ActivityIndicator,
  Clipboard,
  FlatList,
  InteractionManager,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type ListRenderItemInfo,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import { AvatarPhoto } from "@/components/lincin/AvatarPhoto";
import { LincinScreen } from "@/components/lincin/Chrome";
import { BORDER, GUTTER, Head, line } from "@/components/lincin/ui";
import { Avatar } from "@/components/Avatar";
import { VideoCallModal } from "@/components/VideoCallModal";
import { MentionsText } from "@/components/MentionsText";
import { ChatWorkspace } from "@/components/ChatWorkspace";

import { QueryError } from "@/components/QueryError";
import { plural } from "@/lib/plural";
import { Skeleton } from "@/components/Skeleton";
import { useAuth } from "@/lib/auth/provider";
import { DesktopChats } from "@/components/lincin/desktop/DesktopChats";
import { openProfile, useIsDesktop } from "@/lib/lincin/desktop";
import { useToast } from "@/lib/toast";
import {
  chatTitle,
  clearUnreadInCache,
  fetchMemberLastRead,
  listMyChats,
  markChatOpen,
  markChatRead,
  markMessagesDelivered,
  chatAvatarUrl,
  otherMember,
  shareMyMessagesOnce,
  chatMembersChanged,
  subscribeToChatMemberUpdates,
  watchMyChatList,
  type ChatWithMembers,
} from "@/lib/api/chats";
import { isAttentive, subscribeAttention } from "@/lib/attention";
import { listMyFriendships } from "@/lib/api/friends";
import {
  buildAttachmentInfo,
  deleteMessage,
  editMessage,
  fetchEarlierMessages,
  fetchMessages,
  fetchMessagesByIds,
  fetchExistingMessageIds,
  fetchMessagesEditedSince,
  fetchMessagesSince,
  getChatRecipients,
  sendMessage,
  subscribeToChatMessages,
  uploadEncryptedAttachment,
  type AttachmentInfo,
  type DecryptedMessage,
  type ReplyInfo,
  type PostRef,
  type SharedPlace,
} from "@/lib/api/messages";
import { getProfile } from "@/lib/api/profiles";
import { setOpenChat } from "@/lib/push";
import {
  addReaction,
  groupReactions,
  listReactionsForMessages,
  removeReaction,
  subscribeToReactions,
  type GroupedReaction,
  type ReactionRow,
} from "@/lib/api/reactions";
import { subscribeToTyping, TYPING_EXPIRY_MS } from "@/lib/api/typing";
import { useDraft } from "@/lib/lincin/drafts";
import { supabase } from "@/lib/supabase/client";
import { useAttachmentUri, useAttachmentUris } from "@/lib/attachment-cache";
import { neemBijdrage } from "@/lib/lincin/bijdrage-in-gesprek";
import {
  attachmentTypeFor,
  downloadBlobUri,
  encryptFileBytes,
  uriToBytes,
} from "@/lib/crypto/file";
import { getCallPlanWithDetails, voteCallPlanSlot } from "@/lib/api/call-plans";
import { createNotification } from "@/lib/api/notifications";
import { getPollWithDetails, votePollOption } from "@/lib/api/polls";
import { CONTROL_H, creamOnDark, feed, FEED_BORDER, feedType, flame, flameDeep, lincinType, rule, sans, serif, space } from "@/lib/design/type";
import { RASTER, color, friendColor, hueFor, useHueChoices, useScheme, useThemeSpec } from "@/lib/design/theme";
import { useLang, useT } from "@/lib/i18n";
import {
  previewLine,
  rememberChatPreview,
} from "@/lib/chat-preview";
import { usePageTitle } from "@/lib/page-title";
import { useReactionWho } from "@/lib/lincin/reactors";
import { NL } from "@/lib/locale";
import { hhmm, relTime, waveform } from "@/lib/lincin/model";
import { PostRefCard } from "@/components/lincin/post/PostRefCard";
import { Place } from "@/components/lincin/Media";
import { Carousel } from "@/components/lincin/Carousel";
import { openLightbox } from "@/components/lincin/Lightbox";
import { currentPlace, openPlace, placeCoords } from "@/lib/lincin/place";
import { useImageSize } from "@/lib/lincin/ratio";
import { MAX_UPLOAD_BATCH } from "@/lib/lincin/compose";
import { prepareImageForUpload } from "@/lib/image-prep";
import { Bel, Kop as CatKop, Meer } from "@/components/lincin/catalogus/Kop";
import { useCatalogusDesktop } from "@/components/lincin/catalogus/desktop/weergave";
import ChatsScreen from "@/app/(app)/chats";
import { safeBack } from "@/lib/nav";
import { Linc } from "@/components/lincin/catalogus/Voorwerp";
import { hueKleur, kaartjeTekst as catKaartje, KOP_ZWEEF, lincKleur, tekst as catTekst, useCat } from "@/components/lincin/catalogus/stijl";
import { Terugwijzer } from "@/components/lincin/catalogus/Pictogram";
import { Citaat, DagRegel, NietVerzonden, ReactieKnop, ReageerKnop, Status as CatStatus, Tijd as CatTijd, Typt } from "@/components/lincin/catalogus/gesprek/Draad";
import { AntwoordBalk, EmojiPaneel, NoemLijst, Schrijfbalk, VerwijderdBalk } from "@/components/lincin/catalogus/gesprek/Invoer";
import { BerichtBlad } from "@/components/lincin/catalogus/gesprek/BerichtBlad";

/**
 * De leesmaat van een gesprek.
 *
 * Berichten liepen over de volle breedte van een breed scherm: regels van
 * honderdvijftig tekens, met een tijdstip zo ver van de tekst dat je niet
 * meer zag dat ze bij elkaar hoorden. Een gesprek is tekst, en tekst heeft
 * een maat.
 *
 * Kop, berichten en tekstregel lezen alle drie deze waarde. Doen ze dat
 * niet, dan begint de kop links, staan de berichten in het midden en loopt
 * het invoerveld tot de rand — drie lijnen op één scherm.
 */
const THREAD_WIDTH = 760;

/**
 * De maatlat van de berichtenbalk.
 *
 * Elke knop is even hoog en even breed, het invoerveld deelt die hoogte,
 * en alles hangt aan dezelfde inspringing. Dat klinkt vanzelfsprekend maar
 * was het niet: de antwoordbalk sprong 16px in, de knoppenrij 12px, de
 * knoppen hadden drie verschillende achtergronden en de verzendknop was
 * bijna zwart op een donkere balk. Zes losse beslissingen op één rij —
 * vandaar de onrust.
 *
 * Kleur staat bewust niet hierin maar in de classNames, zodat NativeWind
 * de licht/donker-stand kan blijven volgen.
 */
const AUX_BUTTON = {
  width: CONTROL_H,
  height: CONTROL_H,
  alignItems: "center",
  justifyContent: "center",
} as const;

/** Indrukken dimt; dat werkt in beide standen zonder een tweede kleur. */
const AUX_PRESSED = { opacity: 0.6 } as const;

/**
 * Eén lege lijst voor alle berichten zónder reacties, en één voor een draad
 * die er nog niet is.
 *
 * `[]` schrijven levert elke keer een nieuwe referentie op, en dan is een
 * bericht zonder reacties bij élke render "veranderd" — precies wat de
 * memoisatie hieronder juist wil voorkomen.
 */
const EMPTY_REACTIONS: GroupedReaction[] = [];
const EMPTY_MESSAGES: DecryptedMessage[] = [];

/**
 * Eén kolom voor álles in de berichtenbalk — antwoord, bewerken, knoppen.
 * Ze hingen elk aan hun eigen padding, waardoor de rode kantlijn van een
 * antwoord niet boven de plus-knop uitkwam.
 */
function ComposerInset({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          width: "100%",
          maxWidth: THREAD_WIDTH,
          alignSelf: "center",
          // Dezelfde kantlijn als de kop en de bladzijden (prototype
          // THREAD: `padding: 8px 18px 10px`); 12 stond hier los van de rest.
          paddingHorizontal: GUTTER,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * De laatst geziene berichten per gesprek, zolang de app open staat.
 *
 * Een gesprek openen begon altijd bij nul: grijze balkjes, wachten op de
 * server, alles opnieuw ontsleutelen — ook als je er tien seconden eerder
 * nog in zat. Nu staat wat je al zag er meteen, en wordt het op de
 * achtergrond bijgewerkt.
 */
const threadCache = new Map<string, DecryptedMessage[]>();
const THREAD_CACHE_KEEP = 200;

function rememberThread(chatId: string, msgs: DecryptedMessage[]) {
  const real = msgs.filter((m) => !m.id.startsWith("optimistic-"));
  threadCache.set(chatId, real.slice(-THREAD_CACHE_KEEP));
}

/**
 * Een binnenkomend bericht in de draad zetten: niet dubbel, en in de plaats
 * van de voorlopige versie die ik zelf al had neergezet.
 */
function mergeIncoming(
  prev: DecryptedMessage[] | null,
  msg: DecryptedMessage
): DecryptedMessage[] {
  if (!prev) return [msg];
  if (prev.some((m) => m.id === msg.id)) return prev;
  const optimisticIdx = prev.findIndex(
    (m) =>
      m.id.startsWith("optimistic-") &&
      m.sender_id === msg.sender_id &&
      (m.content?.text ?? null) === (msg.content?.text ?? null)
  );
  if (optimisticIdx >= 0) {
    const next = prev.slice();
    next[optimisticIdx] = msg;
    return next;
  }
  return [...prev, msg];
}

/**
 * Een aangepast bericht op zijn plek vervangen. Staat het er niet (een
 * oudere pagina die niet geladen is), dan verandert er niets. Lukt het
 * ontsleutelen van de nieuwe versie niet, dan blijft de oude staan: liever
 * de vorige tekst dan een lege bubbel.
 */
function mergeUpdated(
  prev: DecryptedMessage[] | null,
  msg: DecryptedMessage
): DecryptedMessage[] | null {
  if (!prev) return prev;
  const i = prev.findIndex((m) => m.id === msg.id);
  if (i < 0) return prev;
  if (!msg.content && prev[i].content) return prev;
  const next = prev.slice();
  next[i] = msg;
  return next;
}

/** Wie een bericht stuurt, is niet meer aan het typen. */
function stopTyping(
  prev: Map<string, { name: string; expiresAt: number }>,
  senderIds: string[]
) {
  if (!senderIds.some((u) => prev.has(u))) return prev;
  const next = new Map(prev);
  for (const u of senderIds) next.delete(u);
  return next;
}

/**
 * Een gekozen foto of video klaarzetten voor de bijlage.
 *
 * Een foto gaat eerst door `prepareImageForUpload`: een telefoonfoto van
 * 6000 pixels ging hier ongewijzigd door de versleuteling en de bucket in,
 * terwijl het gesprek hem nooit groter toont dan een scherm. Verkleinen
 * moet vóór het versleutelen — daarna zijn het bytes waar niemand meer in
 * kan kijken. Het type komt van wat er ná het verkleinen achter de URI
 * zit (HEIC kan JPEG worden), en de bestandsnaam volgt dat, zodat wie de
 * bijlage bewaart geen `.heic` krijgt met een JPEG erin. Een video gaat er
 * onaangeroerd door, net als in `prepareImageForUpload` zelf.
 */
async function preparePickedAsset(
  asset: ImagePicker.ImagePickerAsset
): Promise<{ uri: string; mimeType: string; filename?: string }> {
  const filename = asset.fileName ?? undefined;
  if (asset.type === "video") {
    return { uri: asset.uri, mimeType: asset.mimeType ?? "video/mp4", filename };
  }
  const prepared = await prepareImageForUpload(asset.uri, {
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
  });
  const mimeType = prepared.mimeType ?? asset.mimeType ?? "image/jpeg";
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/jpeg" ? "jpg" : null;
  const renamed =
    filename && prepared.uri !== asset.uri && ext ? filename.replace(/\.[^.]+$/, "") + "." + ext : filename;
  return { uri: prepared.uri, mimeType, filename: renamed };
}

/**
 * Een hele keuze klaarzetten, één voor één: vijftig telefoonfoto's tegelijk
 * decoderen vraagt meer geheugen dan een iPhone een app gunt.
 */
async function preparePickedAssets(
  assets: ImagePicker.ImagePickerAsset[]
): Promise<{ uri: string; mimeType: string; filename?: string }[]> {
  const out: { uri: string; mimeType: string; filename?: string }[] = [];
  for (const a of assets) out.push(await preparePickedAsset(a));
  return out;
}

/** Eén keer opnieuw proberen, na een korte pauze: een haperend netwerk herstelt vaak vanzelf. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 800));
    }
  }
  throw lastErr;
}

/**
 * Op desktop (model 3e) is een gesprek Gesprekken op volle breedte, met
 * dit gesprek open (`DesktopChats`); die tekent de draad hieronder
 * `embedded`. Op een telefoon het scherm zelf, onveranderd.
 */
export default function ChatRoute(props: { id?: string; embedded?: boolean } = {}) {
  const params = useLocalSearchParams<{ id: string }>();
  const desktop = useIsDesktop();
  // Catalogus op desktop: Gesprekken in het kader van de weergave, met dit gesprek gekozen.
  const catalogusDesktop = useCatalogusDesktop();
  if (catalogusDesktop && !props.embedded) return <ChatsScreen gekozen={props.id ?? params.id} />;
  if (desktop && !props.embedded) return <DesktopChats chatId={props.id ?? params.id} />;
  return <ChatDetail {...props} />;
}

export function ChatDetail({
  id: idProp,
  embedded = false,
  onMedia,
  onBel,
}: {
  id?: string;
  embedded?: boolean;
  /** Geeft de belfunctie door aan wie het gesprek inbedt (Catalogus op desktop: de belknop in de kop). */
  onBel?: (bel: () => void) => void;
  /** Al het gedeelde beeld in de geladen berichten, nieuwste eerst (Catalogus op desktop, zijkolom). */
  onMedia?: (media: AttachmentInfo[]) => void;
} = {}) {
  const params = useLocalSearchParams<{ id: string }>();
  // Ingebed (desktop) komt het id als prop; als scherm uit de route.
  const id = idProp ?? params.id;
  // De chat scrollt in een eigen omgekeerde lijst, dus de kop klapt hier
  // nooit open of dicht; `compact` houdt hem vast in de balkstand. De
  // Animated.Value is er alleen omdat AppChrome hem in zijn signatuur heeft.
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const { session } = useAuth();
  const myUserId = session?.user.id;

  const [chat, setChat] = useState<ChatWithMembers | null>(null);
  const [messages, setMessages] = useState<DecryptedMessage[] | null>(
    () => (id ? threadCache.get(id) ?? null : null)
  );
  /**
   * Waarom het gesprek er niet is, als het er niet is.
   *
   * `messages === null` betekende twee dingen tegelijk: hij laadt nog, of
   * hij is er nooit gekomen. De tweede bleef staan tot je de app afsloot,
   * want er was niets dat `messages` alsnog zou vullen. Zie de laadhaak
   * hieronder.
   */
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Ophogen = opnieuw proberen; de laadhaak hangt eraan. */
  const [reloadKey, setReloadKey] = useState(0);
  /**
   * De berichten zoals ze nú zijn, voor wie er buiten de render bij moet.
   *
   * Het reactie-abonnement hieronder sloot over `messages` héén op het
   * moment van abonneren, en dat moment is precies het moment waarop hij
   * nog `null` is. De handler deed dus voor altijd `msgIds.length === 0` en
   * keerde meteen om: reacties van anderen kwamen nooit live binnen, alleen
   * na een herlaadbeurt. Een ref leest altijd de laatste stand.
   */
  const messagesRef = useRef<DecryptedMessage[] | null>(null);
  messagesRef.current = messages;
  const [failedMessages, setFailedMessages] = useState<Set<string>>(new Set());
  // Het concept blijft per gesprek bewaard, ook na een andere pagina (HANDOFF "Schrijfbalk").
  const [draft, setDraft] = useDraft(id ? `chat:${id}` : null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState<Map<string, { name: string; expiresAt: number }>>(
    new Map()
  );
  const [reactions, setReactions] = useState<ReactionRow[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<{ id: string; text: string } | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyInfo | null>(null);
  /** Een bijdrage die met het volgende bericht meegaat ("Bericht aan", lib/lincin/bijdrage-in-gesprek.ts). */
  const [klaarBijdrage, setKlaarBijdrage] = useState<PostRef | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  /**
   * Catalogus (ontwerp "Verwijderd, licht"): een verwijderd bericht
   * verdwijnt meteen uit de draad, maar gaat pas na vijf seconden (of bij
   * het verlaten van het gesprek) echt weg. Tot dan maakt "Ongedaan maken"
   * het terug. `verborgen` houdt ook wat nog onderweg is naar de server.
   */
  const [verborgen, setVerborgen] = useState<ReadonlySet<string>>(() => new Set());
  const [terugId, setTerugId] = useState<string | null>(null);
  const terugRef = useRef<{ id: string; klok: ReturnType<typeof setTimeout> } | null>(null);
  /** De hoogte van de schrijfbalk met wat erboven en eronder ligt: zoveel ruimte houdt de draad vrij. */
  const [voetH, setVoetH] = useState(66);
  const inputRef = useRef<TextInput>(null);
  // Read receipts: last_read_at per user_id van andere chat-leden.
  const [otherMembersLastRead, setOtherMembersLastRead] = useState<Map<string, string>>(new Map());
  // En tot waar de berichten bij hen aankwamen ("aangekomen", 0100).
  const [otherMembersLastDelivered, setOtherMembersLastDelivered] = useState<Map<string, string>>(new Map());
  const [mentionList, setMentionList] = useState<
    { display: string; username: string; avatarUrl?: string | null }[] | null
  >(null);
  const [allFriendCandidates, setAllFriendCandidates] = useState<
    { display: string; username: string; avatarUrl?: string | null }[]
  >([]);
  const [emojiList, setEmojiList] = useState<{ name: string; emoji: string }[] | null>(null);
  const [reactionDetail, setReactionDetail] = useState<{ emoji: string; names: { name: string; username: string | null }[] } | null>(null);
  const [pendingImages, setPendingImages] = useState<{
    uri: string;
    mimeType: string;
    filename?: string;
  }[] | null>(null);
  const [pendingCaption, setPendingCaption] = useState("");
  /** + Bijlage → Plek: je huidige plek, klaar om te delen, met een naam erbij. */
  const [pendingPlace, setPendingPlace] = useState<SharedPlace | null>(null);
  const [placeName, setPlaceName] = useState("");
  const [selectedPendingIdx, setSelectedPendingIdx] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  /** Het hoeveelste bestand van hoeveel, tijdens een reeks. */
  const [batchProgress, setBatchProgress] = useState<
    { done: number; total: number } | null
  >(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0); // seconds
  // Loslaten vuurt ook als er nooit een opname begon (geweigerde
  // microfoon); de ref houdt bij of er echt iets te stoppen valt.
  const recordingRef = useRef(false);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const listRef = useRef<FlatList<DecryptedMessage>>(null);
  const typingSendRef = useRef<((name: string) => void) | null>(null);
  // Zorg dat per sessie maar één call-notificatie verstuurd wordt.
  const callSentRef = useRef(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  /** Hoogte van de tekst in de invoer (magazine): groeit mee tot vijf regels. */
  const [inputH, setInputH] = useState(22);
  // Op web meldt het veld alleen groei, nooit krimp: leeg (ook na
  // verzenden) is weer één regel.
  useEffect(() => {
    if (!draft) setInputH(22);
  }, [draft]);
  /**
   * Waar het nieuwe begint, vastgelegd bij het openen.
   *
   * Het gesprek wordt meteen als gelezen gemarkeerd, dus zonder dit zag je
   * niet meer welke berichten nieuw wáren. Het aantal komt uit de
   * chatlijst (die vóór het gelezen-merk geladen wordt); de scheidslijn
   * staat boven het oudste van die berichten en blijft staan zolang je in
   * het gesprek bent — wat er daarna binnenkomt lees je live.
   */
  const [unreadMark, setUnreadMark] = useState<{ id: string; count: number } | null>(null);
  const [unreadPillSeen, setUnreadPillSeen] = useState(false);
  /** Ongelezen in ándere gesprekken — de teller vooraan in de kop, zoals Telegram. */
  const allChats = useQuery({
    queryKey: ["chats", myUserId],
    queryFn: () => listMyChats(myUserId!),
    enabled: !!myUserId,
  });
  const otherUnread = (allChats.data ?? []).reduce(
    (n, c) => (c.id === id ? n : n + (c.unread_count ?? 0)),
    0
  );

  const myProfile = useQuery({
    queryKey: ["profile", myUserId],
    queryFn: () => getProfile(myUserId!),
    enabled: !!myUserId,
  });
  const myName =
    myProfile.data?.display_name ?? myProfile.data?.username ?? "Iemand";

  // Initial load + realtime
  // Laad vrienden voor @mention autocomplete
  /**
   * Het beeld dat in dit gesprek gedeeld is, nieuwste eerst.
   *
   * Uit de berichten die hier al ontsleuteld in het geheugen staan — een
   * eigen vraag aan de server zou hetzelfde werk nog eens doen, en zonder
   * de sleutels die in die berichten zitten heb je er toch niets aan. De
   * kolom rechts toont er hoogstens negen; zie ChatMediaThumb.
   */
  const sharedMedia = useMemo(() => {
    const out: AttachmentInfo[] = [];
    for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
      const attachment = messages?.[i]?.content?.attachment;
      if (attachment?.type === "image") out.push(attachment);
      if (out.length >= 12) break;
    }
    return out;
  }, [messages]);

  // Voor de zijkolom van Gesprekken in catalogus (desktop): álle beelden,
  // ook uit albums, zonder maximum. Ontsleuteld wordt pas waar ze getoond worden.
  const alleBeelden = useMemo(() => {
    const out: AttachmentInfo[] = [];
    const gezien = new Set<string>();
    for (let i = (messages?.length ?? 0) - 1; i >= 0; i--) {
      const c = messages?.[i]?.content;
      const reeks = c?.album && c.album.length > 1 ? c.album : c?.attachment ? [c.attachment] : [];
      for (const a of reeks) {
        if (a.type === "image" && !gezien.has(a.path)) {
          gezien.add(a.path);
          out.push(a);
        }
      }
    }
    return out;
  }, [messages]);
  useEffect(() => {
    onMedia?.(alleBeelden);
  }, [alleBeelden, onMedia]);

  useEffect(() => {
    if (!myUserId) return;
    listMyFriendships(myUserId).then((fs) => {
      const candidates = fs
        .filter((f) => f.status === "accepted")
        .map((f) => ({
          display: f.other.display_name ?? f.other.username,
          username: f.other.username,
          avatarUrl: f.other.avatar_url ?? null,
        }));
      setAllFriendCandidates(candidates);
    });
  }, [myUserId]);

  useEffect(() => {
    if (!myUserId || !id) return;
    let cancelled = false;

    /**
     * Gelezen alleen als je kijkt (zie lib/attention.ts).
     *
     * Elk bericht dat binnenkwam werd hier meteen als gelezen gemarkeerd,
     * ook in een tab op de achtergrond: geen teller, geen `(1)` in de
     * tabtitel, het loste zichzelf op. Nu onthouden we zonder aandacht
     * alleen dát er gelezen moet worden, en doen dat één keer zodra je
     * terug bent.
     */
    let pendingRead = false;
    const flushRead = () => {
      if (cancelled || !pendingRead || !isAttentive()) return;
      pendingRead = false;
      markChatRead(id)
        .then(() => clearUnreadInCache(qc, myUserId, id))
        .catch(() => {});
    };
    const readIfAttentive = () => {
      pendingRead = true;
      flushRead();
    };

    /**
     * Het eerste laden van een gesprek — en wat er gebeurde als dat faalde.
     *
     * Deze IIFE had geen `catch`. Viel `fetchMessages` om — een netwerk dat
     * wegvalt, een sleutel die niet klopt, RLS die weigert — dan bleef
     * `messages` op `null` staan, en `null` is hier de wachtstand: je keek
     * voor altijd naar twee grijze balkjes. Er kwam geen melding, want de
     * rejection ging nergens heen.
     *
     * En dat was niet eens het ergste. De berichtenbalk eronder rendert
     * onvoorwaardelijk, dus je kon vrolijk typen en verzenden in een draad
     * waarvan je niets zag — een bericht sturen zonder te weten wat er
     * boven staat, in een app waar dat het hele punt is.
     *
     * Nu drie standen in plaats van twee: laden, mislukt, geladen. Bij
     * "mislukt" staat er waarom, met een knop om het opnieuw te proberen,
     * en de balk laat je niet verzenden.
     */
    // Wat al in het geheugen staat meteen tonen: de kop uit de chatlijst,
    // de draad uit de vorige keer. Het verse antwoord volgt.
    const cachedChats = qc.getQueryData<ChatWithMembers[]>(["chats", myUserId]);
    const cachedChat = cachedChats?.find((x) => x.id === id) ?? null;
    if (cachedChat) setChat(cachedChat);
    const hadThread = threadCache.has(id);
    // De ontvangers alvast ophalen, zodat het eerste bericht meteen weg kan.
    getChatRecipients(id).catch(() => {});

    (async () => {
      setLoadError(null);
      try {
        // De berichten wachten niet meer op de chatlijst. Die kostte vier
        // keer heen en weer naar de server (gesprekken, leden, ongelezen,
        // profielen) en de draad bleef grijs tot ook die binnen waren.
        const msgsP = withRetry(() => fetchMessages(id, myUserId));
        // Via de cache: dezelfde vraag als de `allChats`-query hierboven
        // die bij het openen ook vertrekt, dus die twee worden er één. Wel
        // altijd vers (staleTime 0): het ongelezen-aantal van vóór het
        // gelezen-merk hieronder bepaalt de scheidslijn.
        const chatsP = qc
          .fetchQuery({
            queryKey: ["chats", myUserId],
            queryFn: () => listMyChats(myUserId),
            staleTime: 0,
          })
          .catch(() => cachedChats ?? []);
        const msgs = await msgsP;
        if (cancelled) return;
        // Wat ik ophaal is bij mij aangekomen — ook zonder aandacht.
        markMessagesDelivered(msgs, myUserId);
        // Wat ik zelf net verstuurde en nog onderweg is, blijft staan.
        setMessages((prev) => [
          ...msgs,
          ...(prev ?? []).filter(
            (m) => m.id.startsWith("optimistic-") && !msgs.some((x) => x.id === m.id)
          ),
        ]);
        setHasMoreMessages(msgs.length === 50);

        const allChats = await chatsP;
        if (cancelled) return;
        const c = allChats.find((x) => x.id === id) ?? cachedChat;
        setChat(c);
        const unreadCount = c?.unread_count ?? 0;
        if (unreadCount > 0) {
          let left = unreadCount;
          let firstId: string | null = null;
          for (let i = msgs.length - 1; i >= 0 && left > 0; i--) {
            if (msgs[i].sender_id !== myUserId) {
              firstId = msgs[i].id;
              left--;
            }
          }
          setUnreadMark(firstId ? { id: firstId, count: unreadCount } : null);
        } else {
          setUnreadMark(null);
        }

        // Naast elkaar. De reacties en het gelezen-merk weten niets van
        // elkaar, en na elkaar wachten kostte een extra heen-en-weer
        // voordat het gesprek zijn emoji's had.
        // Zonder aandacht (geopend in een tab op de achtergrond) wacht het
        // gelezen-merk tot je kijkt; zie `flushRead`.
        const readNow = isAttentive();
        if (!readNow) pendingRead = true;
        const [rxs] = await Promise.all([
          listReactionsForMessages(msgs.map((m) => m.id)).catch(() => null),
          // Een mislukt gelezen-merk mag het gesprek niet tegenhouden: dan
          // klopt hoogstens de teller in de balk even niet.
          readNow ? markChatRead(id).catch(() => {}) : null,
        ]);
        if (!cancelled && rxs) setReactions(rxs);
        // Wie er nieuw bij kwam, krijgt hier ook jouw eerdere berichten
        // (0095) — één keer per gesprek per sessie.
        shareMyMessagesOnce(myUserId, id);
        // Gelezen: alleen de teller van dit gesprek op nul. De lijst is net
        // vers opgehaald, opnieuw ophalen leverde verder niets nieuws op.
        if (readNow) clearUnreadInCache(qc, myUserId, id);
      } catch (e: any) {
        if (cancelled) return;
        // Staat de draad van de vorige keer er al, dan liever die laten
        // staan met een melding dan hem vervangen door een foutscherm.
        if (hadThread) {
          toast.error("Het gesprek kon niet bijgewerkt worden.", {
            action: { label: "Opnieuw", onPress: () => setReloadKey((k) => k + 1) },
          });
        } else {
          setLoadError(e?.message ?? "Het gesprek kon niet geladen worden.");
        }
      }
    })();

    /**
     * Ophalen wat er gemist is.
     *
     * Het live-kanaal geeft alleen door wat er gebeurt terwijl het
     * verbonden is. Een telefoon die in slaap valt, een tab op de
     * achtergrond, een trein door een tunnel: de verbinding valt weg,
     * supabase-js legt hem later stilletjes opnieuw, maar wat er in de
     * tussentijd binnenkwam komt nooit langs. Het gesprek stond dan stil
     * tot je het opnieuw opende — "de chat laadt niet". Daarom halen we na
     * elke herverbinding en bij elke terugkeer naar de app op wat er sinds
     * het laatste bericht bijkwam.
     */
    let catchingUp = false;
    // Vanaf wanneer bewerkingen opgehaald moeten worden. Met marge: de klok
    // van dit toestel en die van de server lopen niet gelijk.
    const SYNC_MARGIN_MS = 5 * 60_000;
    let syncedAt = new Date(Date.now() - SYNC_MARGIN_MS).toISOString();
    const catchUp = async () => {
      if (cancelled || catchingUp) return;
      const current = messagesRef.current;
      if (!current) return; // het eerste laden loopt nog
      const last = [...current].reverse().find((m) => !m.id.startsWith("optimistic-"));
      catchingUp = true;
      try {
        const fresh = last
          ? await fetchMessagesSince(id, myUserId, last.created_at)
          : await fetchMessages(id, myUserId);
        // Wat er in de tussentijd aangepast of weggehaald werd, komt ook
        // niet meer langs het kanaal. Alleen de laatste 100: een id-lijst
        // moet in een URL passen, en ouder dan dat zie je zelden.
        const syncFrom = syncedAt;
        syncedAt = new Date(Date.now() - SYNC_MARGIN_MS).toISOString();
        const shownIds = current
          .filter((m) => !m.id.startsWith("optimistic-"))
          .slice(-100)
          .map((m) => m.id);
        const [stillThere, edited] = await Promise.all([
          fetchExistingMessageIds(id, shownIds).catch(() => null),
          fetchMessagesEditedSince(id, myUserId, syncFrom).catch(() => [] as DecryptedMessage[]),
        ]);
        if (cancelled) return;
        if (stillThere) {
          const gone = new Set(shownIds.filter((x) => !stillThere.has(x)));
          if (gone.size > 0) {
            setMessages((prev) => (prev ? prev.filter((m) => !gone.has(m.id)) : prev));
          }
        }
        if (edited.length > 0) setMessages((prev) => edited.reduce(mergeUpdated, prev));
        if (fresh.length === 0) return;
        markMessagesDelivered(fresh, myUserId);
        setMessages((prev) => fresh.reduce(mergeIncoming, prev));
        setTyping((prev) => stopTyping(prev, fresh.map((m) => m.sender_id)));
        if (fresh.some((m) => m.sender_id !== myUserId)) readIfAttentive();
      } catch {
        // Volgende herverbinding of terugkeer probeert het opnieuw.
      } finally {
        catchingUp = false;
      }
    };

    let subscribedOnce = false;
    const channel = subscribeToChatMessages(
      id,
      myUserId,
      (msg) => {
        // Het globale kanaal (`watchMyChatList`) meldt dit ook al; de
        // dubbele melding valt weg in `markChatDelivered`.
        markMessagesDelivered([msg], myUserId);
        setMessages((prev) => mergeIncoming(prev, msg));
        // Het bericht is er: "… is aan het typen" hoeft niet nog vijf
        // seconden te blijven staan.
        setTyping((prev) => stopTyping(prev, [msg.sender_id]));
        // Markeer gelezen, als je kijkt. De chatlijst telt een bericht in
        // een open gesprek dan niet als ongelezen (zie
        // `applyIncomingMessage`), dus hier valt in de cache hoogstens een
        // oude teller op nul te zetten — geen refetch, die het keyboard
        // wegduwt via een re-render hoger in de boom. Kijk je niet, dan telt
        // de lijst hem wél en zet `flushRead` hem bij terugkeer op nul.
        readIfAttentive();
      },
      (status) => {
        if (status !== "SUBSCRIBED") return;
        if (subscribedOnce) void catchUp();
        subscribedOnce = true;
      },
      {
        onUpdate: (msg) => setMessages((prev) => mergeUpdated(prev, msg)),
        onDelete: (messageId) =>
          setMessages((prev) =>
            prev && prev.some((m) => m.id === messageId)
              ? prev.filter((m) => m.id !== messageId)
              : prev
          ),
      }
    );

    // Terug naar de app (native actief, web zichtbaar én focus): één pad.
    // Eerst ophalen wat er gemist is — dat markeert zelf gelezen als er
    // iets nieuws bij zat — en daarna wat er nog openstond. `flushRead`
    // doet niets meer als `catchUp` het al deed, dus één gelezen-merk.
    const stopAttention = subscribeAttention((attentive) => {
      if (attentive) void catchUp().then(flushRead);
    });
    const onOnline = () => void catchUp();
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.addEventListener("online", onOnline);
    }

    const rChannel = subscribeToReactions(id, async (messageId) => {
      // Uit de ref en niet uit `messages`: zie messagesRef hierboven voor
      // waarom deze handler anders altijd op nul berichten uitkwam.
      const msgIds = (messagesRef.current ?? []).map((m) => m.id);
      if (msgIds.length === 0) return;
      // Een reactie in een ander gesprek (of op een bericht dat hier niet in
      // beeld staat) verandert niets aan wat je ziet.
      if (messageId && !msgIds.includes(messageId)) return;
      const rxs = await listReactionsForMessages(msgIds);
      setReactions(rxs);
    });

    // Read receipts: initieel laden + realtime updates
    fetchMemberLastRead(id)
      .then(({ read, delivered }) => {
        if (cancelled) return;
        setOtherMembersLastRead(read);
        setOtherMembersLastDelivered(delivered);
      })
      .catch(() => {});
    // Alleen een echte wijziging zet de state: elke rij-update (ook een
    // `hidden_at`) komt hier langs, en een nieuwe Map zou de hele draad
    // opnieuw laten renderen.
    const setIfChanged = (
      set: React.Dispatch<React.SetStateAction<Map<string, string>>>,
      userId: string,
      at: string | null
    ) => {
      if (!at) return;
      set((prev) => {
        if (prev.get(userId) === at) return prev;
        const next = new Map(prev);
        next.set(userId, at);
        return next;
      });
    };
    const readChannel = subscribeToChatMemberUpdates(
      id,
      (userId, at) => {
        setIfChanged(setOtherMembersLastRead, userId, at.read);
        setIfChanged(setOtherMembersLastDelivered, userId, at.delivered);
      },
      // Een lid erbij of eraf: vanaf het volgende bericht de nieuwe
      // ledenlijst, en mijn eerdere berichten ook voor de nieuwkomer.
      () => chatMembersChanged(myUserId, id)
    );

    // Berichten in ANDERE chats — zodat de back-button-badge live updatet
    // als er ergens een nieuw bericht binnenkomt terwijl ik hier zit. Het
    // (app)-layout draait niet mee als je hier via een link binnenkwam, dus
    // vragen we hier ook om de lijst bij te houden; `watchMyChatList` zorgt
    // dat het bij één kanaal blijft. `markChatOpen` houdt berichten in dít
    // gesprek buiten de ongelezen-teller — zolang je kijkt.
    const stopWatch = watchMyChatList(qc, myUserId);
    const closeChat = markChatOpen(id);

    return () => {
      cancelled = true;
      stopAttention();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
      }
      supabase.removeChannel(channel);
      supabase.removeChannel(rChannel);
      supabase.removeChannel(readChannel);
      stopWatch();
      closeChat();
    };
    // `reloadKey` hoort erbij: opnieuw proberen betekent ook opnieuw
    // abonneren — een kanaal dat opgezet werd terwijl het laden faalde
    // hoeft niet per se te leven.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, myUserId, reloadKey]);

  useEffect(() => {
    if (id && messages) rememberThread(id, messages);
  }, [id, messages]);

  // Vooraan = dit gesprek: geen push-banner voor berichten die je hier al
  // ziet binnenkomen, en een tik op een melding opent het niet nog eens
  // (lib/push.ts). Op focus en niet op mount: een gesprek onder in de stack
  // staat niet voor je.
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      return setOpenChat(String(id));
    }, [id])
  );

  // Kom je via "Bericht aan": de bijdrage boven het tekstveld, de cursor erin.
  useEffect(() => {
    if (!id) return;
    const r = neemBijdrage(String(id));
    setKlaarBijdrage(r);
    if (!r) return;
    const t = setTimeout(() => inputRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [id]);

  // Focus input zodra replyTo gezet wordt.
  // InteractionManager wacht tot alle animaties/transities klaar zijn
  // voordat hij focust — betrouwbaarder dan een vaste setTimeout op iOS.
  useEffect(() => {
    if (!replyTo) return;
    const task = InteractionManager.runAfterInteractions(() => {
      inputRef.current?.focus();
    });
    // Fallback voor het geval InteractionManager te laat is
    const t = setTimeout(() => inputRef.current?.focus(), 300);
    return () => { task.cancel(); clearTimeout(t); };
  }, [replyTo]);

  // Typing channel
  useEffect(() => {
    if (!myUserId || !id) return;
    const handle = subscribeToTyping(id, myUserId, (evt) => {
      setTyping((prev) => {
        const next = new Map(prev);
        next.set(evt.user_id, {
          name: evt.name,
          expiresAt: Date.now() + TYPING_EXPIRY_MS,
        });
        return next;
      });
    });
    typingSendRef.current = handle.sendTyping;
    const interval = setInterval(() => {
      setTyping((prev) => {
        if (prev.size === 0) return prev;
        const now = Date.now();
        let changed = false;
        const next = new Map(prev);
        for (const [k, v] of next) {
          if (v.expiresAt < now) {
            next.delete(k);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => {
      handle.unsubscribe();
      typingSendRef.current = null;
      clearInterval(interval);
    };
  }, [id, myUserId]);

  usePageTitle(chat && myUserId ? chatTitle(chat, myUserId) : null);

  /**
   * De laatste regel onthouden, zodat de chatlijst iets te zeggen heeft.
   *
   * Daar stond op élke rij "Direct · E2E" — een typeaanduiding, en juist die
   * regel is waarop je een lijst afzoekt. De server kan hem niet leveren
   * (die ziet ciphertext, en dat hoort zo), maar dit scherm heeft de tekst
   * al ontsleuteld staan. Zie lib/chat-preview.ts voor wat er wél en niet
   * bewaard wordt.
   */
  useEffect(() => {
    if (!id || !messages || messages.length === 0) return;
    const last = messages[messages.length - 1];
    // Een bericht dat niet ontsleutelde levert geen regel op: dan liever
    // het aantal dan een leeg streepje.
    const line = previewLine(last);
    if (!line) return;
    const fromMe = last.sender_id === myUserId;
    void rememberChatPreview(id, {
      text: line,
      fromMe,
      sender: fromMe
        ? null
        : (() => {
            const m = chat?.members.find((x) => x.id === last.sender_id);
            return m?.display_name ?? m?.username ?? null;
          })(),
      at: last.created_at,
    });
  }, [id, messages, myUserId, chat]);

  const title = useMemo(
    () => (chat && myUserId ? chatTitle(chat, myUserId) : "Chat"),
    [chat, myUserId]
  );

  // Bepaal het meest recente bericht van MIJ dat door alle andere leden gelezen is.
  // Toont ✓✓ Gelezen onder die bubble — alleen als er echt andere leden zijn.
  const readReceiptMessageId = useMemo(() => {
    if (!messages || !myUserId || !chat) return null;
    const otherIds = chat.members.filter((m) => m.id !== myUserId).map((m) => m.id);
    if (otherIds.length === 0) return null;
    // Loop van nieuwste naar oudste om het meest recente geval te vinden.
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.sender_id !== myUserId) continue;
      if (msg.id.startsWith("optimistic-")) continue;
      const allRead = otherIds.every((uid) => {
        const lastRead = otherMembersLastRead.get(uid);
        if (!lastRead) return false;
        return new Date(lastRead) >= new Date(msg.created_at);
      });
      if (allRead) return msg.id;
      // Als het nieuwste bericht van mij nog niet gelezen is, stop dan.
      break;
    }
    return null;
  }, [messages, myUserId, chat, otherMembersLastRead]);
  /**
   * De status staat alleen onder je eigen laatste bericht (HANDOFF): eerst
   * "verzenden…", dan "verzonden", dan "aangekomen" zodra het bij de ander
   * binnen is (de stap uit Telegram, op verzoek), en "gezien 22:48" met de
   * kleurstip van wie het las. Mislukt: rood "niet verzonden · opnieuw".
   */
  const myLastId = useMemo(() => {
    if (!messages) return null;
    for (let i = messages.length - 1; i >= 0; i--) if (messages[i].sender_id === myUserId) return messages[i].id;
    return null;
  }, [messages, myUserId]);
  const statusScheme = useScheme();
  const myLastStatus = useMemo((): BubbleStatus | null => {
    const m = messages?.find((x) => x.id === myLastId);
    if (!m) return null;
    if (failedMessages.has(m.id)) return { kind: "failed" };
    if (m.id.startsWith("optimistic-")) return { kind: "sending" };
    if (readReceiptMessageId === m.id) {
      // Wie het als laatste las, en wanneer. De kaart bevat ook je eigen
      // rij (fetchMemberLastRead haalt alle leden op): die overslaan, anders
      // stond er je eigen leestijd en kleurstip onder je eigen bericht.
      let reader: string | null = null;
      let at: string | null = null;
      for (const [uid, when] of otherMembersLastRead) {
        if (uid === myUserId) continue;
        if (when && (!at || when > at)) {
          at = when;
          reader = uid;
        }
      }
      return { kind: "seen", at: at ? hhmm(at) : undefined, dot: reader ? friendColor(hueFor(reader), statusScheme).fill : undefined };
    }
    // Aangekomen: dezelfde maat als "gezien" hierboven — bij alle andere
    // leden binnen, niet "bij 2 van de 5".
    const otherIds = chat?.members.filter((x) => x.id !== myUserId).map((x) => x.id) ?? [];
    if (
      otherIds.length > 0 &&
      otherIds.every((uid) => {
        const when = otherMembersLastDelivered.get(uid);
        return !!when && new Date(when) >= new Date(m.created_at);
      })
    ) {
      return { kind: "delivered" };
    }
    return { kind: "sent" };
  }, [messages, myLastId, failedMessages, readReceiptMessageId, otherMembersLastRead, otherMembersLastDelivered, chat, myUserId, statusScheme]);
  /** Tot waar alles van mij gelezen is: ✓✓ op alles tot en met dat bericht. */
  const readThroughAt = useMemo(
    () => (readReceiptMessageId ? messages?.find((m) => m.id === readReceiptMessageId)?.created_at ?? null : null),
    [messages, readReceiptMessageId]
  );

  function onDraftChange(text: string) {
    const converted = replaceEmoticons(text);
    setDraft(converted);
    if (converted.trim().length > 0) typingSendRef.current?.(myName);
    updateMentionState(converted);
    updateEmojiState(converted);
  }

  function updateEmojiState(text: string) {
    const results = emojiVoorstellen(text);
    setEmojiList(results.length > 0 ? results : null);
  }

  // Het bijschrift en de naam van een plek krijgen dezelfde `:`-voorstellen
  // als de schrijfbalk; afgeleid uit de tekst zelf, dus geen eigen state.
  const captionEmoji = emojiVoorstellen(pendingCaption);
  const placeEmoji = emojiVoorstellen(placeName);

  function applyEmoji(name: string, emoji: string) {
    const replaced = zetEmoji(draft, emoji);
    setDraft(replaced);
    setEmojiList(null);
  }

  function updateMentionState(text: string) {
    const match = text.match(/(?:^|\s)@([a-z0-9._]*)$/i);
    if (!match || !myUserId) { setMentionList(null); return; }
    const query = match[1].toLowerCase();

    // Chat-leden eerst, daarna vrienden — dedupliceer op username
    const chatCandidates = (chat?.members ?? [])
      .filter((m) => m.id !== myUserId)
      .map((m) => ({ display: m.display_name ?? m.username, username: m.username, avatarUrl: m.avatar_url ?? null }));

    const seen = new Set(chatCandidates.map((c) => c.username));
    const friendCandidates = allFriendCandidates.filter((c) => !seen.has(c.username));
    const all = [...chatCandidates, ...friendCandidates];

    const results = all
      .filter((c) => !query || c.username.startsWith(query) || c.display.toLowerCase().startsWith(query))
      .slice(0, 6);
    setMentionList(results.length > 0 ? results : null);
  }

  function applyMention(username: string) {
    const replaced = draft.replace(/(?:^|\s)@([a-z0-9._]*)$/i, (m) => {
      const leading = m.startsWith(" ") || m.startsWith("\n") || m.startsWith("\t") ? m[0] : "";
      return `${leading}@${username} `;
    });
    setDraft(replaced);
    setMentionList(null);
  }

  async function loadEarlierMessages() {
    if (!myUserId || !id || !messages || !hasMoreMessages || loadingEarlier) return;
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingEarlier(true);
    try {
      // Re-fetch bestaande pendingRekey-berichten: misschien is re-keying
      // ondertussen afgerond terwijl de gebruiker omhoog scrollde.
      const pendingIds = messages
        .filter((m) => m.pendingRekey)
        .map((m) => m.id);
      if (pendingIds.length > 0) {
        fetchMessagesByIds(pendingIds, myUserId)
          .then((refreshed) => {
            if (refreshed.length === 0) return;
            setMessages((prev) => {
              if (!prev) return prev;
              const byId = new Map(refreshed.map((m) => [m.id, m]));
              return prev.map((m) => byId.get(m.id) ?? m);
            });
          })
          .catch(() => {}); // fire-and-forget
      }

      const { messages: earlier, hasMore } = await fetchEarlierMessages(
        id,
        myUserId,
        oldest.created_at
      );
      setHasMoreMessages(hasMore);
      if (earlier.length > 0) {
        setMessages((prev) => (prev ? [...earlier, ...prev] : earlier));
      }
    } catch {
      toast.error("Oudere berichten konden niet opgehaald worden.", {
        action: { label: "Opnieuw", onPress: () => loadEarlierMessages() },
      });
    } finally {
      setLoadingEarlier(false);
    }
  }

  async function onSend() {
    if (!myUserId || !id) return;
    // Niet verzenden in een draad die je niet ziet. De balk rendert
    // onvoorwaardelijk, dus zonder deze regel kon je een bericht in een
    // gesprek gooien waarvan het laden mislukt was — en in een app waar de
    // context van wat erboven staat het hele punt is, is dat blind schieten.
    if (loadError) return;
    const text = draft.trim();
    if (!text) return;

    // Lichte tik bij verzenden (HANDOFF §Algemeen) — iOS én Android.
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }

    // Optimistic bericht — toont meteen in de bubble, met "pending" flag.
    // Zodra de echte rij via realtime binnenkomt, vervangen we de optimistic
    // rij door de server-row. Als de send faalt, markeren we als 'failed'.
    const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const optimistic: DecryptedMessage = {
      id: tempId,
      chat_id: id,
      sender_id: myUserId,
      content: { text },
      created_at: nowIso,
    };
    setMessages((prev) => (prev ? [...prev, optimistic] : [optimistic]));
    setDraft("");
    setMentionList(null);

    const currentReply = replyTo;
    setReplyTo(null);
    const currentPost = klaarBijdrage;
    setKlaarBijdrage(null);
    setShowEmojiPicker(false);
    // Patch de optimistic rij met de reply (en de bijdrage) zodat ze meteen zichtbaar zijn
    if (currentReply || currentPost) {
      setMessages((prev) =>
        prev
          ? prev.map((m) =>
              m.id === tempId
                ? { ...m, content: { text, ...(currentReply ? { reply: currentReply } : null), ...(currentPost ? { postRef: currentPost } : null) } }
                : m
            )
          : prev
      );
    }

    try {
      const real = await sendMessage({ chatId: id, senderId: myUserId, text, reply: currentReply ?? undefined, postRef: currentPost ?? undefined });
      // Vervang optimistic met de echte id (tenzij realtime ons al voor was).
      setMessages((prev) => {
        if (!prev) return prev;
        if (prev.some((m) => m.id === real.id)) {
          return prev.filter((m) => m.id !== tempId);
        }
        return prev.map((m) =>
          m.id === tempId ? { ...m, id: real.id, created_at: real.created_at } : m
        );
      });
    } catch (e: any) {
      console.warn("sendMessage", e?.message ?? e);
      setFailedMessages((prev) => new Set(prev).add(tempId));
    }
  }

  async function onDeleteMessage(messageId: string, stil = false) {
    try {
      await deleteMessage(messageId);
      setMessages((prev) => prev ? prev.filter((m) => m.id !== messageId) : prev);
      // Catalogus zegt het zelf al, met "Ongedaan maken" erbij.
      if (!stil) toast.show("Bericht verwijderd.");
    } catch {
      // De bubbel blijft staan; zonder dit was dat het enige signaal.
      toast.error("Het bericht kon niet verwijderd worden.", {
        action: { label: "Opnieuw", onPress: () => onDeleteMessage(messageId) },
      });
    }
  }

  /** Catalogus: na het wachten echt verwijderen, en dan niet meer verbergen (mislukt: dan staat hij er weer). */
  async function echtWeg(messageId: string) {
    await onDeleteMessage(messageId, true);
    setVerborgen((prev) => {
      const n = new Set(prev);
      n.delete(messageId);
      return n;
    });
  }

  function verwijderMetTerug(messageId: string) {
    const vorige = terugRef.current;
    if (vorige) {
      clearTimeout(vorige.klok);
      void echtWeg(vorige.id);
    }
    setVerborgen((prev) => new Set(prev).add(messageId));
    setTerugId(messageId);
    terugRef.current = {
      id: messageId,
      klok: setTimeout(() => {
        terugRef.current = null;
        setTerugId(null);
        void echtWeg(messageId);
      }, 5000),
    };
  }

  function maakOngedaan() {
    const t = terugRef.current;
    if (!t) return;
    clearTimeout(t.klok);
    terugRef.current = null;
    setTerugId(null);
    setVerborgen((prev) => {
      const n = new Set(prev);
      n.delete(t.id);
      return n;
    });
  }

  // Het gesprek verlaten terwijl er nog iets terug kon: dan gaat het nu weg.
  useEffect(
    () => () => {
      const t = terugRef.current;
      if (!t) return;
      clearTimeout(t.klok);
      terugRef.current = null;
      void deleteMessage(t.id).catch(() => {});
    },
    []
  );

  async function onConfirmEdit(messageId: string, newText: string) {
    if (!myUserId || !id) return;
    const trimmed = newText.trim();
    if (!trimmed) return;
    // De volledige inhoud meesturen: de server krijgt een nieuwe payload
    // in z'n geheel, en zonder dit verdween de bijlage/reply bij iedereen.
    const existing = messages?.find((m) => m.id === messageId)?.content;
    if (!existing) {
      toast.error("De bewerking kon niet bewaard worden.");
      return;
    }
    setEditingMessage(null);
    try {
      await editMessage(messageId, id, trimmed, myUserId, existing);
      // Lokaal meteen updaten zodat het niet wacht op realtime
      setMessages((prev) =>
        prev ? prev.map((m) =>
          m.id === messageId
            ? { ...m, content: { ...m.content, text: trimmed }, edited_at: new Date().toISOString() }
            : m
        ) : prev
      );
      // De nieuwe tekst staat al in de bubbel; een tik zegt dat hij bewaard is.
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      toast.error("De bewerking kon niet bewaard worden.", {
        action: {
          label: "Opnieuw",
          onPress: () => onConfirmEdit(messageId, trimmed),
        },
      });
    }
  }

  /**
   * "niet verzonden · opnieuw": dezelfde bubbel gaat opnieuw, op zijn plek
   * en met zijn citaat (HANDOFF "Schrijfbalk"). Tot okt 2026 ging de tekst
   * terug naar de schrijfbalk en verdween de bubbel.
   */
  async function retryFailedMessage(tempId: string) {
    const msg = messages?.find((m) => m.id === tempId);
    if ((!msg?.content?.text && !msg?.content?.place) || !id || !myUserId) return;
    setFailedMessages((p) => {
      const n = new Set(p);
      n.delete(tempId);
      return n;
    });
    try {
      const real = await sendMessage({ chatId: id, senderId: myUserId, text: msg.content.text, reply: msg.content.reply ?? undefined, place: msg.content.place });
      setMessages((prev) => {
        if (!prev) return prev;
        if (prev.some((m) => m.id === real.id)) return prev.filter((m) => m.id !== tempId);
        return prev.map((m) => (m.id === tempId ? { ...m, id: real.id, created_at: real.created_at } : m));
      });
    } catch (e: any) {
      console.warn("sendMessage (opnieuw)", e?.message ?? e);
      setFailedMessages((p) => new Set(p).add(tempId));
    }
  }

  // Op web: Enter verstuurt, Shift+Enter voegt een nieuwe regel in. Op native
  // gebeurt er niks bijzonders — daar is Enter altijd een nieuwe regel en
  // moet je op de send-knop tikken (zoals iMessage / WhatsApp).
  function onComposerKeyPress(e: any) {
    if (Platform.OS !== "web") return;
    const native = e?.nativeEvent ?? {};
    const key = native.key;
    const shift = native.shiftKey;

    // Tab: eerste suggestie overnemen (mention of emoji)
    if (key === "Tab") {
      e.preventDefault?.();
      if (emojiList && emojiList.length > 0) {
        applyEmoji(emojiList[0].name, emojiList[0].emoji);
        return;
      }
      if (mentionList && mentionList.length > 0) {
        applyMention(mentionList[0].username);
        return;
      }
    }

    if (key === "Enter" && !shift) {
      e.preventDefault?.();
      if (!sending && draft.trim().length > 0) {
        onSend();
      }
    }
  }

  /**
   * Eén bijlage versturen. Geeft terug óf het gelukt is.
   *
   * `silent` voor wie in een reeks zit: de toastwachtrij is één diep, dus
   * bij tien foto's verving elke mislukking de vorige melding en bleef er
   * uiteindelijk één regel over die over één bestand ging. De lus vertelt
   * het verhaal nu zelf, één keer, over alle tien.
   */
  async function onSendAttachment(args: {
    uri: string;
    mimeType: string;
    filename?: string;
    caption?: string;
    silent?: boolean;
  }): Promise<boolean> {
    if (!myUserId || !id) return false;
    setSending(true);
    setUploadProgress(0);
    try {
      setUploadProgress(10);
      const bytes = await uriToBytes(args.uri);
      setUploadProgress(30);
      const { ciphertext, key, nonce } = encryptFileBytes(bytes);
      setUploadProgress(50);
      const path = await uploadEncryptedAttachment({ chatId: id, ciphertext });
      setUploadProgress(85);
      const attachment = buildAttachmentInfo({
        path,
        key,
        nonce,
        mimeType: args.mimeType,
        size: bytes.byteLength,
        filename: args.filename,
        attachmentType: attachmentTypeFor(args.mimeType),
      });
      await sendMessage({
        chatId: id,
        senderId: myUserId,
        text: args.caption?.trim() || undefined,
        attachment,
      });
      setUploadProgress(100);
      // Het bericht zelf komt via realtime in de draad; een tik zegt dat hij weg is.
      if (!args.silent && Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      // Geen `setDraft("")`: het onderschrift komt uit het fotovenster
      // (`pendingCaption`), dus wat je in de balk aan het typen was blijft staan.
      return true;
    } catch (e: any) {
      // Was een `Alert.alert`: een OS-venster dat het gesprek blokkeert
      // voor iets waar je niets over hoeft te beslissen. De strook zegt
      // hetzelfde en laat je doortypen.
      if (!args.silent) {
        toast.error(e?.message ?? "De bijlage kon niet verstuurd worden.");
      } else {
        console.warn("attachment", e?.message ?? e);
      }
      return false;
    } finally {
      setSending(false);
      setUploadProgress(null);
    }
  }

  /**
   * Meerdere foto's als één bericht met een carrousel. Elke foto wordt
   * apart versleuteld en geüpload; pas als ze er allemaal staan gaat het
   * bericht weg — half verstuurd bestaat niet.
   */
  async function onSendAlbum(images: { uri: string; mimeType: string; filename?: string }[], caption: string): Promise<boolean> {
    if (!myUserId || !id) return false;
    setSending(true);
    try {
      const infos: AttachmentInfo[] = [];
      for (let i = 0; i < images.length; i++) {
        const bytes = await uriToBytes(images[i].uri);
        const { ciphertext, key, nonce } = encryptFileBytes(bytes);
        const path = await uploadEncryptedAttachment({ chatId: id, ciphertext });
        infos.push(
          buildAttachmentInfo({ path, key, nonce, mimeType: images[i].mimeType, size: bytes.byteLength, filename: images[i].filename, attachmentType: "image" }),
        );
        setBatchProgress({ done: i + 1, total: images.length });
      }
      await sendMessage({ chatId: id, senderId: myUserId, text: caption.trim() || undefined, attachment: infos[0], album: infos });
      // De balk-tekst blijft staan: het onderschrift kwam uit `pendingCaption`.
      return true;
    } catch (e: any) {
      toast.error(e?.message ?? "De foto's konden niet verstuurd worden.");
      return false;
    } finally {
      setSending(false);
      setBatchProgress(null);
    }
  }

  async function pickImage(kinds: ("images" | "videos")[] = ["images", "videos"]) {
    setAttachMenuOpen(false);
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kinds,
      quality: 0.85,
      allowsEditing: false,
      allowsMultipleSelection: true,
      selectionLimit: MAX_UPLOAD_BATCH,
    });
    if (result.canceled || !result.assets?.length) return;
    if (result.assets.length > MAX_UPLOAD_BATCH) toast.error(`Hooguit ${MAX_UPLOAD_BATCH} tegelijk.`);
    setPendingImages(await preparePickedAssets(result.assets.slice(0, MAX_UPLOAD_BATCH)));
    setPendingCaption("");
    setSelectedPendingIdx(0);
  }

  /**
   * Foto's en video's naar het gesprek slepen, of plakken (web). Ze komen in
   * hetzelfde voorbeeld als via + → Foto: je ziet ze, schrijft er iets bij en
   * verstuurt. Wat er al klaarstond blijft staan; samen hooguit vijftig.
   */
  const [slepen, setSlepen] = useState(false);
  // Het voorbeeld van foto's: op een breed scherm een venster in het midden,
  // op de telefoon het hele scherm.
  const { width: vensterB } = useWindowDimensions();
  const fotoVenster = vensterB >= 720;
  const addDroppedRef = useRef<(files: File[]) => void>(() => {});
  addDroppedRef.current = (files) => {
    const media = files.filter((f) => f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (!media.length) {
      if (files.length) toast.error("Alleen foto's en video's kunnen hierheen.");
      return;
    }
    if (sending) return;
    void (async () => {
      const prepared = await preparePickedAssets(
        media.slice(0, MAX_UPLOAD_BATCH).map(
          (f) =>
            ({
              uri: URL.createObjectURL(f),
              mimeType: f.type,
              fileName: f.name,
              type: f.type.startsWith("video/") ? "video" : "image",
              width: 0,
              height: 0,
            }) as ImagePicker.ImagePickerAsset,
        ),
      );
      setPendingImages((huidig) => {
        const samen = [...(huidig ?? []), ...prepared];
        if (samen.length > MAX_UPLOAD_BATCH) toast.error(`Hooguit ${MAX_UPLOAD_BATCH} tegelijk.`);
        return samen.slice(0, MAX_UPLOAD_BATCH);
      });
      setSelectedPendingIdx((i) => (pendingImages?.length ? i : 0));
    })();
  };
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    // dragenter en dragleave vuren bij elk kind opnieuw: tellen, zodat de
    // laag pas verdwijnt als de muis het venster echt verlaat.
    let diepte = 0;
    const heeftBestanden = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
    const enter = (e: DragEvent) => {
      if (!heeftBestanden(e)) return;
      diepte++;
      setSlepen(true);
    };
    const over = (e: DragEvent) => {
      if (!heeftBestanden(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
    };
    const leave = (e: DragEvent) => {
      if (!heeftBestanden(e)) return;
      diepte = Math.max(0, diepte - 1);
      if (!diepte) setSlepen(false);
    };
    const drop = (e: DragEvent) => {
      if (!heeftBestanden(e)) return;
      e.preventDefault();
      diepte = 0;
      setSlepen(false);
      addDroppedRef.current(Array.from(e.dataTransfer?.files ?? []));
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      e.preventDefault();
      addDroppedRef.current(files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, []);

  async function pickPlace() {
    setAttachMenuOpen(false);
    try {
      const p = await currentPlace();
      setPendingPlace(p);
      setPlaceName(p.label ?? "");
    } catch (e: any) {
      toast.error(e?.message ?? "Je locatie kon niet gelezen worden.");
    }
  }

  /** Een plek versturen: meteen zichtbaar, zoals een tekst (zie onSend). */
  async function sendPlace() {
    if (!pendingPlace || !id || !myUserId) return;
    const place: SharedPlace = { lat: pendingPlace.lat, lng: pendingPlace.lng, ...(placeName.trim() ? { label: placeName.trim() } : null) };
    setPendingPlace(null);
    setPlaceName("");
    const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: DecryptedMessage = { id: tempId, chat_id: id, sender_id: myUserId, content: { place }, created_at: new Date().toISOString() };
    setMessages((prev) => (prev ? [...prev, optimistic] : [optimistic]));
    try {
      const real = await sendMessage({ chatId: id, senderId: myUserId, place });
      setMessages((prev) => {
        if (!prev) return prev;
        if (prev.some((m) => m.id === real.id)) return prev.filter((m) => m.id !== tempId);
        return prev.map((m) => (m.id === tempId ? { ...m, id: real.id, created_at: real.created_at } : m));
      });
    } catch (e: any) {
      console.warn("sendMessage (plek)", e?.message ?? e);
      setFailedMessages((prev) => new Set(prev).add(tempId));
    }
  }

  /** Camera: een foto nemen en hem klaarzetten zoals een gekozen foto. */
  async function takePhoto() {
    setAttachMenuOpen(false);
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (result.canceled || !result.assets?.length) return;
    setPendingImages(await Promise.all(result.assets.map(preparePickedAsset)));
    setPendingCaption("");
    setSelectedPendingIdx(0);
  }

  async function pickFile() {
    setAttachMenuOpen(false);
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await onSendAttachment({
      uri: asset.uri,
      mimeType: asset.mimeType ?? "application/octet-stream",
      filename: asset.name,
    });
  }

  async function startRecording() {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordingRef.current = true;
      setRecording(true);
      setRecordingDuration(0);
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration((d) => d + 1);
      }, 1000);
    } catch {
      // Meestal een geweigerde microfoon. Zonder dit hield je de knop
      // ingedrukt en gebeurde er niets.
      toast.error("Opnemen lukte niet. Staat de microfoon aan voor deze app?");
    }
  }

  async function stopRecording(send: boolean) {
    if (!recordingRef.current) return;
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    recordingRef.current = false;
    setRecording(false);
    setRecordingDuration(0);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!send) return;
      const uri = recorder.uri;
      if (!uri) return;
      // HIGH_QUALITY schrijft op iOS én Android AAC in een .m4a. De browser
      // kiest zelf: Chrome webm, Safari mp4 — dus daar vragen we het de
      // blob, anders krijgt een Safari-opname het verkeerde etiket.
      let mimeType = "audio/m4a";
      let ext = "m4a";
      if (Platform.OS === "web") {
        const blobType = (await (await fetch(uri)).blob()).type;
        mimeType = blobType.startsWith("audio/") ? blobType.split(";")[0] : "audio/webm";
        ext = mimeType === "audio/mp4" ? "m4a" : mimeType.slice("audio/".length);
      }
      await onSendAttachment({
        uri,
        mimeType,
        filename: `voice-${Date.now()}.${ext}`,
      });
    } catch {
      toast.error("De spraakopname kon niet verstuurd worden.");
    }
  }

  async function onToggleReaction(messageId: string, emoji: string) {
    if (!myUserId) return;
    if (Platform.OS === "ios") {
      Haptics.selectionAsync().catch(() => {});
    }
    const mine = reactions.some(
      (r) => r.message_id === messageId && r.user_id === myUserId && r.emoji === emoji
    );
    // Meteen tonen: de reactie wachtte op de server én een herlading, dus
    // je tikte en zag een tel lang niets. Mislukt het, dan gaat hij terug.
    const before = reactions;
    setReactions((prev) =>
      mine
        ? prev.filter((r) => !(r.message_id === messageId && r.user_id === myUserId && r.emoji === emoji))
        : [...prev, { message_id: messageId, user_id: myUserId, emoji, created_at: new Date().toISOString() }]
    );
    try {
      if (mine) await removeReaction({ messageId, userId: myUserId, emoji });
      else await addReaction({ messageId, userId: myUserId, emoji });
      // Refetch reactions
      const rxs = await listReactionsForMessages((messages ?? []).map((m) => m.id));
      setReactions(rxs);
    } catch {
      setReactions(before);
      toast.error("De reactie kon niet bewaard worden.", {
        action: { label: "Opnieuw", onPress: () => onToggleReaction(messageId, emoji) },
      });
    }
  }

  /**
   * De reacties, één keer per bericht gegroepeerd in plaats van per render.
   *
   * Dit was een functie die de hele reactielijst filterde en groepeerde, en
   * `renderItem` riep hem aan voor élke rij. Bij tweehonderd berichten en
   * driehonderd reacties is dat zestigduizend vergelijkingen per render —
   * en er komt een render bij élke toetsaanslag in de balk eronder, want
   * `draft` staat in ditzelfde onderdeel. Zo wordt typen langzamer naarmate
   * het gesprek langer duurt, wat precies de verkeerde kant op is.
   *
   * Nu één doorloop over de reacties zodra die veranderen, en per rij een
   * opzoeking (in `renderItem`). Wat er niet in zit levert `EMPTY_REACTIONS` — dezelfde lege
   * array, zodat een bericht zonder reacties niet alsnog elke render een
   * nieuwe prop krijgt.
   */
  const reactionsByMessage = useMemo(() => {
    const grouped = new Map<string, ReactionRow[]>();
    for (const r of reactions) {
      const list = grouped.get(r.message_id);
      if (list) list.push(r);
      else grouped.set(r.message_id, [r]);
    }
    const out = new Map<string, GroupedReaction[]>();
    for (const [messageId, rows] of grouped) {
      out.set(messageId, groupReactions(rows, myUserId ?? ""));
    }
    return out;
  }, [reactions, myUserId]);

  /**
   * De draad omgekeerd, één keer per wijziging.
   *
   * `data={[...(messages ?? [])].reverse()}` bouwde een vérse array bij
   * elke render — dus ook bij elke toetsaanslag — en een `FlatList` die
   * een nieuwe `data`-referentie krijgt gaat opnieuw aan het rekenen.
   */
  /** De berichten in de draad: zonder wat net verwijderd is en nog terug kan (catalogus). */
  const draad = useMemo(
    () => (messages && verborgen.size > 0 ? messages.filter((m) => !verborgen.has(m.id)) : messages),
    [messages, verborgen]
  );
  const reversedMessages = useMemo(
    () => (draad ? [...draad].reverse() : EMPTY_MESSAGES),
    [draad]
  );

  const t2 = useT();
  const schemeNow = useScheme();
  const spec = useThemeSpec();
  /** De kleur van de ander (groepen zijn groen), voor de kopcel en het blad. */
  // Hertekent als je iemand een eigen kleur geeft (zie hueFor).
  useHueChoices();
  const partner =
    chat?.type === "group"
      ? friendColor("green", schemeNow)
      : friendColor(hueFor(chat?.members.find((m) => m.id !== myUserId)?.id), schemeNow);
  const partnerFill = chat ? partner.fill : null;
  /**
   * De regel onder de naam: "ACTIEF · 2 MIN GELEDEN" voor één persoon
   * (profiles.last_seen_at), het aantal leden voor een groep.
   */
  const lang = useLang();
  const headerStatus = useMemo(() => {
    if (!chat) return null;
    if (chat.type === "group") return `${chat.members.length} leden`;
    const other = chat.members.find((m) => m.id !== myUserId);
    if (!other?.last_seen_at) return null;
    const ms = Date.now() - new Date(other.last_seen_at).getTime();
    if (ms < 2 * 60_000) return "actief · nu";
    return `actief · ${relTime(other.last_seen_at, t2, lang)}${ms < 86_400_000 ? " geleden" : ""}`;
  }, [chat, myUserId, t2, lang]);
  /** De foto van de ander (of de groep) in de kop, over de initiaal heen. */
  const headerAvatarUrl = chat && myUserId ? chatAvatarUrl(chat, myUserId) : null;
  /** Start een videogesprek en meldt dat één keer in het gesprek. */
  async function startCall() {
    if (!id) return;
    // Overal in de app zelf: op web een iframe, native een WebView
    // (components/VideoCallModal). Vroeger ging native naar de browser.
    setCallOpen(true);
    if (!callSentRef.current && myUserId) {
      callSentRef.current = true;
      try {
        await sendMessage({ chatId: id, senderId: myUserId, call: { started: true } });
      } catch (e: any) {
        console.warn("sendCallMessage", e?.message ?? e);
      }
    }
  }
  const startCallRef = useRef(startCall);
  startCallRef.current = startCall;
  useEffect(() => onBel?.(() => void startCallRef.current()), [onBel]);
  /** Bijdragen waar dit gesprek over ging — de strook "VERMELD". */
  const mentioned = useMemo(() => {
    const seen = new Map<string, PostRef>();
    for (const m of messages ?? []) {
      const r = m.content?.postRef;
      if (r && !seen.has(r.id)) seen.set(r.id, r);
    }
    return Array.from(seen.values());
  }, [messages]);
  /** De knoppen in de balk onderaan: 44 in het vierkant, met kader. */
  // Eén doorlopende rij van 44 (prototype §05): de knoppen links zonder
  // rechterrand, zodat ze aan het invoerveld vastzitten en er geen dubbele
  // kaders ontstaan.
  /**
   * Modern kent geen vakjes: de invoer is één pil op papier, de knoppen
   * erin rond (desktop-modern-pages, "Schrijf aan …"). Magazine houdt de
   * gekaderde vakken naast elkaar.
   */
  const pill = spec.id === "modern";
  const catalogus = spec.layout === "catalogus";
  /** Catalogus op de telefoon: kop en schrijfbalk van glas zweven over de draad. */
  const zweef = catalogus && !embedded;
  const cat = useCat();
  /**
   * Magazine (de omslag): de vakjes met een haarlijn in plaats van inkt, het
   * veld alleen een lijn eronder met "Schrijf aan …" in cursief, en
   * verzenden als rood vlak.
   */
  const magBar = spec.id === "magazine";
  const aux = pill
    ? ({ ...AUX_BUTTON, borderRadius: 999 } as const)
    : ({ ...AUX_BUTTON, borderWidth: BORDER, borderRightWidth: 0, borderColor: magBar ? color("ink", "postRule") : line() } as const);
  /** De laatste knop sluit de rij af met een rand — behalve in de pil. */
  const auxEnd = pill ? aux : { ...aux, borderRightWidth: BORDER };

  /**
   * Wat een rij in de draad kan doen, met een vaste identiteit.
   *
   * De rijen zijn `memo` (zie `ThreadRow`), en een memo helpt alleen als de
   * props van de vorige render dezelfde zijn. Elke handeling hier gebruikt
   * state van dit onderdeel (`messages`, `chat`, …), dus een gewone
   * `useCallback` zou bij elke wijziging een nieuwe functie geven — en
   * dan weer elke bubbel hertekenen. De ref houdt de verse versie; het
   * object eronder blijft hetzelfde zolang het scherm open is.
   */
  const rowActionsRef = useRef<RowActions | null>(null);
  rowActionsRef.current = {
    retry: (messageId) => retryFailedMessage(messageId),
    toggleSelect: (messageId) => setSelectedMsgId((prev) => (prev === messageId ? null : messageId)),
    toggleReaction: (messageId, emoji) => {
      onToggleReaction(messageId, emoji);
      setSelectedMsgId(null);
    },
    reply: (info) => {
      setReplyTo(info);
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedMsgId(null);
    },
    copy: (text) => {
      Clipboard.setString(text);
      setSelectedMsgId(null);
      // Het klembord zie je niet; zonder dit wist je niet of het lukte.
      toast.show("Gekopieerd.");
    },
    edit: (messageId, text) => {
      setEditingMessage({ id: messageId, text });
      setSelectedMsgId(null);
    },
    remove: (messageId) => {
      // Catalogus: eerst weg uit de draad, met vijf seconden om het terug te halen.
      if (catalogus) verwijderMetTerug(messageId);
      else onDeleteMessage(messageId);
      setSelectedMsgId(null);
    },
    quotePress: (messageId) => {
      // De lijst staat omgekeerd: zoek de plek in wat hij echt toont.
      const invertedIdx = reversedMessages.findIndex((m) => m.id === messageId);
      if (invertedIdx !== -1) {
        listRef.current?.scrollToIndex({ index: invertedIdx, animated: true, viewPosition: 0.5 });
      }
    },
    reactionDetail: (emoji, userIds) => {
      const members = chat?.members ?? [];
      const names = userIds.map((uid) => {
        const m = members.find((x) => x.id === uid);
        if (uid === myUserId) return { name: "Jij", username: m?.username ?? null };
        return { name: m?.display_name ?? m?.username ?? "Onbekend", username: m?.username ?? null };
      });
      setReactionDetail({ emoji, names });
    },
    joinCall: (chatId) => {
      setCallOpen(true);
    },
  };
  const rowActions = useMemo<RowActions>(
    () => ({
      retry: (a) => rowActionsRef.current!.retry(a),
      toggleSelect: (a) => rowActionsRef.current!.toggleSelect(a),
      toggleReaction: (a, b) => rowActionsRef.current!.toggleReaction(a, b),
      reply: (a) => rowActionsRef.current!.reply(a),
      copy: (a) => rowActionsRef.current!.copy(a),
      edit: (a, b) => rowActionsRef.current!.edit(a, b),
      remove: (a) => rowActionsRef.current!.remove(a),
      quotePress: (a) => rowActionsRef.current!.quotePress(a),
      reactionDetail: (a, b) => rowActionsRef.current!.reactionDetail(a, b),
      joinCall: (a) => rowActionsRef.current!.joinCall(a),
    }),
    []
  );

  /**
   * Eén rij van de draad, als `useCallback` in plaats van een closure in de
   * JSX.
   *
   * Dit onderdeel rendert bij elke toetsaanslag (`draft`), bij elke
   * hoogtewijziging van de invoer, bij "… typt", elke seconde tijdens een
   * spraakopname, en bij scrollen (`showScrollDown`). De closure was dan
   * elke keer nieuw, en elke zichtbare bubbel tekende opnieuw — met zijn
   * gesture, zijn reacties en zijn bijlage. Nu rekent `renderItem` alleen
   * de kleine dingen uit (groepering, naam, status) en geeft die als
   * eenvoudige waarden aan `ThreadRow`, die `memo` is: een rij tekent pas
   * opnieuw als er voor díe rij iets veranderde.
   */
  const partnerAccent = partner.fill;
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<DecryptedMessage>) => {
      // data is reversed: index 0 = nieuwste bericht
      // "prev" (ouder) = index+1, "next" (nieuwer) = index-1
      const reversed = draad ?? [];
      const prev = index < reversed.length - 1 ? reversed[reversed.length - 2 - index] : null;
      const next = index > 0 ? reversed[reversed.length - index] : null;
      const isMine = item.sender_id === myUserId;
      // Een "run" is een opeenvolgende reeks berichten van dezelfde
      // afzender. We tonen de naam alleen op de eerste bubble van
      // de run en de avatar alleen op de laatste — net als Telegram.
      // Gesprek Voorbeeld: dezelfde afzender binnen twee minuten (en
      // op dezelfde dag) is één groep. De avatar staat bij het laatste
      // bericht van de groep, de tijd ná de groep.
      const together = (a?: DecryptedMessage | null, b?: DecryptedMessage | null) =>
        !!a && !!b && a.sender_id === b.sender_id &&
        new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString() &&
        Math.abs(new Date(b.created_at).getTime() - new Date(a.created_at).getTime()) < 2 * 60_000;
      // Datum-scheiding: toon wanneer dit bericht van een andere dag is dan het vorige (oudere)
      const showDateSep =
        !prev ||
        new Date(item.created_at).toDateString() !==
          new Date(prev.created_at).toDateString();
      const senderProfile = chat?.members.find((m) => m.id === item.sender_id);
      const isMyLast = item.id === myLastId;
      return (
        <ThreadRow
          item={item}
          isMine={isMine}
          isGroup={chat?.type === "group"}
          groupWithNext={together(item, next)}
          showSenderGap={!together(prev, item)}
          showDateSep={showDateSep}
          unreadCount={unreadMark?.id === item.id ? unreadMark.count : null}
          senderName={senderProfile?.display_name ?? senderProfile?.username ?? "Onbekend"}
          senderAvatarUrl={senderProfile?.avatar_url ?? null}
          senderUsername={senderProfile?.username ?? null}
          optimistic={item.id.startsWith("optimistic-")}
          failed={failedMessages.has(item.id)}
          read={!!readThroughAt && isMine && item.created_at <= readThroughAt}
          isMyLast={isMyLast}
          myLastStatus={isMyLast ? myLastStatus : null}
          reactions={reactionsByMessage.get(item.id) ?? EMPTY_REACTIONS}
          selected={selectedMsgId === item.id}
          accent={partnerAccent}
          // Desktop (desktop-*-pages): in modern de bubbel van een ander als
          // wit tegelvlak. Op de telefoon (en in magazine) het blad.
          tileFill={embedded && !isMine && spec.id === "modern"}
          actions={rowActions}
        />
      );
    },
    [
      draad,
      myUserId,
      chat,
      myLastId,
      myLastStatus,
      unreadMark,
      failedMessages,
      readThroughAt,
      reactionsByMessage,
      selectedMsgId,
      partnerAccent,
      embedded,
      spec.id,
      rowActions,
    ]
  );

  /**
   * Catalogus: lang drukken (of tikken op web) opent een blad van glas met
   * reacties en alleen de handelingen die bij dít bericht kunnen — dezelfde
   * voorwaarden als de balk onder de bubbel in de andere thema's.
   */
  const gekozenMsg = catalogus && selectedMsgId ? (messages ?? []).find((m) => m.id === selectedMsgId) ?? null : null;
  const catBerichtBlad = () => {
    const m = gekozenMsg;
    const live = !!m && !m.id.startsWith("optimistic-") && !failedMessages.has(m.id);
    const mijn = !!m && m.sender_id === myUserId;
    const lid = m ? chat?.members.find((x) => x.id === m.sender_id) : null;
    const naam = mijn ? "Jij" : (lid?.display_name ?? lid?.username ?? "Onbekend");
    const text = m?.content?.text;
    return (
      <BerichtBlad
        open={!!m && live}
        sluit={() => setSelectedMsgId(null)}
        kop={m ? `Bericht · ${mijn ? "jij" : naam} · ${hhmm(m.created_at)}` : "Bericht"}
        mijnReacties={m ? (reactionsByMessage.get(m.id) ?? EMPTY_REACTIONS).filter((r) => r.mine).map((r) => r.emoji) : []}
        alleEmoji={CHAT_EMOJIS}
        onReageer={(e) => m && rowActions.toggleReaction(m.id, e)}
        onAntwoord={
          m && live
            ? () =>
                rowActions.reply({
                  messageId: m.id,
                  senderName: naam,
                  previewText: text ? text.slice(0, 80) : m.content?.attachment ? `[${m.content.attachment.type}]` : "…",
                })
            : undefined
        }
        onKopieer={text ? () => rowActions.copy(text) : undefined}
        onBewerk={mijn && live && !!text && !m?.content?.poll_id && !m?.content?.call_plan_id ? () => rowActions.edit(m!.id, text) : undefined}
        onVerwijder={mijn && live ? () => rowActions.remove(m!.id) : undefined}
      />
    );
  };

  const onPressHeaderTitle = useCallback(() => {
    if (!chat || !myUserId) return;
    if (chat.type === "group") {
      router.push(`/group/${id}`);
      return;
    }
    const other = otherMember(chat, myUserId);
    if (other) openProfile(other.username);
  }, [chat, myUserId, id, router]);

  return (
    <LincinScreen tab="chats" counter={t2.scrThread} tint={partnerFill} full embedded={embedded} back="/(app)/chats" header={catalogus ? "none" : "default"}>
      {/* De navigatie van de app staat óók boven een gesprek. Zonder deze
          balk was de chat een doodlopende straat: op desktop verbergt de
          gesprekkenlijst links de terug-knop, en dan was er geen enkele
          weg terug naar de feed, events of je profiel. Zie DESIGN.md §5 —
          elk scherm draagt dezelfde kop.

          De kop draagt zijn eigen `chromeTag`, en alleen als hij de focus
          heeft. Hier stond er nóg een omheen: twee elementen met dezelfde
          naam tegelijk, waarop de browser de overgang afbreekt met
          "Unexpected duplicate view-transition-name". Zie AppChrome. */}

      {/* Op desktop drie kolommen: gesprekken links, dit gesprek in het
          midden, opties rechts. Onder 900px levert ChatWorkspace gewoon
          de middenkolom terug en verandert er niets aan dit scherm. */}
      <ChatWorkspace chatId={String(id)} myUserId={myUserId ?? ""} media={sharedMedia} compact={embedded}>
        {/*
            De kop van het gesprek staat op het paginavlak zelf en sluit af
            met één inktlijn.

            Hij had een eigen lichte band met daarin drie grijze vierkantjes
            — een tweede vlak bovenop het vlak, en knoppen die als vulling
            lazen terwijl het iconen zijn. Een kader betekent "hier hoort
            iets in"; bij een icoon is dat niet zo (DESIGN.md §4). Wat de
            vulling deed doet de lijn nu, en de knoppen dragen zichzelf op
            de maat die élke knop in de app heeft (CONTROL_H).
        */}
        {/* De kop van v2 (README §05): één kader van 48 — de naam in serif,
            en rechts een cel in de kleur van de ander met zijn initiaal.
            Bellen zit als smalle cel ertussen; de kleurcel opent de
            groepsinfo of het profiel.

            De cel `← Terug` stond hier tot 2.1 vooraan. Sinds 2.2 zit de
            terugknop in de kopregel (2.2 §5) en is deze rij alleen nog van
            de naam en de twee knoppen. Het aantal ongelezen berichten in
            ándere gesprekken stond op die cel; dat draagt nu de rode stip
            achter "Gesprekken" in de navigatie. */}
        {catalogus ? (
          /* Catalogus (ontwerp 07): pijl terug, het beeld van de ander, het
             kaartje (gesprek, sinds wanneer jullie lincs zijn, het slot) en
             ⋯ naar het profiel of de groepsinfo. */
          /* Op de telefoon een kop van glas die over de draad zweeft (ontwerp
             "Gesprek, licht"): elke knop een eigen vak, de berichten schuiven
             er wazig onderdoor. Eén persoon zonder foto: de initiaal op de
             plaatshouder. */
          <View style={embedded ? { display: "none" } : { position: "absolute", left: 0, right: 0, top: 0, zIndex: 4 }}>
            <CatKop
              glas
              links="terug"
              onLinks={() => safeBack(router, "/(app)/chats")}
              avatar={
                <Linc
                  maat={36}
                  letterMaat={13}
                  beeld={headerAvatarUrl}
                  kleur={chat?.type === "group" ? hueKleur("green") : null}
                  initiaal={(title || "?").slice(0, 1).toUpperCase()}
                />
              }
              regels={[
                { label: "Gesprek", waarde: title || "—" },
                chat?.type === "group" ? { label: "Leden", waarde: String(chat.members.length) } : { label: "Status", waarde: headerStatus ?? "—" },
                { label: "Slot", waarde: "versleuteld" },
              ]}
              onMidden={onPressHeaderTitle}
              middenLabel={chat?.type === "group" ? "Leden en details van de groep" : "Profiel"}
              rechts={
                <>
                  <Bel onPress={startCall} />
                  <Meer onPress={() => (chat?.type === "group" ? router.push(`/group/${id}`) : onPressHeaderTitle())} />
                </>
              }
            />
          </View>
        ) : spec.layout === "bento" ? (
          /* Modern (WIJZIGINGEN-2.2 §1): geen kader maar een tegel met de
             ronding van het raster, de naam in Archivo, en rechts twee ronde
             knoppen van 44 — bellen, en de ander zelf: zijn foto, of zijn
             initiaal op zijn kleur. */
          <View
            style={{
              marginTop: 8,
              marginHorizontal: RASTER.seam,
              minHeight: 56,
              paddingLeft: 18,
              paddingRight: 6,
              paddingVertical: 6,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              borderRadius: RASTER.tileRadius,
              backgroundColor: color("tile", "tileFill"),
              display: embedded ? "none" : "flex",
            }}
          >
            {otherUnread > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${otherUnread} ${t2.newMsgs}`}
                onPress={() => router.push("/chats")}
                style={{ minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: color("red") }}
              >
                <Text style={[sans(600), { fontSize: 12, lineHeight: 15, color: creamOnDark.DEFAULT }]}>
                  {otherUnread > 99 ? "99+" : otherUnread}
                </Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="link" accessibilityLabel={chat?.type === "group" ? "Groepsinfo openen" : `Profiel van ${title}`} onPress={onPressHeaderTitle} hitSlop={4} style={{ flex: 1, minWidth: 0, justifyContent: "center" }}>
              <Text numberOfLines={1} style={[sans(500), { fontSize: 19, lineHeight: 23, letterSpacing: -0.4, color: color("ink") }]}>
                {title}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Videogesprek starten"
              onPress={startCall}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: color("paper2"), opacity: pressed ? 0.8 : 1 })}
            >
              <Ionicons name="videocam-outline" color={color("ink")} size={18} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={chat?.type === "group" ? "Groepsinfo openen" : "Profiel"}
              onPress={() => (chat?.type === "group" ? router.push(`/group/${id}`) : onPressHeaderTitle())}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: partner.fill, opacity: pressed ? 0.8 : 1 })}
            >
              <Text style={[sans(500), { fontSize: 16, lineHeight: 19, color: partner.ink }]}>
                {(title || "?").slice(0, 1).toUpperCase()}
              </Text>
              <AvatarPhoto url={headerAvatarUrl} size={44} />
            </Pressable>
          </View>
        ) : (
          // Magazine (Gesprek Voorbeeld): een rij van 56 onder een lijn van 2
          // inkt, met een rug van 5 in de kleur van de ander — avatar 32, de
          // naam in serif, "ACTIEF · 2 MIN GELEDEN", en rechts PROFIEL.
          <View
            style={{
              marginTop: 8,
              minHeight: 56,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingLeft: 18,
              borderTopWidth: 2,
              borderTopColor: color("ink"),
              borderBottomWidth: 1,
              borderBottomColor: color("ink", "postRule"),
              borderLeftWidth: 5,
              borderLeftColor: partner.fill,
              backgroundColor: color("paper"),
              display: embedded ? "none" : "flex",
            }}
          >
            {otherUnread > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${otherUnread} ${t2.newMsgs}`}
                onPress={() => router.push("/chats")}
                style={{ minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: color("red") }}
              >
                <Text style={[sans(700), { fontSize: 11, lineHeight: 14, color: "#F7F4EE" }]}>{otherUnread > 99 ? "99+" : otherUnread}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={chat?.type === "group" ? "Groepsinfo openen" : "Profiel"}
              onPress={() => (chat?.type === "group" ? router.push(`/group/${id}`) : onPressHeaderTitle())}
              style={{ width: 32, height: 32, borderRadius: chat?.type === "group" ? 0 : 16, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: partner.fill }}
            >
              <Text style={[sans(700), { fontSize: 13, lineHeight: 16, color: partner.ink }]}>{(title || "?").slice(0, 1).toUpperCase()}</Text>
              <AvatarPhoto url={headerAvatarUrl} size={32} />
            </Pressable>
            <Pressable accessibilityRole="link" accessibilityLabel={chat?.type === "group" ? "Groepsinfo openen" : `Profiel van ${title}`} onPress={onPressHeaderTitle} hitSlop={4} style={{ flex: 1, minWidth: 0, justifyContent: "center", gap: 2 }}>
              <Text numberOfLines={1} style={[serif(), { fontSize: 21, lineHeight: 24, color: color("ink") }]}>
                {title}
              </Text>
              {headerStatus ? (
                <Text numberOfLines={1} style={[sans(500), { fontSize: 10, lineHeight: 13, letterSpacing: 1, textTransform: "uppercase", color: color("ink", "inkDim") }]}>
                  {headerStatus}
                </Text>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Videogesprek starten"
              onPress={startCall}
              style={{ width: 44, alignSelf: "stretch", alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="videocam-outline" color={color("ink")} size={18} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => (chat?.type === "group" ? router.push(`/group/${id}`) : onPressHeaderTitle())}
              style={{ alignSelf: "stretch", paddingHorizontal: 16, justifyContent: "center", borderLeftWidth: 1, borderLeftColor: color("ink", "postRule") }}
            >
              <Text style={[sans(700), { fontSize: 10, lineHeight: 13, letterSpacing: 1.2, textTransform: "uppercase", color: color("ink") }]}>
                {chat?.type === "group" ? "Groep" : "Profiel"}
              </Text>
            </Pressable>
          </View>
        )}

        {mentioned.length > 0 && embedded ? (
          // Desktop (Lincin Desktop.dc.html, GESPREKKEN): de strook ligt
          // horizontaal met "VERMELD" ervoor en kaartjes van 130×52.
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, marginTop: 14, marginHorizontal: 24, borderWidth: BORDER, borderColor: line(), backgroundColor: color("paper2") }}
            contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 12, alignItems: "center", gap: 12 }}
          >
            <Text style={[lincinType.tiny, { letterSpacing: 0.9, color: color("ink", "inkDim") }]}>{t2.mentioned}</Text>
            {mentioned.map((ref) => (
              <Pressable
                key={ref.id}
                accessibilityRole="button"
                accessibilityLabel={ref.title}
                onPress={() => router.push(`/post/${ref.id}` as never)}
                style={{
                  width: 130,
                  height: 52,
                  backgroundColor: partner.fill,
                  borderWidth: 1,
                  borderColor: line(),
                  paddingVertical: 6,
                  paddingHorizontal: 8,
                  justifyContent: "space-between",
                }}
              >
                <Text style={[lincinType.tiny, { color: partner.ink, fontSize: 8, lineHeight: 10 }]} numberOfLines={1}>
                  {t2.post}
                </Text>
                <Head variant="mini" color={partner.ink} numberOfLines={2} style={{ lineHeight: 11.5 }}>
                  {ref.title}
                </Head>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {/* De strook "VERMELD": de bijdragen waar dit gesprek over ging.
            In modern volgt hij het rastermodel (2.2 §5): geen kader, het
            label horizontaal in mono, en kaartjes van 130 × 60 met een
            ronding van 14 en geen kleurrug. In magazine blijft hij
            zoals hij was — een kader met een gedraaid label en kaartjes van
            96 × 56. */}
        {mentioned.length > 0 && !embedded && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={
              spec.layout === "bento"
                ? { flexGrow: 0, marginTop: 8, marginHorizontal: 6 }
                : // Catalogus: onder de zwevende kop, niet erachter.
                  { flexGrow: 0, marginTop: catalogus ? KOP_ZWEEF + 8 : 8, marginHorizontal: 18, borderWidth: BORDER, borderColor: line(), backgroundColor: color("paper2") }
            }
            contentContainerStyle={
              spec.layout === "bento"
                ? { paddingVertical: 4, alignItems: "center", gap: 6 }
                : { paddingVertical: 8, paddingHorizontal: 10, alignItems: "center", gap: 8 }
            }
          >
            {spec.layout === "bento" ? (
              <Text
                numberOfLines={1}
                style={[lincinType.tiny, { color: color("ink", "inkDim"), paddingRight: 6 }]}
              >
                {t2.mentioned}
              </Text>
            ) : (
              <View style={{ width: 14, height: 56, overflow: "hidden" }}>
                <View style={{ position: "absolute", width: 56, height: 14, left: -21, top: 21, transform: [{ rotate: "-90deg" }] }}>
                  <Text numberOfLines={1} style={[lincinType.tiny, { color: color("ink", "inkDim") }]}>
                    {t2.mentioned}
                  </Text>
                </View>
              </View>
            )}
            {mentioned.map((ref) => (
              <Pressable
                key={ref.id}
                accessibilityRole="button"
                accessibilityLabel={ref.title}
                onPress={() => router.push(`/post/${ref.id}` as never)}
                style={
                  spec.layout === "bento"
                    ? {
                        width: 130,
                        height: 60,
                        borderRadius: 14,
                        backgroundColor: partner.fill,
                        paddingVertical: 8,
                        paddingHorizontal: 10,
                        justifyContent: "space-between",
                      }
                    : {
                        width: 96,
                        height: 56,
                        backgroundColor: partner.fill,
                        borderWidth: BORDER,
                        borderColor: line(),
                        paddingVertical: 6,
                        paddingHorizontal: 8,
                        justifyContent: "space-between",
                      }
                }
              >
                <Text style={[lincinType.tiny, { color: partner.ink, fontSize: 8, lineHeight: 10 }]} numberOfLines={1}>
                  {t2.post}
                </Text>
                <Head variant="mini" color={partner.ink} numberOfLines={2}>
                  {ref.title}
                </Head>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
          keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
        >
          {loadError ? (
            /* Laden en mislukken lazen hier hetzelfde: twee grijze balkjes,
               voor altijd. Zie de laadhaak bovenaan. */
            <View className="flex-1 px-4 pt-4">
              <QueryError
                title="Dit gesprek kon niet geladen worden"
                error={loadError}
                onRetry={() => setReloadKey((k) => k + 1)}
              />
            </View>
          ) : messages === null ? (
            <View className="flex-1 px-4 pt-4 gap-3">
              <View className="self-start max-w-[60%]">
                <Skeleton
                  className="bg-paper-soft"
                  style={{ height: 38, width: 200 }}
                />
              </View>
              <View className="self-end max-w-[60%]">
                <Skeleton
                  className="bg-ink/40"
                  style={{ height: 38, width: 160 }}
                />
              </View>
            </View>
          ) : (
            <FlatList
              ref={listRef}
              data={reversedMessages}
              keyExtractor={(m) => m.id}
              inverted
              /**
                 * De draad krijgt een leesmaat.
                 *
                 * Op een breed scherm liep een bericht over de volle
                 * kolom: regels van honderdvijftig tekens, en een tijd
                 * die zo ver van de tekst stond dat je niet meer zag dat
                 * ze bij elkaar hoorden. Een gesprek is tekst, en tekst
                 * heeft een maat — dezelfde als elders in de app.
                 */
              contentContainerStyle={
                zweef
                  ? // Catalogus op de telefoon: de rijen dragen zelf hun marge van 12, 8 ertussen.
                    // De lijst staat omgekeerd: `paddingTop` ligt onderaan, onder de zwevende
                    // schrijfbalk; `paddingBottom` bovenaan, onder de kop van glas.
                    {
                      paddingTop: voetH + 10,
                      paddingBottom: (mentioned.length > 0 ? 0 : KOP_ZWEEF) + 10,
                      gap: 8,
                      width: "100%",
                      maxWidth: THREAD_WIDTH,
                      alignSelf: "center",
                    }
                  : embedded
                  ? // Desktop (model 3e): de draad over de hele kolom, 18/24
                    // rondom; de bubbels houden zelf hun leesmaat.
                    { paddingVertical: 18, paddingHorizontal: 24, gap: 10, width: "100%" }
                  : {
                      padding: space.lg,
                      paddingTop: 28,
                      gap: space.sm,
                      width: "100%",
                      maxWidth: THREAD_WIDTH,
                      alignSelf: "center",
                    }
              }
              keyboardShouldPersistTaps="handled"
              onScrollBeginDrag={() => setSelectedMsgId(null)}
              onScroll={(e) => {
                // Bij inverted is offset.y=0 = onderaan
                setShowScrollDown(e.nativeEvent.contentOffset.y > 120);
              }}
              scrollEventThrottle={100}
              onScrollToIndexFailed={({ index }) => {
                setTimeout(() => {
                  listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
                }, 300);
              }}
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              /**
               * Alleen op iOS. Deze lijst is `inverted`, en op Android draait
               * RN dat om met een spiegeling (scaleY: -1); samen met
               * `removeClippedSubviews` laat dat bekende lege vlakken achter
               * waar rijen hadden moeten staan. Op web doet het niets.
               */
              removeClippedSubviews={Platform.OS === "ios"}
              maxToRenderPerBatch={15}
              windowSize={8}
              initialNumToRender={20}
              onEndReached={loadEarlierMessages}
              onEndReachedThreshold={0.1}
              ListFooterComponent={
                <>
                  {/* Laad-indicator voor oudere berichten */}
                  {loadingEarlier && (
                    <View className="items-center py-3">
                      <ActivityIndicator color={feed.inkDim} size="small" />
                    </View>
                  )}
                  {/* Melding als alle geschiedenis geladen is */}
                  {!hasMoreMessages && messages.length > 0 && (
                    <View className="items-center py-2 mb-2">
                      <Text className="text-ink-muted text-xs">Begin van het gesprek</Text>
                    </View>
                  )}
                  {/* Banner: berichten worden nog opnieuw versleuteld (re-keying bezig) */}
                  {messages.some((m) => m.pendingRekey) && (
                    <View className="bg-paper-warm px-4 py-3 mb-3 flex-row items-start gap-3">
                      <ActivityIndicator size="small" color={feed.inkDim} style={{ marginTop: 1 }} />
                      <Text className="text-ink-soft text-xs leading-5 flex-1">
                        Oudere berichten worden op de achtergrond ontsleuteld voor je. Scroll omhoog om ze te laden.
                      </Text>
                    </View>
                  )}
                  {/* Banner: berichten permanent onleesbaar (auth-tag mismatch, ander device) */}
                  {messages.some((m) => m.content === null && !m.pendingRekey) && (
                    <View className="bg-paper-warm px-4 py-3 mb-3 flex-row items-start gap-3">
                      <Ionicons name="lock-closed" color={feed.inkDim} size={15} style={{ marginTop: 2 }} />
                      <Text className="text-ink-soft text-xs leading-5 flex-1">
                        Sommige berichten zijn versleuteld met de sleutel van een
                        ander apparaat en kunnen hier niet gelezen worden. Stuur
                        een nieuw bericht — dat werkt wel.
                      </Text>
                    </View>
                  )}
                </>
              }
              renderItem={renderItem}
              // Catalogus: wie typt staat onder het nieuwste bericht, in de draad zelf.
              ListHeaderComponent={
                catalogus && typing.size > 0 ? (
                  <Typt tekst={typingLabel(typing)} kleur={lincKleur(typing.keys().next().value ?? null)} />
                ) : null
              }
              ListEmptyComponent={
                <View className="py-16 items-center">
                  <View className="bg-paper-soft p-6 max-w-[280px]">
                    <Text className="text-ink font-semibold text-center mb-1">
                      Nog geen berichten
                    </Text>
                    <Text className="text-ink-soft text-sm text-center">
                      Stuur het eerste bericht hieronder. Alleen jullie kunnen het lezen.
                    </Text>
                  </View>
                </View>
              }
            />
          )}

          {typing.size > 0 && !catalogus && (
            <View style={{ paddingHorizontal: 18, paddingVertical: 4 }}>
              <Text style={[lincinType.asideSmall, { color: color("ink", "inkDim") }]}>
                {typingLabel(typing)}
              </Text>
            </View>
          )}

          {/* Emoji autocomplete (:naam → emoji); catalogus: in de schrijfbalk */}
          {emojiList && emojiList.length > 0 && !catalogus && (
            <EmojiStrook lijst={emojiList} onKies={applyEmoji} />
          )}

          {/* Mention autocomplete (catalogus: een blad van glas in de schrijfbalk, zie daar) */}
          {mentionList && mentionList.length > 0 && !catalogus && (
            <View className="px-3 pb-1">
              <View className="bg-paper overflow-hidden">
                {mentionList.map((m, i) => (
                  <Pressable
                    key={m.username}
                    onPress={() => applyMention(m.username)}
                    className={`flex-row items-center px-4 py-2.5 ${
                      i === mentionList.length - 1
                        ? ""
                        : "border-b border-line-paper/60"
                    }`}
                  >
                    <Avatar name={m.display} avatarUrl={m.avatarUrl} size="sm" />
                    <View className="flex-1 ml-3">
                      <Text className="text-ink font-semibold">{m.display}</Text>
                      <Text className="text-ink-muted text-xs">@{m.username}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Naar de eerste ongelezen, als die buiten beeld ligt (Telegram). */}
          {unreadMark && !unreadPillSeen && reversedMessages.findIndex((m) => m.id === unreadMark.id) >= 6 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const index = reversedMessages.findIndex((m) => m.id === unreadMark.id);
                if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.9 });
                setUnreadPillSeen(true);
              }}
              style={{
                position: "absolute",
                top: embedded ? 12 : 68,
                alignSelf: "center",
                zIndex: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 14,
                height: 34,
                borderRadius: 17,
                backgroundColor: color("red"),
                shadowColor: "#000",
                shadowOpacity: 0.25,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 4,
              }}
            >
              <Ionicons name="arrow-up" color={creamOnDark.DEFAULT} size={14} />
              <Text style={[sans(800), { fontSize: 13, lineHeight: 16, color: creamOnDark.DEFAULT }]}>
                {unreadMark.count} {unreadMark.count === 1 ? t2.newMsg : t2.newMsgs}
              </Text>
            </Pressable>
          ) : null}

          {/* Naar-beneden knop */}
          {showScrollDown && (
            <Pressable
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Naar het laatste bericht"
              onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
              style={{
                position: "absolute",
                bottom: zweef ? voetH + 12 : 90,
                right: 16,
                zIndex: 10,
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: feed.ink,
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#000",
                shadowOpacity: 0.3,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 4,
              }}
            >
              <Ionicons name="chevron-down" color={creamOnDark.DEFAULT} size={20} />
            </Pressable>
          )}

          {/* Composer */}
          {/*
              De berichtenbalk is dezelfde balk als bovenaan het scherm.

              Hij stond op `shell-soft` — het dónkere vlak dat volgens §2
              bínnen de balk hoort, niet de balk zelf — dus onderaan het
              scherm lag een tweede, paarsere zwart naast het zwart van de
              kop. De rollen zijn nu omgedraaid: `shell` is de balk, en wat
              erin zit (het tekstveld) draagt `shell-soft`.
          */}
          <View
            style={
              catalogus
                ? // Catalogus: de balk ligt over de onderkant van de draad (de draad houdt `voetH` vrij).
                  zweef
                  ? { marginTop: -voetH, zIndex: 3 }
                  : null
                : pill
                  ? { paddingBottom: 4 }
                  : { borderTopWidth: BORDER, borderTopColor: line(), backgroundColor: color("paper") }
            }
            onLayout={zweef ? (e) => {
              const h = Math.round(e.nativeEvent.layout.height);
              setVoetH((v) => (v === h ? v : h));
            } : undefined}
          >
            {catalogus && emojiList && emojiList.length > 0 ? <EmojiStrook lijst={emojiList} onKies={applyEmoji} /> : null}
            {/* De inhoud van de balk volgt dezelfde maat; het vlak eronder
                loopt wél door tot de rand, want dat is de bodem van het
                scherm en geen kolom. */}
            {/* Edit bar */}
            {editingMessage && (
              <EditBar
                text={editingMessage.text}
                onConfirm={(t) => onConfirmEdit(editingMessage.id, t)}
                onCancel={() => setEditingMessage(null)}
              />
            )}
            {/* De bijdrage die met dit bericht meegaat ("Bericht aan"). */}
            {klaarBijdrage && (
              <ComposerInset style={{ paddingTop: space.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ width: 3, alignSelf: "stretch", backgroundColor: color("ink") }} />
                  <View style={{ flex: 1, paddingVertical: 2 }}>
                    <Text style={[feedType.kicker, { color: color("ink", "inkDim"), letterSpacing: 0.55 }]} numberOfLines={1}>
                      OVER DEZE BIJDRAGE
                    </Text>
                    <Text style={[feedType.label, { color: color("ink"), marginTop: 3 }]} numberOfLines={1}>
                      {klaarBijdrage.title || klaarBijdrage.quote || "Bijdrage"}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Bijdrage niet vermelden"
                    onPress={() => setKlaarBijdrage(null)}
                    hitSlop={10}
                    style={({ pressed }) => ({ width: 30, height: 30, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
                  >
                    <Ionicons name="close" color={color("ink")} size={17} />
                  </Pressable>
                </View>
              </ComposerInset>
            )}
            {/* Catalogus: iemand noemen, een blad van glas boven de balk. */}
            {catalogus && mentionList && mentionList.length > 0 ? (
              <NoemLijst
                rijen={mentionList.map((m) => {
                  const lid = chat?.members.find((x) => x.username === m.username);
                  return { naam: m.display, gebruiker: m.username, beeld: m.avatarUrl, kleur: lid ? lincKleur(lid.id) : null };
                })}
                onKies={applyMention}
              />
            ) : null}
            {/* Catalogus: net verwijderd, nog terug te halen. */}
            {catalogus && terugId ? <VerwijderdBalk onOngedaan={maakOngedaan} /> : null}
            {/* Reply preview bar */}
            {replyTo && catalogus ? (
              <AntwoordBalk naam={replyTo.senderName} tekst={replyTo.previewText} onStop={() => setReplyTo(null)} />
            ) : null}
            {replyTo && !catalogus && (
              <ComposerInset style={{ paddingTop: space.md }}>
                {/* Zelfde citaatvorm als in de bubbel: rode kantlijn, geen
                    blauw. Deze balk staat op het donkere composer-vlak. */}
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View
                    style={{ width: 3, alignSelf: "stretch", backgroundColor: partner.fill }}
                  />
                  <View style={{ flex: 1, paddingVertical: 2 }}>
                    <Text
                      style={[feedType.kicker, { color: color("ink"), letterSpacing: 0.55 }]}
                      numberOfLines={1}
                    >
                      {replyTo.senderName.toUpperCase()}
                    </Text>
                    <Text
                      style={[feedType.label, { color: color("ink", "inkDim"), marginTop: 3 }]}
                      numberOfLines={1}
                    >
                      {replyTo.previewText}
                    </Text>
                  </View>
                  {/* Wegklikken is een bijzaak: een icoon, geen blok. Het
                      lichte vierkantje dat hier stond trok meer aandacht
                      dan het bericht waar het over ging. */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Antwoorden annuleren"
                    onPress={() => setReplyTo(null)}
                    hitSlop={10}
                    style={({ pressed }) => ({
                      width: 30,
                      height: 30,
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: pressed ? 0.5 : 1,
                    })}
                  >
                    <Ionicons name="close" color={color("ink")} size={17} />
                  </Pressable>
                </View>
              </ComposerInset>
            )}

            {/* Een plek, klaar om te delen: de naam aanpassen, of annuleren. */}
            {pendingPlace ? (
              <View style={{ borderTopWidth: 1, borderTopColor: color("ink"), backgroundColor: color("paper"), padding: 12, gap: 10 }}>
                <Place place={placeName.trim() || placeCoords(pendingPlace)} coords={placeCoords(pendingPlace)} height={96} hue={hueFor(myUserId)} />
                {placeEmoji.length > 0 && (
                  <EmojiStrook lijst={placeEmoji} onKies={(_, e) => setPlaceName((v) => zetEmoji(v, e))} />
                )}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <TextInput
                    value={placeName}
                    onChangeText={(t) => setPlaceName(replaceEmoticons(t))}
                    placeholder="Naam van de plek (mag leeg)"
                    placeholderTextColor={color("ink", "inkDim")}
                    style={[serif(), { flex: 1, minWidth: 0, fontSize: 17, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color("ink"), color: color("ink") }, Platform.OS === "web" ? ({ outlineWidth: 0 } as object) : null]}
                  />
                  <Pressable accessibilityRole="button" onPress={() => setPendingPlace(null)} hitSlop={8}>
                    <Text style={[sans(700), { fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: color("ink", "inkDim") }]}>Annuleer</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={sendPlace} style={{ height: 40, paddingHorizontal: 14, justifyContent: "center", backgroundColor: color("red") }}>
                    <Text style={[sans(700), { fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: "#F7F4EE" }]}>Deel plek</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {/* + Bijlage (Gesprek Voorbeeld 1d): één gelinieerde rij cellen
                boven de schrijfbalk in plaats van een lijst die opschuift. */}
            {attachMenuOpen ? (
              <AttachRow
                cells={[
                  { key: "foto", glyph: "▣", label: "Foto", onPress: () => pickImage(["images"]) },
                  { key: "video", glyph: "▶", label: "Video", onPress: () => pickImage(["videos"]) },
                  { key: "camera", glyph: "◉", label: "Camera", onPress: takePhoto },
                  { key: "plek", glyph: "⌖", label: "Plek", onPress: pickPlace },
                  { key: "bestand", glyph: "▤", label: "Bestand", onPress: pickFile },
                  { key: "poll", glyph: "☰", label: "Poll", onPress: () => { setAttachMenuOpen(false); router.push(`/poll-compose?chatId=${id}`); } },
                  { key: "call", glyph: "◷", label: "Call", onPress: () => { setAttachMenuOpen(false); router.push(`/call-plan-compose?chatId=${id}`); } },
                ]}
              />
            ) : null}

            {/* Emoji picker panel (catalogus: onder de balk, zie daar) */}
            {showEmojiPicker && !catalogus && (
              <View
                className="bg-paper-soft border-b border-line-paper"
                style={{ height: 200 }}
              >
                <ScrollView
                  contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", padding: 8 }}
                  showsVerticalScrollIndicator={false}
                >
                  {CHAT_EMOJIS.map((emoji) => (
                    <Pressable
                      key={emoji}
                      onPress={() => {
                        setDraft((d) => d + emoji);
                        inputRef.current?.focus();
                      }}
                      style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
                    >
                      <Text style={{ fontSize: 22 }}>{emoji}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {catalogus && !recording ? (
            /**
             * Catalogus: de schrijfbalk van glas (ontwerp "Gesprek, licht"):
             * + en ☺ als vakken van 48 × 64 (inkt zolang hun paneel open
             * staat), het veld zonder rand, en Stuur van 64 in de
             * accentkleur. Leeg staat daar de microfoon, voor een
             * spraakbericht. Het emojipaneel schuift eronder open.
             */
            <>
            <Schrijfbalk
              plusOpen={attachMenuOpen}
              onPlus={() => setAttachMenuOpen((v) => !v)}
              emojiOpen={showEmojiPicker}
              onEmoji={() => {
                setShowEmojiPicker((v) => !v);
                if (!showEmojiPicker) inputRef.current?.blur();
                else inputRef.current?.focus();
              }}
              kanSturen={!!draft.trim()}
              bezig={sending}
              onStuur={onSend}
              onSpraak={startRecording}
              uit={sending}
              veld={
                <TextInput
                  ref={inputRef}
                  value={draft}
                  onChangeText={onDraftChange}
                  onKeyPress={onComposerKeyPress}
                  onFocus={() => setShowEmojiPicker(false)}
                  onContentSizeChange={(e) => setInputH(e.nativeEvent.contentSize.height)}
                  accessibilityLabel="Schrijf een bericht"
                  placeholder={sending ? "Bezig met versturen…" : "Schrijf een bericht"}
                  placeholderTextColor={cat.tekstTweede}
                  multiline
                  numberOfLines={Platform.OS === "web" ? 1 : undefined}
                  editable={!sending}
                  style={{
                    ...catTekst(15),
                    lineHeight: 20,
                    paddingVertical: 0,
                    paddingHorizontal: 0,
                    color: cat.inkt,
                    height: Math.min(140, Math.max(20, inputH)),
                    ...(Platform.OS === "web" ? ({ outlineWidth: 0, outlineStyle: "none", resize: "none" } as object) : null),
                  }}
                />
              }
            />
            {showEmojiPicker ? (
              <EmojiPaneel
                emoji={CHAT_EMOJIS}
                onKies={(emoji) => {
                  setDraft((d) => d + emoji);
                }}
              />
            ) : null}
            </>
            ) : magBar && !recording ? (
            /**
             * De schrijfbalk van de omslag (Gesprek Voorbeeld): één balk van
             * 64 onder een lijn van 2 inkt — ☺ in een cel van 56, het veld
             * in serif, + in een cel van 56 (zwart zolang de bijlagerij open
             * staat), en rechts een cel van 64: rood met ↑ zodra er iets te
             * sturen is. Leeg staat daar de microfoon, voor een spraakbericht.
             */
            <View style={{ flexDirection: "row", alignItems: "stretch", minHeight: 64, borderTopWidth: 2, borderTopColor: color("ink"), backgroundColor: color("paper") }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Emoji"
                accessibilityState={{ expanded: showEmojiPicker }}
                onPress={() => {
                  setShowEmojiPicker((v) => !v);
                  if (!showEmojiPicker) inputRef.current?.blur();
                  else inputRef.current?.focus();
                }}
                style={({ pressed }) => [{ width: 56, alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderRightColor: color("ink", "postRule"), backgroundColor: showEmojiPicker ? color("ink") : "transparent" }, pressed && AUX_PRESSED]}
              >
                <Text style={{ fontSize: 18, lineHeight: 22, color: showEmojiPicker ? color("paper") : color("ink") }}>☺</Text>
              </Pressable>
              <TextInput
                ref={inputRef}
                value={draft}
                onChangeText={onDraftChange}
                onKeyPress={onComposerKeyPress}
                onFocus={() => setShowEmojiPicker(false)}
                onContentSizeChange={(e) => setInputH(e.nativeEvent.contentSize.height)}
                placeholder={sending ? "Bezig met versturen…" : `${t2.writeTo} ${title}…`}
                placeholderTextColor={color("ink", "inkDim")}
                multiline
                numberOfLines={Platform.OS === "web" ? 1 : undefined}
                editable={!sending}
                style={{
                  ...serif(draft.length === 0),
                  flex: 1,
                  minWidth: 0,
                  alignSelf: "center",
                  fontSize: 18,
                  lineHeight: 23,
                  color: color("ink"),
                  paddingVertical: 0,
                  paddingHorizontal: 16,
                  marginVertical: 20,
                  height: Math.min(115, Math.max(23, inputH)),
                  ...(Platform.OS === "web" ? ({ outlineWidth: 0, outlineStyle: "none", resize: "none" } as any) : {}),
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bijlage toevoegen"
                accessibilityState={{ expanded: attachMenuOpen }}
                onPress={() => setAttachMenuOpen((v) => !v)}
                disabled={sending}
                style={({ pressed }) => [{ width: 56, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderLeftColor: color("ink", "postRule"), backgroundColor: attachMenuOpen ? color("ink") : "transparent" }, pressed && AUX_PRESSED]}
              >
                <Text style={{ fontSize: 22, lineHeight: 26, color: attachMenuOpen ? color("paper") : color("ink") }}>+</Text>
              </Pressable>
              {draft.trim() || sending ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bericht versturen"
                  onPress={onSend}
                  disabled={sending || !draft.trim()}
                  style={({ pressed }) => [{ width: 64, alignItems: "center", justifyContent: "center", backgroundColor: sending ? color("ink", "pillSoft") : color("red") }, pressed && AUX_PRESSED]}
                >
                  <Text style={{ fontSize: 18, lineHeight: 22, color: "#F7F4EE" }}>↑</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Spraakbericht opnemen"
                  onPress={startRecording}
                  disabled={sending}
                  style={({ pressed }) => [{ width: 64, alignItems: "center", justifyContent: "center", backgroundColor: color("ink", "pillSoft") }, pressed && AUX_PRESSED]}
                >
                  <Ionicons name="mic-outline" color="#F7F4EE" size={22} />
                </Pressable>
              )}
            </View>
            ) : (
            <ComposerInset style={{ paddingVertical: space.md }}>
             <View
              style={[
                {
                  flexDirection: "row",
                  alignItems: "flex-end",
                  gap: 0,
                },
                pill ? { alignItems: "center", minHeight: 56, paddingHorizontal: 6, gap: 4, borderRadius: 28, backgroundColor: color("paper") } : null,
              ]}
             >
              {!recording && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bijlage toevoegen"
                  onPress={() => setAttachMenuOpen((v) => !v)}
                  disabled={sending}
                  // Geen eigen vlak: een bijna-zwart vierkant op een zwarte
                  // balk is een kader zonder werk. Het icoon draagt zichzelf.
                  style={({ pressed }) => [aux, pressed && AUX_PRESSED]}
                >
                  <Ionicons name="add" color={color("ink")} size={22} />
                </Pressable>
              )}
              {!recording && (
                <Pressable
                  onPress={() => {
                    setShowEmojiPicker((v) => !v);
                    if (!showEmojiPicker) inputRef.current?.blur();
                    else inputRef.current?.focus();
                  }}
                  style={({ pressed }) => [aux, pressed && AUX_PRESSED]}
                >
                  <Text style={{ fontSize: 18, lineHeight: 22, color: color("ink") }}>☺</Text>
                </Pressable>
              )}

              {/* Input area OR recording indicator */}
              {recording ? (
                <View
                  className="flex-1 flex-row items-center bg-red-950/30"
                  style={{ height: CONTROL_H, paddingHorizontal: space.md, gap: space.md }}
                >
                  {/* Pulsing red dot */}
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#EF4444" }} />
                  <Text className="text-red-400 font-semibold text-base flex-1">
                    {Math.floor(recordingDuration / 60)}:{String(recordingDuration % 60).padStart(2, "0")}
                  </Text>
                  {/* Cancel */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Opname weggooien"
                    onPress={() => stopRecording(false)}
                    hitSlop={8}
                    className="w-7 h-7 bg-red-900/40 items-center justify-center"
                  >
                    <Ionicons name="trash-outline" color="#EF4444" size={15} />
                  </Pressable>
                </View>
              ) : (
                <View
                  // Een wit blad op een zwarte balk was het lichtste vlak van
                  // het hele scherm, en dus het luidste. `shell-soft` is
                  // waar §2 een vlak bínnen de balk heen stuurt.
                  className="flex-1 max-h-32 justify-center"
                  style={
                    pill
                      ? { minHeight: CONTROL_H, paddingHorizontal: space.md }
                      : magBar
                        ? { minHeight: CONTROL_H, marginHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: color("ink") }
                        : { minHeight: CONTROL_H, paddingHorizontal: space.md, borderWidth: BORDER, borderRightWidth: 0, borderColor: line() }
                  }
                >
                  <TextInput
                    ref={inputRef}
                    value={draft}
                    onChangeText={onDraftChange}
                    onKeyPress={onComposerKeyPress}
                    onFocus={() => setShowEmojiPicker(false)}
                    placeholder={sending ? "Bezig met versturen…" : magBar ? `${t2.writeTo} ${title}…` : "Bericht…"}
                    placeholderTextColor={color("ink", "inkDim")}
                    multiline
                    editable={!sending}
                    // Tekst op een vlak dat in béide standen donker blijft is
                    // crème, nooit inkt — zie het kader in DESIGN.md §2.
                    className="text-ink text-base"
                    style={{
                      ...(magBar ? { ...sans(), fontSize: 16 } : null),
                      minHeight: 24,
                      paddingVertical: 0,
                      lineHeight: 20,
                      /**
                       * `outlineWidth: 0` alleen was niet genoeg: Chrome
                       * tekent zijn eigen focusring via `:focus-visible`, en
                       * die stond als felblauw kader om het veld — het
                       * onrustigste ding in de hele balk. `outlineStyle`
                       * zet hem echt uit.
                       */
                      ...(Platform.OS === "web"
                        ? ({ outlineWidth: 0, outlineStyle: "none" } as any)
                        : {}),
                    }}
                  />
                </View>
              )}

              {/* Send / mic / stop button */}
              {recording ? (
                // Recording is active → stop and send
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Opname versturen"
                  onPress={() => stopRecording(true)}
                  className="bg-red-500 active:bg-red-600"
                  style={aux}
                >
                  <Ionicons name="send" color="#fff" size={20} />
                </Pressable>
              ) : draft.trim() || sending ? (
                /**
                 * Verzenden is het enige felle in de balk, en alleen zolang
                 * er iets te verzenden valt. Dit was `bg-ink` — bijna zwart
                 * op een donkere balk, dus de belangrijkste knop was de
                 * onzichtbaarste.
                 *
                 * En in de oranje, niet in het rood: rood is hier het accent
                 * van de redactie — citaten, rubrieken, lijnwerk — en een
                 * knop die iets dóet hoort niet dezelfde kleur te hebben als
                 * een aanhalingsteken (DESIGN.md §2).
                 */
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bericht versturen"
                  onPress={onSend}
                  disabled={sending || !draft.trim()}
                  // Grijs tot er iets te sturen is, dan rood — in elk thema (HANDOFF "Schrijfbalk").
                  className={sending || !draft.trim() ? "bg-paper2" : "bg-flame"}
                  style={magBar ? { ...AUX_BUTTON, borderWidth: 0 } : auxEnd}
                >
                  <Ionicons
                    name="arrow-up"
                    color={sending || !draft.trim() ? color("ink", "inkDim") : "#FFFFFF"}
                    size={21}
                  />
                </Pressable>
              ) : (
                // Draft empty → mic. Tikken start; de rode knop verstuurt en
                // de prullenbak gooit weg — op elk platform hetzelfde, want
                // een opname die verdwijnt zodra je vinger glijdt verrast.
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Spraakbericht opnemen"
                  onPress={startRecording}
                  disabled={sending}
                  // Net als de twee knoppen links: het icoon draagt zichzelf
                  // op de balk. Zodra er iets te versturen valt neemt de
                  // oranje knop deze plek over — dán is er een vlak.
                  style={({ pressed }) => [auxEnd, pressed && AUX_PRESSED]}
                >
                  <Ionicons name="mic" color={color("ink")} size={21} />
                </Pressable>
              )}
             </View>
            </ComposerInset>
            )}
          </View>
        </KeyboardAvoidingView>

        {/* Multi-foto preview modal (Telegram-stijl) */}
        <Modal
          visible={!!pendingImages}
          transparent
          // Een vol zwart vlak: zacht laten verschijnen, niet als rolluik.
          animationType="fade"
          onRequestClose={() => {
            if (!sending) { setPendingImages(null); setPendingCaption(""); setSelectedPendingIdx(0); }
          }}
        >
          <View style={fotoVenster ? { flex: 1, backgroundColor: "rgba(10,9,8,0.82)", alignItems: "center", justifyContent: "center", padding: 32 } : { flex: 1 }}>
          <View style={fotoVenster ? { width: "100%", maxWidth: 760, height: "100%", maxHeight: 820, backgroundColor: "#000", overflow: "hidden" } : { flex: 1, backgroundColor: "#000" }}>
            {/* Sluit-knop + teller */}
            <SafeAreaView style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 8 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sluiten"
                onPress={() => { if (!sending) { setPendingImages(null); setPendingCaption(""); setSelectedPendingIdx(0); } }}
                hitSlop={12}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" }}
              >
                <Ionicons name="close" color="#fff" size={22} />
              </Pressable>
              {pendingImages && pendingImages.length > 1 && (
                <View style={{ marginLeft: 10, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>
                    {selectedPendingIdx + 1} / {pendingImages.length}
                  </Text>
                </View>
              )}
            </SafeAreaView>

            {/* Hoofdafbeelding */}
            {pendingImages && (
              <Image
                source={{ uri: pendingImages[selectedPendingIdx]?.uri }}
                style={{ flex: 1 }}
                contentFit="contain"
              />
            )}

            {/* Upload voortgang. Bij een reeks telt de balk de foto's, niet
                de stappen van één foto: anders liep hij vijftig keer vol. */}
            {batchProgress ? (
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, backgroundColor: "rgba(255,255,255,0.2)" }}>
                <View style={{ height: 3, width: `${Math.round((batchProgress.done / Math.max(1, batchProgress.total)) * 100)}%`, backgroundColor: flame }} />
              </View>
            ) : uploadProgress !== null && (
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, backgroundColor: "rgba(255,255,255,0.2)" }}>
                <View style={{ height: 3, width: `${uploadProgress}%`, backgroundColor: flame }} />
              </View>
            )}

            {/* Thumbnail strip (alleen bij meerdere foto's) */}
            {pendingImages && pendingImages.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 6, gap: 6 }}
                style={{ backgroundColor: "rgba(0,0,0,0.7)", maxHeight: 84 }}
              >
                {pendingImages.map((img, i) => (
                  <Pressable
                    key={i}
                    onPress={() => setSelectedPendingIdx(i)}
                    style={{
                      width: 64, height: 64, borderRadius: 8, overflow: "hidden",
                      borderWidth: 2,
                      borderColor: i === selectedPendingIdx ? flame : "transparent",
                    }}
                  >
                    <Image source={{ uri: img.uri }} style={{ width: 64, height: 64 }} contentFit="cover" />
                  </Pressable>
                ))}
              </ScrollView>
            )}

            {/* Caption + verstuur. Met een kopje erboven en een rand: het
                veld was een donkere pil op zwart, en las niet als iets waar
                je kon typen. */}
            <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <View style={{ backgroundColor: "#141210", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 8 }}>
              {/* Tijdens een reeks zegt het kopje waar je staat: "3 van 50". */}
              {batchProgress ? (
                <Text accessibilityLiveRegion="polite" style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase" }}>
                  Versturen… {batchProgress.done} van {batchProgress.total}
                </Text>
              ) : (
                <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600", letterSpacing: 1.2, textTransform: "uppercase" }}>
                  Schrijf er iets bij <Text style={{ fontWeight: "400", textTransform: "none", letterSpacing: 0 }}>(mag ook leeg)</Text>
                </Text>
              )}
              {captionEmoji.length > 0 && (
                <EmojiStrook lijst={captionEmoji} onKies={(_, e) => setPendingCaption((v) => zetEmoji(v, e))} />
              )}
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
                <TextInput
                  value={pendingCaption}
                  onChangeText={(t) => setPendingCaption(replaceEmoticons(t))}
                  placeholder={pendingImages && pendingImages.length > 1 ? "Wat wil je over deze foto's zeggen?" : "Wat wil je over deze foto zeggen?"}
                  placeholderTextColor="rgba(255,255,255,0.55)"
                  accessibilityLabel="Bijschrift"
                  autoFocus={fotoVenster}
                  multiline
                  maxLength={500}
                  editable={!sending}
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 16,
                    minHeight: 48,
                    maxHeight: 120,
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    backgroundColor: "rgba(255,255,255,0.1)",
                    borderWidth: 1,
                    borderColor: pendingCaption ? "#fff" : "rgba(255,255,255,0.45)",
                    ...(Platform.OS === "web" ? { outlineWidth: 0 } as any : {}),
                  }}
                />
                <Pressable
                  /**
                   * Tien foto's versturen, en waar je dan naar kijkt.
                   *
                   * Dit venster ging dicht vóór de lus begon —
                   * `setPendingImages(null)` als eerste regel. Daarmee
                   * verdween ook de voortgangsbalk die er twintig regels
                   * hoger in staat, dus de enige plek waar te zien was dat
                   * er iets gebeurde. Je stond terug in het gesprek terwijl
                   * er tien versleutelde uploads liepen, zonder één signaal.
                   *
                   * En mislukte er iets, dan gaf elke foto zijn eigen toast.
                   * De wachtrij is één diep: nummer zeven duwde nummer zes
                   * weg, en je hield één melding over die over één bestand
                   * ging terwijl er drie misgingen.
                   *
                   * Nu blijft het venster staan met "3 van 10", en aan het
                   * eind gebeurt er één van twee dingen: alles weg, of de
                   * mislukte foto's blijven staan zodat "verstuur" ze
                   * opnieuw probeert — precies degene die het nog niet
                   * gehaald hebben.
                   */
                  onPress={async () => {
                    if (!pendingImages?.length || sending) return;
                    const images = [...pendingImages];
                    const caption = pendingCaption;
                    const batch = images.length > 1;
                    // Alleen foto's: één bericht met een carrousel.
                    if (batch && images.every((im) => im.mimeType.startsWith("image/"))) {
                      setBatchProgress({ done: 0, total: images.length });
                      if (await onSendAlbum(images, caption)) {
                        setPendingImages(null);
                        setPendingCaption("");
                        setSelectedPendingIdx(0);
                        // Het venster gaat dicht en het album komt pas via
                        // realtime: de eindstand van "3 van 50" staat hier.
                        toast.show(`${plural(images.length, "foto", "foto's")} verstuurd.`);
                      }
                      return;
                    }
                    setBatchProgress(batch ? { done: 0, total: images.length } : null);
                    const failed: typeof images = [];
                    for (let i = 0; i < images.length; i++) {
                      const ok = await onSendAttachment({
                        uri: images[i].uri,
                        mimeType: images[i].mimeType,
                        filename: images[i].filename,
                        caption: i === images.length - 1 ? caption : undefined,
                        silent: batch,
                      });
                      if (!ok) failed.push(images[i]);
                      if (batch) setBatchProgress({ done: i + 1, total: images.length });
                    }
                    setBatchProgress(null);
                    if (failed.length === 0) {
                      setPendingImages(null);
                      setPendingCaption("");
                      setSelectedPendingIdx(0);
                      if (batch) toast.show(`${plural(images.length, "bestand", "bestanden")} verstuurd.`);
                      return;
                    }
                    setPendingImages(failed);
                    setSelectedPendingIdx(0);
                    toast.error(
                      `${images.length - failed.length} van ${images.length} verstuurd. ` +
                        `${plural(failed.length, "foto", "foto's")} staan nog klaar.`
                    );
                  }}
                  disabled={sending}
                  style={{
                    width: 44, height: 44, borderRadius: 22,
                    backgroundColor: sending ? "#3A3A3A" : flame,
                    alignItems: "center", justifyContent: "center",
                  }}
                >
                  {sending ? (
                    batchProgress ? (
                      <Text style={{ color: creamOnDark.DEFAULT, fontSize: 11, fontWeight: "700" }}>
                        {batchProgress.done}/{batchProgress.total}
                      </Text>
                    ) : (
                      <ActivityIndicator color={creamOnDark.DEFAULT} size="small" />
                    )
                  ) : (
                    <View style={{ alignItems: "center", justifyContent: "center" }}>
                      {pendingImages && pendingImages.length > 1 ? (
                        <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>
                          {pendingImages.length}
                        </Text>
                      ) : (
                        <Ionicons name="arrow-up" color="#fff" size={22} />
                      )}
                    </View>
                  )}
                </Pressable>
              </View>
              </View>
            </KeyboardAvoidingView>
          </View>
          </View>
        </Modal>


        {id && (
          <VideoCallModal
            chatId={id}
            visible={callOpen}
            onClose={() => setCallOpen(false)}
          />
        )}

        {/* Reactie-detail: wie heeft hierop gereageerd */}
        <Modal
          visible={!!reactionDetail}
          transparent
          animationType="fade"
          onRequestClose={() => setReactionDetail(null)}
        >
          <Pressable
            style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" }}
            onPress={() => setReactionDetail(null)}
          >
            <Pressable
              onPress={() => {}}
              className="bg-paper px-6 py-5 mx-8 w-72"
            >
              <Text style={{ fontSize: 40, textAlign: "center", marginBottom: 8 }}>
                {reactionDetail?.emoji}
              </Text>
              {reactionDetail?.names.map(({ name, username }, i) => (
                // Een naam opent het profiel van wie reageerde.
                <Pressable
                  key={i}
                  accessibilityRole="link"
                  accessibilityLabel={`Profiel van ${name}`}
                  disabled={!username}
                  onPress={() => {
                    if (!username) return;
                    setReactionDetail(null);
                    openProfile(username);
                  }}
                  className={`py-2.5 ${i < reactionDetail.names.length - 1 ? "border-b border-line-paper/60" : ""}`}
                >
                  <Text className="text-ink font-medium text-center">{name}</Text>
                </Pressable>
              ))}
            </Pressable>
          </Pressable>
        </Modal>
        {catalogus ? catBerichtBlad() : null}
        {slepen ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              zIndex: 50,
              margin: 12,
              borderWidth: 2,
              borderStyle: "dashed",
              borderColor: flameDeep,
              backgroundColor: "rgba(20,18,16,0.55)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "500" }}>Laat los om toe te voegen aan het gesprek</Text>
          </View>
        ) : null}
      </ChatWorkspace>
    </LincinScreen>
  );
}

/**
 * Vervang ASCII-emoticons door emoji zodra de gebruiker een spatie of
 * leesteken typt na de emoticon. Alleen aan het einde van het bericht
 * of vóór een spatie — zodat typen van bijv. ":-)" in een URL niet
 * per ongeluk omgezet wordt.
 */

function typingLabel(
  typing: Map<string, { name: string; expiresAt: number }>
): string {
  const names = Array.from(typing.values()).map((t) => t.name);
  if (names.length === 0) return "";
  // Gesprek Voorbeeld: "Noor typt…".
  if (names.length === 1) return `${names[0]} typt…`;
  if (names.length === 2) return `${names[0]} en ${names[1]} typen…`;
  return `${names[0]} en ${names.length - 1} anderen typen…`;
}

function formatChatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  // Gesprek Voorbeeld: "Gisteren", "Vandaag", anders de datum.
  if (sameDay(d, now)) return "Vandaag";
  if (sameDay(d, yesterday)) return "Gisteren";
  if (d.getFullYear() === now.getFullYear()) {
    return d.toLocaleDateString(NL, { day: "numeric", month: "long" });
  }
  return d.toLocaleDateString(NL, { day: "numeric", month: "long", year: "numeric" });
}

function EditBar({
  text,
  onConfirm,
  onCancel,
}: {
  text: string;
  onConfirm: (newText: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(text);
  // `:` geeft overal emoji-voorstellen, ook bij het aanpassen van een bericht.
  const emojiLijst = emojiVoorstellen(value);
  return (
    <ComposerInset style={{ paddingTop: space.md }}>
      {emojiLijst.length > 0 && (
        <EmojiStrook lijst={emojiLijst} onKies={(_, e) => setValue((v) => zetEmoji(v, e))} />
      )}
      {/* Dezelfde vorm als de antwoordbalk — kantlijn, tekst, twee stille
          iconen. Stond eerder op amber en groen: twee kleuren die nergens
          anders in de app voorkomen, op de plek waar het net rustig moest
          zijn. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View
          style={{ width: FEED_BORDER * 2, alignSelf: "stretch", backgroundColor: flame }}
        />
        <TextInput
          value={value}
          onChangeText={(t) => setValue(replaceEmoticons(t))}
          autoFocus
          multiline
          className="flex-1 text-base"
          style={{
            minHeight: 24,
            maxHeight: 80,
            paddingVertical: 6,
            color: creamOnDark.DEFAULT,
            ...(Platform.OS === "web"
              ? ({ outlineWidth: 0, outlineStyle: "none" } as any)
              : {}),
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bewerking bewaren"
          onPress={() => onConfirm(value)}
          hitSlop={10}
          style={({ pressed }) => ({
            width: 30,
            height: 30,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Ionicons name="checkmark" color={flame} size={20} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bewerking annuleren"
          onPress={onCancel}
          hitSlop={10}
          style={({ pressed }) => ({
            width: 30,
            height: 30,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Ionicons name="close" color={creamOnDark.muted} size={17} />
        </Pressable>
      </View>
    </ComposerInset>
  );
}


/**
 * De rij emoji-voorstellen boven een tekstveld (`:naam` → emoji).
 *
 * Eén vorm voor elk veld in het gesprek — de schrijfbalk, het aanpassen,
 * het bijschrift en de naam van een plek — zodat `:` overal hetzelfde doet.
 * De lijst komt van `emojiVoorstellen`, het invullen van `zetEmoji`.
 */
function EmojiStrook({
  lijst,
  onKies,
}: {
  lijst: { name: string; emoji: string }[];
  onKies: (name: string, emoji: string) => void;
}) {
  return (
    <View className="px-3 pb-1">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        contentContainerStyle={{ gap: 6, paddingVertical: 6 }}
      >
        {lijst.map(({ name, emoji }) => (
          <Pressable
            key={name}
            onPress={() => onKies(name, emoji)}
            className="bg-paper px-3 py-2 flex-row items-center gap-2"
          >
            <Text style={{ fontSize: 20 }}>{emoji}</Text>
            <Text className="text-ink-muted text-xs">:{name}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Wikkelt de bubbel in een gesture-herkenner, of laat hem met rust.
 *
 * `null` betekent hier echt niets mounten in plaats van een herkenner die
 * op niets reageert — dat scheelt een scroll-blokkade, zie de toelichting
 * bij de aanroep.
 */
function SwipeWrap({
  gesture,
  children,
}: {
  gesture: ReturnType<typeof Gesture.Pan> | null;
  children: React.ReactNode;
}) {
  if (!gesture) return <>{children}</>;
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}


/** Wat een rij in de draad kan doen; zie `rowActions` in ChatDetail. */
type RowActions = {
  retry: (messageId: string) => void;
  toggleSelect: (messageId: string) => void;
  toggleReaction: (messageId: string, emoji: string) => void;
  reply: (info: ReplyInfo) => void;
  copy: (text: string) => void;
  edit: (messageId: string, text: string) => void;
  remove: (messageId: string) => void;
  quotePress: (messageId: string) => void;
  reactionDetail: (emoji: string, userIds: string[]) => void;
  joinCall: (chatId: string) => void;
};

/**
 * Eén rij van de draad: de scheidingen erboven en het bericht zelf.
 *
 * `memo`, met alleen eenvoudige waarden en vaste functies als props — zie
 * `renderItem` in ChatDetail voor waarom. Het bericht zelf (`item`) houdt
 * zijn identiteit zolang het niet verandert: `mergeIncoming` en de
 * `.map`s die één bericht bijwerken laten de andere rijen staan.
 *
 * Het thema, de kleurkeuzes en de taal komen hier via hun eigen haken
 * binnen. Die hertekenden de rij eerst omdat de hele draad hertekende; nu
 * de rij dat niet meer doet, moet ze zelf luisteren — `color()` en `feed`
 * lezen op native de stand van het moment.
 */
const ThreadRow = memo(function ThreadRow({
  item,
  isMine,
  isGroup,
  groupWithNext,
  showSenderGap,
  showDateSep,
  unreadCount,
  senderName,
  senderAvatarUrl,
  senderUsername,
  optimistic,
  failed,
  read,
  isMyLast,
  myLastStatus,
  reactions,
  selected,
  accent,
  tileFill,
  actions,
}: {
  item: DecryptedMessage;
  isMine: boolean;
  isGroup: boolean;
  groupWithNext: boolean;
  showSenderGap: boolean;
  showDateSep: boolean;
  /** Het aantal nieuwe berichten, alleen op de rij waar de scheidslijn staat. */
  unreadCount: number | null;
  senderName: string;
  senderAvatarUrl: string | null;
  senderUsername: string | null;
  /** Nog onderweg (`optimistic-…`). */
  optimistic: boolean;
  failed: boolean;
  read: boolean;
  isMyLast: boolean;
  myLastStatus: BubbleStatus | null;
  reactions: GroupedReaction[];
  selected: boolean;
  accent: string;
  tileFill: boolean;
  actions: RowActions;
}) {
  const t2 = useT();
  const spec = useThemeSpec();
  useHueChoices();
  const showSenderHeader = isGroup && !isMine && showSenderGap;
  const showAvatar = !isMine && !groupWithNext;
  const live = !optimistic && !failed;

  // Vaste objecten en functies voor de bubbel, zodat ook die `memo` blijft
  // als alleen de scheiding erboven verandert.
  const fill = useMemo(
    () => (tileFill ? { fill: color("tile"), ink: color("ink") } : undefined),
    // spec: color() leest het thema van het moment, dus bij een wissel opnieuw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tileFill, spec.id, spec.dark]
  );
  const footer = useMemo(
    () =>
      isMyLast
        ? { time: groupWithNext ? null : hhmm(item.created_at), status: myLastStatus }
        : groupWithNext
          ? null
          : { time: hhmm(item.created_at), status: null },
    [isMyLast, groupWithNext, item.created_at, myLastStatus]
  );
  const handlers = useMemo(() => {
    const text = item.content?.text;
    return {
      onRetry: () => actions.retry(item.id),
      onLongPress: () => {
        if (!live) return;
        // Long-press = toon inline actie-toolbar (reply, reactie, kopieer, verwijder)
        if (Platform.OS !== "web") {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        }
        actions.toggleSelect(item.id);
      },
      onSelect: live ? () => actions.toggleSelect(item.id) : undefined,
      onToggleReaction: (emoji: string) => {
        if (live) actions.toggleReaction(item.id, emoji);
      },
      onReply: live
        ? () => {
            const name = isMine ? "Jij" : (senderName ?? "Onbekend");
            const preview = item.content?.text
              ? item.content.text.slice(0, 80)
              : item.content?.attachment
                ? `[${item.content.attachment.type}]`
                : "…";
            actions.reply({ messageId: item.id, senderName: name, previewText: preview });
          }
        : undefined,
      onCopy: text ? () => actions.copy(text) : undefined,
      /**
       * Bewerken was volledig gebouwd en nergens bereikbaar.
       *
       * `editMessage` in lib/api, `onConfirmEdit` hier, de
       * `EditBar` in de balk, "· bewerkt" achter de tijd, en
       * een `ReactionPickerModal` met een potloodregel erin —
       * alles compleet. Alleen werd die modal met geen
       * mogelijkheid geopend: `setReactionPicker` werd op zes
       * plekken aangeroepen en zes keer met `null`, en
       * `onMenuPress` stond hardgecodeerd op `undefined`.
       *
       * Wat er wél opengaat bij een tik is de inline balk
       * hieronder, en die had antwoorden, twee emoji's,
       * kopiëren en verwijderen — geen bewerken. Nu wel, op
       * dezelfde voorwaarde als de dode modal hem stelde:
       * je eigen bericht, en er moet tekst in zitten (een
       * foto valt niet te herschrijven).
       */
      // Poll en call-plan: de tekst is de vraag/titel van een kaart die
      // elders leeft — herschrijven zou alleen de chatregel wijzigen.
      onEdit:
        isMine && live && !!text && !item.content?.poll_id && !item.content?.call_plan_id
          ? () => actions.edit(item.id, text)
          : undefined,
      onDelete: isMine && live ? () => actions.remove(item.id) : undefined,
    };
  }, [item, isMine, live, senderName, actions]);

  /**
   * De dagscheiding: een lijn met een woord erin.
   *
   * Dit was een zwevend vlakje midden op de pagina — het enige
   * element in het gesprek dat nergens aan vastzat. Een
   * scheiding is een lijn (DESIGN.md §4), en het woord staat
   * erin zoals een rubriek in zijn band.
   */
  // Catalogus (ontwerp "Gesprek, licht"): de dag en de nieuwe berichten als
  // kaartjesregel van 28 in het midden, zonder lijnen.
  const catRij = spec.layout === "catalogus";
  const unreadSep =
    unreadCount !== null && catRij ? (
      <DagRegel accent tekst={`${unreadCount} ${unreadCount === 1 ? t2.newMsg : t2.newMsgs}`} />
    ) : unreadCount !== null ? (
      <View
        accessibilityRole="header"
        className="flex-row items-center"
        style={{ marginVertical: space.lg, gap: space.md }}
      >
        <View style={{ flex: 1, height: 2, backgroundColor: color("red") }} />
        <View style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: color("red") }}>
          <Text style={[sans(800), { fontSize: 12, lineHeight: 15, letterSpacing: 0.4, color: creamOnDark.DEFAULT }]}>
            {unreadCount} {(unreadCount === 1 ? t2.newMsg : t2.newMsgs).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, height: 2, backgroundColor: color("red") }} />
      </View>
    ) : null;
  const dateSepOnly = showDateSep && catRij ? (
    <DagRegel tekst={formatChatDate(item.created_at)} />
  ) : showDateSep ? (
    <View
      className="flex-row items-center"
      style={{ marginVertical: space.lg, gap: space.md }}
    >
      <View style={{ flex: 1, height: FEED_BORDER, backgroundColor: rule.soft }} />
      <Text style={[feedType.kicker, { color: feed.inkDim }]}>
        {formatChatDate(item.created_at).toUpperCase()}
      </Text>
      <View style={{ flex: 1, height: FEED_BORDER, backgroundColor: rule.soft }} />
    </View>
  ) : null;
  const dateSep =
    dateSepOnly || unreadSep ? (
      <>
        {dateSepOnly}
        {unreadSep}
      </>
    ) : null;

  // Systeemmelding — gecentreerde pill.
  if (item.content?.system) {
    return (
      <View>
        {dateSep}
        {/* Een systeemmelding is een terzijde, geen bericht:
            geen vlak eromheen, alleen kleine tekst midden op
            de pagina. */}
        <View
          className="flex-row items-center justify-center"
          style={{ marginVertical: space.md, gap: 6 }}
        >
          <Ionicons name="camera-outline" color={feed.inkDim} size={12} />
          <Text style={[feedType.label, { color: feed.inkDim }]}>
            {item.content.system.actorName} heeft de groepsfoto gewijzigd
          </Text>
        </View>
      </View>
    );
  }

  // Call-plan bericht — inline kaart met tijdsloten.
  if (item.content?.call_plan_id) {
    return (
      <View style={{ marginTop: showSenderGap ? 8 : 0 }}>
        {dateSep}
        <ChatCallPlanCard
          callPlanId={item.content.call_plan_id}
          senderName={senderName}
          isMine={isMine}
        />
      </View>
    );
  }

  // Poll bericht — inline stemkaart.
  if (item.content?.poll_id) {
    return (
      <View style={{ marginTop: showSenderGap ? 8 : 0 }}>
        {dateSep}
        <ChatPollCard
          pollId={item.content.poll_id}
          senderName={senderName}
          isMine={isMine}
        />
      </View>
    );
  }

  // Call-notificatie — gecentreerde kaart met "Deelnemen"-knop.
  if (item.content?.call?.started) {
    return (
      <View style={{ marginTop: 8 }}>
        <CallNotificationCard
          msg={item}
          isMine={isMine}
          senderName={senderName}
          onJoin={() => actions.joinCall(item.chat_id)}
        />
      </View>
    );
  }

  return (
    // Catalogus: de lijst zet 8 tussen de rijen; binnen een groep 4.
    <View style={{ marginTop: catRij ? (showSenderGap ? 0 : -4) : showSenderGap ? 8 : 0 }}>
      {dateSep}
      <MessageBubble
        msg={item}
        accent={accent}
        fill={fill}
        isMine={isMine}
        isGroup={isGroup}
        showSenderHeader={showSenderHeader}
        showAvatar={showAvatar}
        senderAvatarUrl={senderAvatarUrl}
        senderName={senderName}
        senderUsername={senderUsername}
        pending={optimistic && !failed}
        failed={failed}
        read={read}
        footer={footer}
        onRetry={handlers.onRetry}
        reactions={reactions}
        onLongPress={handlers.onLongPress}
        selected={selected}
        onSelect={handlers.onSelect}
        onToggleReaction={handlers.onToggleReaction}
        onReply={handlers.onReply}
        onCopy={handlers.onCopy}
        onEdit={handlers.onEdit}
        onDelete={handlers.onDelete}
        onReplyQuotePress={actions.quotePress}
        onReactionLongPress={actions.reactionDetail}
      />
    </View>
  );
});

/**
 * `memo`: zie `ThreadRow`. Alles wat hier binnenkomt is een eenvoudige
 * waarde, een vast object uit een `useMemo`, of een vaste functie.
 */
const MessageBubble = memo(function MessageBubble({
  msg,
  isMine,
  isGroup,
  showSenderHeader,
  showAvatar,
  senderName,
  senderAvatarUrl,
  senderUsername,
  pending,
  failed,
  onRetry,
  reactions,
  onLongPress,
  onToggleReaction,
  read,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  onReplyQuotePress,
  onReactionLongPress,
  selected,
  onSelect,
  accent,
  fill,
  footer,
}: {
  /**
   * Onder de bubbel: de tijd ná een groep, en onder je eigen laatste bericht
   * de status. `null` midden in een groep.
   */
  footer?: { time: string | null; status: BubbleStatus | null } | null;
  msg: DecryptedMessage;
  /** De kleur van de ander: de rand van een aangetikte bubbel, de kantlijn van een vermelding. */
  accent?: string;
  /** Het vlak van de bubbel en de inkt erop (desktop modern); anders het blad. */
  fill?: { fill: string; ink: string };
  isMine: boolean;
  isGroup?: boolean;
  showSenderHeader?: boolean;
  showAvatar?: boolean;
  senderName?: string;
  senderAvatarUrl?: string | null;
  /** Naam en avatar van de afzender openen zijn profiel. */
  senderUsername?: string | null;
  pending?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  reactions: GroupedReaction[];
  onLongPress: () => void;
  onToggleReaction: (emoji: string) => void;
  /** Gelezen door iedereen: ✓✓ in plaats van ✓ (Telegram). */
  read?: boolean;
  onReply?: () => void;
  onCopy?: () => void;
  /** Alleen bij een eigen bericht mét tekst; zie de aanroep in renderItem. */
  onEdit?: () => void;
  onDelete?: () => void;
  onReplyQuotePress?: (messageId: string) => void;
  onReactionLongPress?: (emoji: string, userIds: string[]) => void;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const t2 = useT();
  // Wie er reageerde, in woorden: "❤️ Jij en Noor" onder de chips, en de
  // namen bij hover (web). Een telling alleen zegt niet wie.
  const who = useReactionWho(reactions);
  const content = msg.content;
  const hasAttachment = !!content?.attachment;
  const hasText = !!content?.text && content.text.length > 0;
  // Modern kent geen kaders en geen rechte hoeken; zie de bubbelstijl onder.
  const modern = useThemeSpec().layout === "bento";
  // Magazine (de omslag): een haarlijn van 1 en de tekst in serif.
  const mag = useThemeSpec().layout === "spread";
  // Catalogus (ontwerp 07): geen kader; de jouwe een inktvlak, die van de ander een kaart op het grijze vlak.
  const catalogus = useThemeSpec().layout === "catalogus";
  const cat = useCat();
  const emojiOnly = !!content?.text && /^[\p{Extended_Pictographic}\u200d\ufe0f\s]{1,6}$/u.test(content.text);
  // Een avatar-slot links van elk inkomend bericht — in een groep én met
  // één persoon (Gesprek Voorbeeld); de avatar zelf alleen bij het laatste
  // bericht van een groep.
  const showAvatarSlot = !isMine;
  // De naam in de bubbel in de kleur van de afzender, zoals Telegram — zo
  // zie je in een groep wie het zei zonder de naam te lezen.
  const senderColor = friendColor(hueFor(msg.sender_id), useScheme());
  const senderHue = senderColor.fill;
  // Naam of avatar aantikken: naar het profiel. Op web niet doorgeven aan de bubbel (die selecteert bij een klik).
  const openSender = useCallback(
    (e?: GestureResponderEvent) => {
      e?.stopPropagation?.();
      if (senderUsername) openProfile(senderUsername);
    },
    [senderUsername]
  );

  // ── Swipe-to-reply (rechts) via RNGH — werkt correct binnen FlatList ────
  const swipeX = useRef(new Animated.Value(0)).current;
  const swipeTriggered = useRef(false);
  // Hoe ver de bubbel meeschuift en waar het antwoord begint (catalogus: allebei 52).
  const veegMax = catalogus ? 52 : 72;
  const veegDrempel = catalogus ? 52 : 56;
  const springBack = () =>
    Animated.spring(swipeX, { toValue: 0, useNativeDriver: true, friction: 6 }).start();

  const panGesture = Gesture.Pan()
    .activeOffsetX(10)          // activeert pas bij duidelijk horizontale beweging
    .failOffsetY([-8, 8])       // faalt als er meer dan 8px verticaal bewogen wordt
    .runOnJS(true)
    .onBegin(() => {
      swipeTriggered.current = false;
    })
    .onUpdate((e) => {
      const x = Math.min(Math.max(e.translationX, 0), veegMax);
      swipeX.setValue(x);
      if (x >= veegDrempel && !swipeTriggered.current) {
        swipeTriggered.current = true;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onReply?.();
      }
    })
    .onEnd(springBack)
    .onFinalize(springBack);

  // ── Swipe-to-reply op web (de telefoon in de browser) ────────────────
  // Geen GestureDetector (zie SwipeWrap): losse touch-events, passief, zodat
  // de lijst gewoon scrolt. Pas bij een duidelijk horizontale beweging naar
  // rechts schuift de bubbel; meer dan 8px verticaal eerst en het is scrollen.
  // Begint de vinger in iets wat zelf horizontaal schuift (de carrousel van
  // een album), dan blijft het van dat ding.
  const bubbleRef = useRef<View>(null);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = bubbleRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    let x0 = 0;
    let y0 = 0;
    let richting: "x" | "y" | null = null;
    const schuiftZelf = (t: EventTarget | null) => {
      for (let n = t as HTMLElement | null; n && n !== el; n = n.parentElement) {
        const o = getComputedStyle(n).overflowX;
        if ((o === "auto" || o === "scroll") && n.scrollWidth > n.clientWidth) return true;
      }
      return false;
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || schuiftZelf(e.target)) {
        richting = "y";
        return;
      }
      x0 = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      richting = null;
      swipeTriggered.current = false;
    };
    const move = (e: TouchEvent) => {
      if (richting === "y") return;
      const dx = e.touches[0].clientX - x0;
      const dy = e.touches[0].clientY - y0;
      if (richting === null) {
        if (Math.abs(dy) > 8 || dx < -10) richting = "y";
        else if (dx > 10) richting = "x";
        return;
      }
      const x = Math.min(Math.max(dx, 0), veegMax);
      swipeX.setValue(x);
      if (x >= veegDrempel && !swipeTriggered.current) {
        swipeTriggered.current = true;
        navigator.vibrate?.(10);
        onReplyRef.current?.();
      }
    };
    const end = () => {
      if (richting === "x") springBack();
      richting = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
    // springBack en swipeTriggered horen bij deze rij en veranderen niet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipeX, veegMax, veegDrempel]);

  if (catalogus) {
    /**
     * Catalogus (ontwerp "Gesprek, licht"): de bubbel ten hoogste 270 breed
     * met 10/12 binnenmarge en tekst van 15/1,35; die van de ander een
     * kaart, de jouwe inkt (ook als hij niet verzonden is). In een groep de
     * linc van 28 en de naam boven het eerste bericht van een reeks. Onder
     * het bericht één regel: de reacties (of een lege lach) en de tijd; onder
     * je eigen laatste de status. Vegen naar rechts: de rij schuift 52 op en
     * links verschijnt de antwoordpijl.
     */
    const tekstKleur = isMine ? cat.tekstOpInkt : cat.inkt;
    const kaal = emojiOnly && !hasAttachment && !content?.reply && !content?.place;
    const inGroep = isGroup && !isMine;
    const nu = Date.now() - new Date(msg.created_at).getTime() < 60_000;
    const wanneer = nu ? "nu" : hhmm(msg.created_at);
    const st = footer?.status ?? null;
    const statusTekst =
      !st || st.kind === "failed"
        ? null
        : st.kind === "sending"
          ? "Verzenden…"
          : st.kind === "sent"
            ? `Verzonden · ${wanneer}`
            : st.kind === "delivered"
              ? `Aangekomen · ${wanneer}`
              : `Gelezen · ${st.at ?? wanneer}`;
    const tijd = footer?.time && !statusTekst ? footer.time : null;
    const toonRegel = !failed && (reactions.length > 0 || !!tijd || !!msg.edited_at || (!isMine && !!footer));
    const tekstStijl = [
      catTekst(15, 400, 1.35),
      { color: tekstKleur },
      Platform.OS === "web" ? ({ overflowWrap: "anywhere", wordBreak: "break-word" } as object) : null,
    ];
    const bubbel = (
      <Pressable
        onLongPress={onLongPress}
        onPress={failed && onRetry ? onRetry : Platform.OS === "web" ? onSelect : undefined}
        delayLongPress={300}
        // @ts-ignore — onContextMenu is een web-only prop voor rechtermuisknop
        onContextMenu={Platform.OS === "web" ? (e: any) => { e.preventDefault(); onSelect?.(); } : undefined}
        style={[
          { maxWidth: 270, minWidth: 0, opacity: pending ? 0.65 : 1 },
          kaal ? null : { backgroundColor: isMine || failed ? cat.inkt : cat.kaart },
          kaal || hasAttachment ? null : { paddingVertical: 10, paddingHorizontal: 12 },
        ]}
      >
        {content === null ? (
          <Text style={[catTekst(13, 400, 1.35), { fontStyle: "italic", color: tekstKleur, opacity: 0.72 }]}>
            {msg.pendingRekey ? "Wordt ontsleuteld…" : "🔒 Niet leesbaar op dit toestel — nieuw toestel? Koppel het via je profiel."}
          </Text>
        ) : (
          <>
            {content.reply ? (
              <View style={hasAttachment ? { paddingTop: 10, paddingHorizontal: 12 } : null}>
                <Citaat
                  naam={content.reply.senderName}
                  tekst={content.reply.previewText}
                  mijn={isMine}
                  onPress={() => onReplyQuotePress?.(content.reply!.messageId)}
                />
              </View>
            ) : null}
            {content.album && content.album.length > 1 ? (
              <AlbumView album={content.album} />
            ) : hasAttachment ? (
              <AttachmentView attachment={content.attachment!} isMine={isMine} />
            ) : null}
            {content.place ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Plek: ${content.place.label ?? placeCoords(content.place)}`} onPress={() => openPlace(content.place!)} style={{ width: 240 }}>
                <Place place={content.place.label || "Plek"} coords={placeCoords(content.place)} height={130} hue={hueFor(msg.sender_id)} />
              </Pressable>
            ) : null}
            {hasText ? (
              <View style={hasAttachment ? { paddingHorizontal: 12, paddingVertical: 8 } : null}>
                <MentionsText
                  text={content.text!}
                  isMine={isMine}
                  style={kaal ? [{ fontSize: 40, lineHeight: 44 }] : tekstStijl}
                  mentionStyle={{ ...catTekst(15, 600), color: tekstKleur }}
                  linkStyle={{ color: tekstKleur, textDecorationLine: "underline" }}
                />
              </View>
            ) : null}
          </>
        )}
      </Pressable>
    );
    const regel = toonRegel ? (
      <View style={{ flexDirection: "row", alignItems: "center", columnGap: 12, alignSelf: isMine ? "flex-end" : "flex-start" }}>
        {reactions.length > 0
          ? reactions.map((r) => (
              <ReactieKnop
                key={r.emoji}
                sleutel={msg.id}
                emoji={r.emoji}
                aantal={r.count}
                vanMij={r.mine}
                a11y={who.chip(r) as Record<string, unknown>}
                onPress={() => onToggleReaction(r.emoji)}
                onLongPress={() => onReactionLongPress?.(r.emoji, r.userIds)}
              />
            ))
          : !isMine && onSelect
            ? <ReageerKnop onPress={onSelect} />
            : null}
        {tijd ? <CatTijd tekst={tijd} /> : null}
        {msg.edited_at ? <CatTijd tekst="Bewerkt" /> : null}
      </View>
    ) : null;
    const kolom = (
      <View style={{ flexShrink: 1, minWidth: 0, rowGap: 4, alignItems: isMine ? "flex-end" : "flex-start" }}>
        {inGroep && showSenderHeader ? (
          <Text
            numberOfLines={1}
            accessibilityRole="link"
            accessibilityLabel={`Profiel van ${senderName ?? "Onbekend"}`}
            onPress={senderUsername ? openSender : undefined}
            style={[catKaartje, { color: cat.inkt }]}
          >
            {senderName ?? "Onbekend"}
          </Text>
        ) : null}
        {content?.postRef ? <PostRefCard postRef={content.postRef} isMine={isMine} /> : null}
        {bubbel}
        {regel}
        {statusTekst ? <CatStatus tekst={statusTekst} /> : null}
        {failed ? <NietVerzonden onOpnieuw={onRetry} /> : null}
      </View>
    );
    return (
      <View style={{ alignSelf: "stretch" }}>
        {/* De antwoordpijl, links in een vak van 40; zichtbaar naarmate je veegt. */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 12,
            top: "50%",
            marginTop: -20,
            width: 40,
            height: 40,
            alignItems: "center",
            justifyContent: "center",
            opacity: swipeX.interpolate({ inputRange: [0, veegDrempel], outputRange: [0, 1] }),
          }}
        >
          <Terugwijzer kleur={cat.inkt} />
        </Animated.View>
        <SwipeWrap gesture={Platform.OS !== "web" ? panGesture : null}>
          <Animated.View
            ref={bubbleRef}
            style={{
              flexDirection: "row",
              alignItems: "flex-start",
              justifyContent: isMine ? "flex-end" : "flex-start",
              columnGap: 8,
              paddingHorizontal: 12,
              transform: [{ translateX: swipeX }],
            }}
          >
            {inGroep ? (
              showSenderHeader ? (
                <Pressable accessibilityRole="link" accessibilityLabel={`Profiel van ${senderName ?? "Onbekend"}`} disabled={!senderUsername} onPress={openSender}>
                  <Linc maat={28} letterMaat={11} beeld={senderAvatarUrl} kleur={lincKleur(msg.sender_id)} initiaal={(senderName ?? "?").trim().charAt(0).toUpperCase() || "?"} />
                </Pressable>
              ) : (
                <View style={{ width: 28 }} />
              )
            ) : null}
            {kolom}
          </Animated.View>
        </SwipeWrap>
      </View>
    );
  }

  return (
    <View
      className={isMine ? "items-end" : "items-start"}
      // Een bubbel mag nooit breder worden dan 78% van de kolom (prototype
      // THREAD: `max-width: 78%`), en op een breed scherm nooit breder dan
      // BUBBLE_MAX_W — dat tweede staat op de laag hieronder. Het percentage
      // stond hier eerst niet: de wikkel had alleen de vaste maat, en één
      // onbreekbaar woord (een lange URL) duwde de bubbel dan de kolom uit.
      // `minWidth: 0` laat de wikkel krimpen onder zijn inhoud; de tekst
      // zelf breekt op web met `overflowWrap` (zie MentionsText hieronder).
      style={{ maxWidth: "78%", minWidth: 0, flexShrink: 1, alignSelf: isMine ? "flex-end" : "flex-start" }}
    >
      {/* Swipe-to-reply indicator */}
      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          alignItems: "center",
          justifyContent: "center",
          opacity: swipeX.interpolate({ inputRange: [0, 56], outputRange: [0, 1] }),
          transform: [{ translateX: swipeX.interpolate({ inputRange: [0, 56], outputRange: [-20, 0] }) }],
          paddingHorizontal: 8,
        }}
      >
        <Ionicons name="return-down-back-outline" color={flameDeep} size={18} />
      </Animated.View>

      {/* Telegram: de avatar staat links onderaan, naast de láátste
          bubbel van een reeks; de naam staat ín de eerste (zie hieronder).
          Zo lees je een reeks als één blok van één persoon. */}

      {/**
        * Web krijgt géén GestureDetector.
        *
        * Hier stond `Gesture.Pan()` als "uit"-stand, maar een kale Pan
        * claimt élke sleep — ook een verticale. Daardoor kon je op web
        * alleen scrollen náást de bubbels: boven een bubbel at de
        * gesture-herkenner de beweging op, ernaast lag niets en deed de
        * lijst gewoon zijn werk. Wat een uitgeschakelde swipe moest zijn
        * was in de praktijk een scroll-blokkade.
        *
        * De juiste "uit" is niet mounten. `SwipeWrap` doet dat: op native
        * de ingestelde gesture (die faalt bij >8px verticaal en dus wél
        * samenleeft met de lijst), op web niets. Swipen op web gaat via
        * losse touch-events (zie `bubbleRef` hierboven).
        */}
      {/* Een gedeelde bijdrage: een kaart met rug, №, titel en foto (Gesprek Voorbeeld 1a). */}
      {content?.postRef ? (
        <View style={{ marginLeft: showAvatarSlot ? 44 : 0, alignSelf: isMine ? "flex-end" : "flex-start" }}>
          <PostRefCard postRef={content.postRef} isMine={isMine} />
        </View>
      ) : null}
      <SwipeWrap gesture={Platform.OS !== "web" ? panGesture : null}>
      <Animated.View
        ref={bubbleRef}
        className={`flex-row items-center gap-1 ${isMine ? "flex-row-reverse" : "flex-row"}`}
        style={{
          // De leesmaat: ~60 tekens op 16px. Het percentage zit op de
          // wikkel hierboven; hier alleen de harde bovengrens.
          maxWidth: BUBBLE_MAX_W,
          minWidth: 0,
          marginLeft: showAvatarSlot ? 44 : 0,
          transform: [{ translateX: swipeX }],
        }}
      >
        {/* Telegram: de avatar links onderaan, naast de láátste bubbel van
            een reeks; de naam staat ín de eerste. Zo lees je een reeks als
            één blok van één persoon. */}
        {showAvatar && showAvatarSlot ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Profiel van ${senderName ?? "Onbekend"}`}
            disabled={!senderUsername}
            onPress={openSender}
            style={{ position: "absolute", left: -40, bottom: 0 }}
          >
            {senderAvatarUrl ? (
              <Avatar name={senderName} avatarUrl={senderAvatarUrl} size="sm" />
            ) : (
              // Zonder foto de initiaal in de kleur van de afzender — dezelfde
              // cirkel als in de gesprekkenlijst (magazine een ring, anders
              // een vol vlak).
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: "center",
                  justifyContent: "center",
                  ...(mag ? { borderWidth: 1, borderColor: senderColor.fill } : { backgroundColor: senderColor.fill }),
                }}
              >
                <Text style={[mag ? serif() : sans(700), { fontSize: mag ? 19 : 14, lineHeight: mag ? 22 : 17, color: mag ? senderColor.fill : senderColor.ink }]}>
                  {(senderName ?? "?").trim().charAt(0).toUpperCase() || "?"}
                </Text>
              </View>
            )}
          </Pressable>
        ) : null}
        <View style={{ minWidth: 0 }} className={isMine ? "items-end flex-1" : "items-start flex-1"}>
      <Pressable
        onLongPress={onLongPress}
        onPress={failed && onRetry ? onRetry : (Platform.OS === "web" ? onSelect : undefined)}
        delayLongPress={300}
        // @ts-ignore — onContextMenu is een web-only prop voor rechtermuisknop
        onContextMenu={Platform.OS === "web" ? (e: any) => { e.preventDefault(); onSelect?.(); } : undefined}
        /**
          * Donker blad is "van mij", licht blad is "van iemand anders".
          *
          * Het bericht van de ander heeft een tijd lang een zwart kader
          * van anderhalve pixel gedragen. Dat kader is in de feed het
          * raster; om één zin heen leest het als een doos, en het vecht
          * met de actiebalk die er bij selectie onder komt en wél een
          * kader hoort te hebben (een popover is een kader).
          *
          * Nu is het een licht blad (`page-alt`: wit in de lichte stand,
          * bijna-wit lavendel in de donkere) met een haarlijn eromheen.
          * De haarlijn is er alleen omdat het blad in de lichte stand
          * anders bijna in het paginavlak verdwijnt — hij moet niet
          * opvallen, en `rule.soft` valt niet op.
          */
        style={[
          {
            opacity: pending ? 0.65 : 1,
            // De basis: anderhalve pixel inkt om elke bubbel (prototype
            // THREAD: `border: 1.5px solid` naast `--bw`); magazine en
            // modern zetten er hieronder hun eigen rand overheen.
            borderWidth: 1.5,
            borderColor: failed ? color("red") : selected && accent ? accent : color("ink"),
          },
          /**
           * Modern kent geen kaders en geen rechte hoeken. Daar is een
           * bubbel een afgeronde vorm met één korte hoek aan de kant waar
           * hij vandaan komt — 20/20/6/20 voor die van jou, 20/20/20/6 voor
           * die van de ander (prototype). De jouwe is een inktvlak zonder
           * rand; die van de ander een lichte inkttint met een haarlijn.
           */
          mag
            ? {
                borderWidth: 1,
                borderColor: failed ? color("red") : selected && accent ? accent : color("ink", "postRule"),
                ...(isMine || failed ? null : { backgroundColor: color("paper2") }),
              }
            : null,
          modern
            ? {
                borderWidth: isMine ? 0 : 1,
                borderColor: failed
                  ? color("red")
                  : selected && accent
                    ? accent
                    : color("ink", "postRule"),
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                borderBottomRightRadius: isMine ? 6 : 20,
                borderBottomLeftRadius: isMine ? 20 : 6,
                backgroundColor: failed ? color("red") : isMine ? color("ink") : color("ink", "onDark"),
              }
            : null,
          fill && !failed ? { backgroundColor: fill.fill } : null,
          catalogus
            ? {
                borderWidth: selected && accent ? 1.5 : 0,
                borderColor: accent,
                backgroundColor: failed ? cat.gevaar : isMine ? cat.inkt : cat.kaart,
              }
            : null,
        ]}
        className={`${
          hasAttachment ? "" : content?.reply ? "pt-0 pb-2.5" : "px-4 py-2.5"
        } ${modern || catalogus ? "" : failed ? "bg-flame" : isMine ? "bg-ink" : "bg-page-alt"}`}
      >
        {content === null ? (
          msg.pendingRekey ? (
            // Envelope ontbreekt nog — re-keying is bezig op de achtergrond.
            <View className={`flex-row items-center gap-2 px-1 py-0.5`}>
              <ActivityIndicator
                size="small"
                color={isMine ? creamOnDark.DEFAULT : feed.inkDim}
              />
              <Text className={`italic text-xs ${isMine ? "text-cream-muted" : "text-ink-muted"}`}>
                wordt ontsleuteld…
              </Text>
            </View>
          ) : (
            // Envelope bestaat maar decryptie mislukte (ander apparaat / sleutel).
            <Text
              className={`italic px-1 text-xs ${isMine ? "text-cream-muted" : "text-ink-muted"}`}
            >
              🔒 Niet leesbaar op dit toestel — nieuw toestel? Koppel het via je profiel.
            </Text>
          )
        ) : (
          <>
            {showSenderHeader && showAvatarSlot && !hasAttachment ? (
              <Text
                numberOfLines={1}
                accessibilityRole="link"
                accessibilityLabel={`Profiel van ${senderName ?? "Onbekend"}`}
                onPress={senderUsername ? openSender : undefined}
                style={[
                  sans(700),
                  {
                    fontSize: 13,
                    lineHeight: 17,
                    color: senderHue,
                    paddingHorizontal: content.reply ? space.lg : 0,
                    paddingTop: content.reply ? space.md : 0,
                    marginBottom: content.reply ? 0 : 2,
                  },
                ]}
              >
                {senderName ?? "Onbekend"}
              </Text>
            ) : null}
            {showSenderHeader && showAvatarSlot && hasAttachment ? (
              <Text
                numberOfLines={1}
                accessibilityRole="link"
                accessibilityLabel={`Profiel van ${senderName ?? "Onbekend"}`}
                onPress={senderUsername ? openSender : undefined}
                style={[sans(700), { fontSize: 13, lineHeight: 17, color: senderHue, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 }]}
              >
                {senderName ?? "Onbekend"}
              </Text>
            ) : null}
            {/*
                Het aangehaalde bericht — aantikken scrolt naar het origineel.

                Dit was een lichter vlak bínnen de bubbel: crème op acht
                procent op de donkere, inkt op vijf op de lichte. Een vlak in
                een vlak, en zo licht dat het eerder als een vlek las dan als
                een citaat (DESIGN.md §4 — hiërarchie komt uit lijn en
                inspringing, niet uit een vlak).

                Nu doen de lijn en de inspringing het werk. De kantlijn
                begint waar de tekst van het bericht begint, het citaat staat
                daar nóg een stap binnen, en een haarlijn eronder scheidt het
                van wat er als antwoord op volgde. Dat is de opbouw van elke
                kaart in deze app: band, lijn, band.

                De kantlijn is hier ook echt op zijn plek. Hij was even de
                vorm van élk inkomend bericht, en dan zegt hij niets meer;
                een gewoon bericht draagt nu een kader (zie hierboven) en de
                kantlijn is weer wat hij hoort te zijn — het teken van een
                aanhaling. Op de donkere eigen bubbel staat het rood in
                `flame`, op het lichte vlak in `flameDeep`: klein rood op
                lavendel haalt anders geen contrast.
            */}
            {content.reply && (
              <Pressable
                onPress={() => onReplyQuotePress?.(content.reply!.messageId)}
                style={{
                  // De kantlijn begint op de tekstmarge van de bubbel, niet
                  // tegen zijn rand: zo staat het citaat ónder het bericht
                  // uitgelijnd in plaats van ernaast.
                  marginLeft: space.lg,
                  marginTop: space.md,
                  marginBottom: space.sm,
                  paddingLeft: space.md,
                  paddingRight: space.md,
                  paddingBottom: space.sm,
                  borderLeftWidth: FEED_BORDER * 2,
                  borderLeftColor: isMine ? flame : flameDeep,
                  borderBottomWidth: FEED_BORDER,
                  borderBottomColor: isMine ? creamOnDark.rule : rule.soft,
                }}
              >
                <Text
                  selectable={false}
                  style={[
                    feedType.kicker,
                    { color: isMine ? flame : flameDeep, letterSpacing: 0.55 },
                  ]}
                  numberOfLines={1}
                >
                  {content.reply.senderName.toUpperCase()}
                </Text>
                <Text
                  selectable={false}
                  style={[
                    feedType.label,
                    { color: isMine ? creamOnDark.muted : feed.inkDim, marginTop: 3 },
                  ]}
                  numberOfLines={2}
                >
                  {content.reply.previewText}
                </Text>
              </Pressable>
            )}
            {content?.album && content.album.length > 1 ? (
              <AlbumView album={content.album} />
            ) : hasAttachment ? (
              <AttachmentView attachment={content.attachment!} isMine={isMine} />
            ) : null}
            {content?.place ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Plek: ${content.place.label ?? placeCoords(content.place)}`} onPress={() => openPlace(content.place!)} style={{ width: 240 }}>
                <Place place={content.place.label || "Plek"} coords={placeCoords(content.place)} height={130} hue={hueFor(msg.sender_id)} />
              </Pressable>
            ) : null}
            <View
              style={
                hasAttachment
                  ? undefined
                  : { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "flex-end", columnGap: 10 }
              }
            >
            {hasText && (
              <View
                className={hasAttachment ? "px-3 py-2" : content?.reply ? "px-4 pt-1" : ""}
                style={hasAttachment ? undefined : { flexShrink: 1, flexGrow: 1, minWidth: 0 }}
              >
                <MentionsText
                  text={content.text!}
                  isMine={isMine}
                  // Een URL zonder spaties is één woord; zonder deze regel
                  // bepaalt zijn lengte de minimumbreedte van de bubbel en
                  // loopt die de kolom uit. `anywhere` breekt hem waar nodig.
                  style={[
                    Platform.OS === "web" ? ({ overflowWrap: "anywhere", wordBreak: "break-word" } as object) : null,
                    // Berichten in een gewone schreefloze letter, ook in
                    // magazine: een gesprek lees je snel, de serif is voor
                    // koppen en namen.
                    mag && !emojiOnly ? { ...sans(), fontSize: 16, lineHeight: 22 } : null,
                    fill ? { color: fill.ink } : null,
                    catalogus ? { ...(emojiOnly ? null : catTekst(16, 400, 1.35)), color: isMine ? cat.tekstOpInkt : cat.inkt } : null,
                  ]}
                  className={`${
                    /^[\p{Extended_Pictographic}\u200d\ufe0f\s]{1,6}$/u.test(content.text!)
                      ? "text-[34px] leading-[40px]"
                      : "text-base"
                  } ${isMine ? "text-cream" : "text-ink"}`}
                />
              </View>
            )}
            <View
              className={`flex-row items-center justify-end ${
                hasAttachment ? "px-3 pb-2" : content?.reply ? "px-4 mt-0.5 pb-0.5" : ""
              }`}
              style={hasAttachment ? undefined : { marginLeft: "auto", paddingBottom: 1 }}
            >
              {/* De tijd staat ná de groep (zie `footer`); hier alleen "bewerkt". */}
              {msg.edited_at ? (
                <Text
                  style={[
                    lincinType.micro,
                    mag ? { ...sans(700), fontSize: 9, letterSpacing: 0.9 } : null,
                    { textTransform: "none", color: isMine ? creamOnDark.muted : feed.inkDim },
                  ]}
                >
                  bewerkt
                </Text>
              ) : null}
            </View>
            </View>
          </>
        )}
      </Pressable>
        </View>
      </Animated.View>
      </SwipeWrap>

      {/*
          De actiebalk — verschijnt bij tik (web) of lang drukken (native).

          Hij stond in de rij naast de bubbel, en dat ging twee keer mis:
          bij een lang bericht kneep hij de bubbel smaller, en zijn knoppen
          hadden drie verschillende maten (32, 36 en 44), zodat de rij nooit
          op één lijn stond. Nu staat hij ónder de bubbel, tegen dezelfde
          kant uitgelijnd, als één popover: licht blad, het kader van het
          feed-raster, en élke knop op dezelfde maat. Een haarlijn scheidt
          "reageren" van "doen met dit bericht". Alleen verwijderen is rood.
      */}
      {selected && (
        // Gesprek Voorbeeld 1b: vijf snelle emoji in cellen van 42 en een
        // zwart vlak "ANTWOORD", in een kader van 1 inkt met een schaduw.
        // Kopiëren, bewerken en verwijderen (eigen bericht) eronder, stil.
        <View style={{ alignSelf: isMine ? "flex-end" : "flex-start", marginLeft: showAvatarSlot ? 44 : 0, marginTop: 6, gap: 6, alignItems: isMine ? "flex-end" : "flex-start" }}>
          <View
            style={{
              flexDirection: "row",
              borderWidth: 1,
              borderColor: color("ink"),
              backgroundColor: color("paper"),
              ...(Platform.OS === "web" ? ({ boxShadow: "0 10px 30px rgba(22,22,15,.18)" } as object) : { elevation: 6 }),
            }}
          >
            {QUICK_REACTIONS.map((e, i) => {
              const on = reactions.some((r) => r.emoji === e && r.mine);
              return (
                <Pressable
                  key={e}
                  accessibilityRole="button"
                  accessibilityLabel={`Reageren met ${e}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => onToggleReaction(e)}
                  style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: color("ink", "postRule"), backgroundColor: on ? color("tint") : "transparent" }}
                >
                  <Text style={{ fontSize: 19, lineHeight: 24 }}>{e}</Text>
                </Pressable>
              );
            })}
            {onReply ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Antwoorden op dit bericht" onPress={onReply} style={{ paddingHorizontal: 14, justifyContent: "center", backgroundColor: color("ink") }}>
                <Text style={[sans(700), { fontSize: 10, lineHeight: 13, letterSpacing: 1.2, textTransform: "uppercase", color: color("paper") }]}>Antwoord</Text>
              </Pressable>
            ) : null}
          </View>
          {onCopy || onEdit || onDelete ? (
            <View style={{ flexDirection: "row", gap: 16 }}>
              {onCopy ? <QuietAction label="Kopiëren" onPress={onCopy} /> : null}
              {onEdit ? <QuietAction label="Bewerken" onPress={onEdit} /> : null}
              {onDelete ? <QuietAction label="Verwijderen" onPress={onDelete} tone={color("red")} /> : null}
            </View>
          ) : null}
        </View>
      )}
      {reactions.length > 0 && (
        // Een klein kader onder het bericht, dat de bubbel 10 overlapt en
        // 8 naar binnen staat aan de kant van de afzender (Gesprek Voorbeeld).
        <View
          className={`flex-row gap-1 ${isMine ? "self-end" : "self-start"}`}
          style={{ marginTop: -10, marginLeft: showAvatarSlot ? 44 + 8 : 0, marginRight: isMine ? 8 : 0, zIndex: 2 }}
        >
          {reactions.map((r) => (
            <Pressable
              key={r.emoji}
              {...who.chip(r)}
              onPress={() => onToggleReaction(r.emoji)}
              onLongPress={() => onReactionLongPress?.(r.emoji, r.userIds)}
              delayLongPress={300}
              // Geen vulling: onder een bubbel die zélf al vol of leeg is
              // zou een derde vlak niets meer zeggen. De lijn verzwaart als
              // de reactie van jou is — zelfde tweedeling, ander middel.
              className="flex-row items-center"
              style={{
                height: 22,
                paddingHorizontal: 7,
                borderWidth: 1,
                borderColor: color("ink", "postRule"),
                backgroundColor: color("paper"),
                // Catalogus: een kaartje met de naad van het vlak eromheen, zodat het los van de bubbel ligt.
                ...(catalogus ? { borderWidth: 2, borderColor: cat.naad, backgroundColor: cat.kaart } : null),
              }}
            >
              <Text style={{ fontSize: 12, lineHeight: 15 }}>{r.emoji}</Text>
              <Text
                style={[
                  feedType.label,
                  { marginLeft: 4, fontWeight: "700", color: color("ink") },
                ]}
              >
                {who.chipLabel(r)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}


      {/* Gesprek Voorbeeld: de tijd ná de groep, en onder je eigen laatste
          bericht de status — "verzenden…", "verzonden", "aangekomen", "gezien 22:48" met
          de kleurstip van wie het las; mislukt in rood, met opnieuw. */}
      {footer && (footer.time || footer.status) ? (
        <View style={{ alignSelf: isMine ? "flex-end" : "flex-start", marginLeft: showAvatarSlot ? 44 : 0, marginTop: 4, gap: 2, alignItems: isMine ? "flex-end" : "flex-start" }}>
          {footer.time ? <Text style={[sans(500), { fontSize: 10, lineHeight: 13, letterSpacing: 1, textTransform: "uppercase", color: feed.inkDim }]}>{footer.time}</Text> : null}
          {footer.status?.kind === "failed" ? (
            <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={10}>
              <Text style={[sans(700), { fontSize: 10, lineHeight: 13, letterSpacing: 1, textTransform: "uppercase", color: color("red") }]}>niet verzonden · opnieuw</Text>
            </Pressable>
          ) : footer.status ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text style={[sans(500), { fontSize: 10, lineHeight: 13, letterSpacing: 1, textTransform: "uppercase", color: feed.inkDim }]}>
                {footer.status.kind === "sending" ? t2.msgSending : footer.status.kind === "sent" ? t2.msgSent : footer.status.kind === "delivered" ? t2.msgDelivered : `${t2.msgSeen}${footer.status.at ? ` ${footer.status.at}` : ""}`}
              </Text>
              {footer.status.kind === "seen" && footer.status.dot ? (
                <View accessibilityLabel="gelezen" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: footer.status.dot }} />
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

/**
 * De leesbreedte van een bericht.
 *
 * De bubbel neemt van oudsher een percentage van de kolom; dat klopt op
 * een telefoon, maar op een breed scherm wordt een regel dan honderden
 * pixels lang en verlies je bij het teruglopen de volgende regel. Deze
 * harde bovengrens komt overeen met ~60 tekens op 16px — de maat die de
 * feed ook aanhoudt voor lopende tekst.
 */
const BUBBLE_MAX_W = 560;

/** De status onder je eigen laatste bericht (Gesprek Voorbeeld). */
type BubbleStatus =
  | { kind: "sending" }
  | { kind: "sent" }
  | { kind: "delivered" }
  | { kind: "seen"; at?: string; dot?: string }
  | { kind: "failed" };

/** Veelgebruikte emoji's voor de simpele in-chat picker. */
/**
 * "+ Bijlage" (Gesprek Voorbeeld 1d): één rij van 72 met gelijke cellen,
 * elk een teken en een label. Plek en GIF uit het prototype volgen zodra er
 * een plek-bericht en een GIF-sleutel zijn; tot dan staan Poll en Call er,
 * die hier al bestonden.
 */
function AttachRow({ cells }: { cells: { key: string; glyph: string; label: string; onPress: () => void }[] }) {
  return (
    <View style={{ flexDirection: "row", height: 72, borderTopWidth: 1, borderTopColor: color("ink"), backgroundColor: color("paper") }}>
      {cells.map((c, i) => (
        <Pressable
          key={c.key}
          accessibilityRole="button"
          accessibilityLabel={c.label}
          onPress={c.onPress}
          style={({ pressed }) => ({ flex: 1, alignItems: "center", justifyContent: "center", gap: 6, borderLeftWidth: i ? 1 : 0, borderLeftColor: color("ink", "postRule"), opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={[sans(400), { fontSize: 18, lineHeight: 20, color: color("ink") }]}>{c.glyph}</Text>
          <Text style={[sans(700), { fontSize: 8, lineHeight: 11, letterSpacing: 1.28, textTransform: "uppercase", color: color("ink", "inkDim") }]}>{c.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** De vijf snelle reacties onder vasthouden (Gesprek Voorbeeld 1b). */
const QUICK_REACTIONS = ["❤️", "😂", "🔥", "👀", "👏"];

function QuietAction({ label, onPress, tone }: { label: string; onPress: () => void; tone?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <Text style={[sans(700), { fontSize: 10, lineHeight: 13, letterSpacing: 1.2, textTransform: "uppercase", color: tone ?? color("ink", "inkDim") }]}>{label}</Text>
    </Pressable>
  );
}

const CHAT_EMOJIS = [
  "😀","😂","😍","🥰","😊","😎","🤔","😢","😱","😡",
  "🥺","😏","🤩","😇","🤗","😴","🥳","🤯","🫡","🤭",
  "👍","👎","❤️","💔","🔥","✨","🎉","🙏","💯","👋",
  "✌️","🤞","🤙","👌","💪","🫶","👏","🙌","🤜","🤛",
  "🌟","⭐","💫","🌈","☀️","🌙","❄️","🌊","🍀","🌸",
  "🍕","🍦","🎂","☕","🍺","🥂","🍷","🎵","🎶","🎮",
  "🐶","🐱","🐻","🦁","🐸","🦄","🦋","🐝","💀","👻",
  "👽","🤖","💩","🎭","🎲","🏆","💎","🔑","💡","🔥",
];

/**
 * Wie iets zei, zonder een tweede palet.
 *
 * Hier stonden zestien vaste hexwaarden: acht namkleuren (terracotta,
 * stofblauw, sauge groen…) en acht pastelvullingen voor de bubbel
 * erachter. Een compleet schaduwpalet naast dat van de app, en het
 * schoof niet mee met de twee standen — de pastels waren gekozen voor
 * "een lichte achtergrond", dus in de donkere stand lagen er acht
 * verschillende lichte vlakken op het lavendel.
 *
 * Wie iets zegt lees je aan de avatar en de naam erboven, en aan welke
 * kant het bericht staat. Dat is wat een gespreksverslag ook doet, en het
 * kost geen kleur die het systeem niet heeft (DESIGN.md §2 en §7).
 */

function CallNotificationCard({
  msg,
  isMine,
  senderName,
  onJoin,
}: {
  msg: DecryptedMessage;
  isMine: boolean;
  senderName: string;
  onJoin: () => void;
}) {
  // `[]` betekende "de taal van het besturingssysteem", en op een toestel
  // dat op Engels staat gaf dat `3:45 PM` — in dezelfde bubbel als een
  // Nederlandse datum. Zie lib/locale.ts.
  const time = new Date(msg.created_at).toLocaleTimeString(NL, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    /**
     * "Er is een gesprek begonnen" — een melding met één uitgang.
     *
     * Dit was een gevuld paneel met een lichtblauw vierkantje ervoor en een
     * felblauwe knop erin. Blauw is hier het merk en verder niets (§2), en
     * een vierkantje om een icoon is een kader zonder werk (§4).
     *
     * Nu: een kader met een rubriek, en de deelname-knop als het énige
     * gevulde vlak — in de oranje die dit systeem voor de primaire actie
     * heeft. Er is er hoogstens één per scherm, en dít is hem.
     */
    <View className="items-center" style={{ marginVertical: space.md }}>
      <View
        className="flex-row"
        style={{
          maxWidth: 380,
          width: "100%",
          borderWidth: FEED_BORDER,
          borderColor: feed.ink,
        }}
      >
        {/*
            De melding en de knop zijn twee cellen van hetzelfde kader,
            gescheiden door één lijn.

            De knop lag er eerder als een gekleurde sticker in: een vast
            hoge oranje rechthoek met lucht eromheen, die nergens op stond
            en het kader van binnenuit aanraakte. Als cel loopt hij van lijn
            tot lijn en heeft hij geen eigen rand nodig — dezelfde opbouw als
            de knoppenrij onder een vondst.
        */}
        <View
          style={{
            flex: 1,
            minWidth: 0,
            justifyContent: "center",
            paddingHorizontal: space.md,
            paddingVertical: space.md,
          }}
        >
          {/* Het icoon staat op de regel van de rubriek, niet ernaast: het
              hóórt bij dat woord en niet bij het blok eronder. */}
          <View className="flex-row items-center" style={{ gap: 5, marginBottom: 3 }}>
            <Ionicons name="videocam" color={flameDeep} size={12} />
            <Text style={[feedType.kicker, { color: flameDeep, letterSpacing: 0.55 }]}>
              VIDEOGESPREK
            </Text>
          </View>
          <Text
            style={[feedType.label, { fontSize: 13, color: feed.ink }]}
            numberOfLines={2}
          >
            {isMine ? "Je startte een videogesprek" : `${senderName} startte een gesprek`}
            <Text style={{ color: feed.inkDim }}>{`   ·   ${time}`}</Text>
          </Text>
        </View>
        <Pressable
          onPress={onJoin}
          className="bg-announce active:bg-announce-deep"
          style={{
            justifyContent: "center",
            paddingHorizontal: space.lg,
            borderLeftWidth: FEED_BORDER,
            borderLeftColor: feed.ink,
          }}
        >
          <Text
            style={[
              feedType.label,
              { fontSize: 12, fontWeight: "700", color: creamOnDark.DEFAULT },
            ]}
          >
            Deelnemen
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Toont een 240×240 thumbnail. Tap opent een fullscreen lightbox modal
 * met pinch-to-zoom (ScrollView minimumZoomScale/maximumZoomScale werkt
 * native op iOS; op Android en web is het een statisch fullscreen view).
 */
function ImageWithLightbox({ uri, loading }: { uri: string | null; loading: boolean }) {
  const [open, setOpen] = useState(false);
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Elke foto stond als vierkant van 240 met `cover`: een staande foto
  // verloor boven en onder, een liggende de zijkanten. Nu 240 breed en zo
  // hoog als de foto zelf (begrensd 4:5–1.91:1, zie lib/lincin/ratio), en
  // wat buiten die grenzen valt wordt ingepast in plaats van afgesneden.
  //
  // Minstens 240, en zo breed als de bubbel: met een bijschrift dat breder
  // is dan de foto stond de foto links op 240 en vulde de bubbelkleur de
  // rest als een zwart (of gekleurd) vlak. Nu vult de foto de breedte, in
  // zijn eigen verhouding: de echte, zodat er nooit een balk naast of boven
  // staat. Alleen een extreem lange of brede foto wordt bijgesneden (tussen
  // 1:2 en 3:1); de lichtbak toont altijd de hele foto.
  const size = useImageSize(uri);
  const ratio = size ? Math.max(0.5, Math.min(3, size.w / size.h)) : 1;

  return (
    <>
      {/* Thumbnail */}
      <Pressable
        onPress={() => uri && setOpen(true)}
        className="overflow-hidden"
        style={{ opacity: loading ? 0.6 : 1, alignSelf: "stretch", minWidth: 240 }}
      >
        {uri && !loading ? (
          <Image
            source={{ uri }}
            style={{ width: "100%", aspectRatio: ratio }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <View
            style={{ width: 240, height: 240 }}
            className="bg-paper-warm items-center justify-center"
          >
            {loading ? (
              <ActivityIndicator color={feed.inkDim} />
            ) : (
              <Ionicons name="image-outline" color={feed.inkDim} size={32} />
            )}
          </View>
        )}
      </Pressable>

      {/* Fullscreen lightbox */}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.95)" }}>
          {/* Sluit-knop */}
          <SafeAreaView
            style={{ position: "absolute", top: 0, right: 0, zIndex: 10, padding: 12 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Foto sluiten"
              onPress={() => setOpen(false)}
              hitSlop={12}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "rgba(0,0,0,0.5)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close" color={creamOnDark.DEFAULT} size={20} />
            </Pressable>
          </SafeAreaView>

          {/* Zoombaar beeld */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flex: 1, alignItems: "center", justifyContent: "center" }}
            minimumZoomScale={1}
            maximumZoomScale={5}
            centerContent
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            {uri ? (
              <Image
                source={{ uri }}
                style={{ width: screenW, height: screenH * 0.85 }}
                contentFit="contain"
                transition={100}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

/** Formatteert milliseconden als m:ss */
function fmtMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Inline voice message player: play/pause knop + voortgangsbalk + tijd.
 * expo-audio voor native én web; de hook ruimt de speler zelf op.
 */
function VoiceMessageBubble({
  uri,
  loading,
  isMine,
}: {
  uri: string | null;
  loading: boolean;
  isMine: boolean;
}) {
  // Zolang het bestand nog ontsleuteld wordt is de bron leeg; zodra de uri
  // er is maakt de hook een nieuwe speler (hij sleutelt op de bron).
  const player = useAudioPlayer(uri ? { uri } : null);
  const status = useAudioPlayerStatus(player);
  const isPlaying = status.playing;
  // expo-audio rekent in seconden; de opmaak hieronder in milliseconden.
  const position = status.currentTime * 1000;
  const duration = Number.isFinite(status.duration) && status.duration > 0 ? status.duration * 1000 : 0;

  async function togglePlay() {
    if (!uri) return;
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (status.playing) {
        player.pause();
        return;
      }
      // Herstart als klaar
      const atEnd =
        status.didJustFinish ||
        (status.duration > 0 && status.currentTime >= status.duration - 0.05);
      if (atEnd) await player.seekTo(0);
      player.play();
    } catch (e: any) {
      console.warn("VoiceMessageBubble togglePlay", e?.message ?? e);
    }
  }

  const progress = duration > 0 ? position / duration : 0;
  // Gesprek Voorbeeld: 26 staafjes, het gespeelde deel in inkt. Er worden
  // (nog) geen echte niveaus opgenomen; de vorm komt vast uit het bestand,
  // zodat hetzelfde bericht altijd dezelfde golf heeft.
  const bars = useMemo(() => waveform(uri ?? "spraak", 26), [uri]);
  const fg = isMine ? creamOnDark.DEFAULT : color("ink");
  const dimBar = isMine ? creamOnDark.muted : color("ink", "inkDim");

  return (
    <View
      style={{
        width: 230,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 10,
        margin: 4,
        backgroundColor: isMine ? "rgba(247,244,238,.08)" : color("tint"),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pauzeer spraakbericht" : "Speel spraakbericht"}
        hitSlop={6}
        onPress={togglePlay}
        style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: isMine ? creamOnDark.DEFAULT : color("ink") }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={isMine ? color("ink") : color("paper")} />
        ) : (
          <Ionicons name={isPlaying ? "pause" : "play"} color={isMine ? "#16160F" : color("paper")} size={14} />
        )}
      </Pressable>
      <View style={{ flex: 1, height: 26, flexDirection: "row", alignItems: "center", gap: 2 }}>
        {bars.map((h, k) => (
          <View key={k} style={{ flex: 1, height: `${Math.max(14, h)}%`, backgroundColor: k / bars.length < progress ? fg : dimBar }} />
        ))}
      </View>
      <Text style={[sans(500), { fontSize: 10, lineHeight: 13, letterSpacing: 0.6, color: isMine ? creamOnDark.muted : color("ink", "inkDim") }]}>
        {duration > 0 ? fmtMs(isPlaying || position > 0 ? position : duration) : loading ? "…" : fmtMs(0)}
      </Text>
    </View>
  );
}

/**
 * Inline video player: toont een thumbnail-achtige preview met play-knop.
 * Tap opent een fullscreen modal met expo-video (native + web).
 */
function VideoWithPlayer({ uri, loading }: { uri: string | null; loading: boolean }) {
  const [open, setOpen] = useState(false);
  const { width: screenW, height: screenH } = useWindowDimensions();
  // Het stilstaande eerste beeld als poster. Afspelen gebeurt in het
  // modaal, met een eigen speler die pas bestaat zodra het open is.
  const poster = useVideoPlayer(uri, (p) => {
    p.muted = true;
  });

  return (
    <>
      {/* Thumbnail preview */}
      <Pressable
        onPress={() => uri && setOpen(true)}
        className="overflow-hidden"
        style={{ opacity: loading ? 0.6 : 1 }}
      >
        <View
          style={{ width: 240, height: 240 }}
          className="bg-paper-warm items-center justify-center"
        >
          {loading ? (
            <ActivityIndicator color={feed.inkDim} />
          ) : uri ? (
            <>
              {/* Het eerste beeld als poster */}
              <VideoView
                player={poster}
                style={{ width: 240, height: 240, position: "absolute" }}
                contentFit="cover"
                nativeControls={false}
              />
              <View
                style={{
                  position: "absolute",
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: "rgba(0,0,0,0.55)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="play" color="#fff" size={26} />
              </View>
            </>
          ) : (
            <Ionicons name="videocam-outline" color={feed.inkDim} size={32} />
          )}
        </View>
      </Pressable>

      {/* Fullscreen player modal */}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          {/* Sluit-knop */}
          <SafeAreaView
            style={{ position: "absolute", top: 0, right: 0, zIndex: 10, padding: 12 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Video sluiten"
              onPress={() => setOpen(false)}
              hitSlop={12}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: "rgba(0,0,0,0.5)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close" color={creamOnDark.DEFAULT} size={20} />
            </Pressable>
          </SafeAreaView>

          {/* Video player */}
          {uri && open ? (
            <FullscreenVideo uri={uri} width={screenW} height={screenH} />
          ) : null}
        </View>
      </Modal>
    </>
  );
}

/** De speler in het modaal: start meteen, en verdwijnt mét het modaal. */
function FullscreenVideo({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.play();
  });
  return (
    <VideoView
      player={player}
      style={{ width, height }}
      contentFit="contain"
      nativeControls
      allowsFullscreen
    />
  );
}

/** Een album: elke foto ontsleuteld, samen in een carrousel; een tik opent de lichtbak. */
function AlbumView({ album }: { album: AttachmentInfo[] }) {
  // Uit dezelfde cache als de losse foto's: zie lib/attachment-cache.ts.
  const uris = useAttachmentUris(album);
  return (
    <View style={{ width: 260, overflow: "hidden" }}>
      <Carousel
        uris={uris}
        cacheKeys={album.map((a) => a.path)}
        height={260}
        size="card"
        onZoom={(index) => {
          const ready = uris.filter((u): u is string => !!u);
          if (ready.length) openLightbox({ uris: ready, index: Math.min(index, ready.length - 1), author: "", kind: "foto", time: "", title: "" });
        }}
      />
    </View>
  );
}

function AttachmentView({
  attachment,
  isMine,
}: {
  attachment: AttachmentInfo;
  isMine: boolean;
}) {
  // Eén keer ophalen en ontsleutelen per sessie, niet bij elke mount: een
  // rij die terugscrolt kreeg anders opnieuw een download, een
  // ontsleuteling en (op web) een blob-URL die nooit werd vrijgegeven.
  // Zie lib/attachment-cache.ts.
  const { uri, error } = useAttachmentUri(attachment);
  const loading = !uri && !error;

  if (error) {
    return (
      <View className="px-3 py-3">
        <Text
          className={`text-xs italic ${isMine ? "text-cream-muted" : "text-ink-muted"}`}
        >
          ⚠ {error}
        </Text>
      </View>
    );
  }

  if (attachment.type === "image") {
    return (
      <ImageWithLightbox uri={uri ?? null} loading={loading} />
    );
  }

  if (attachment.type === "video") {
    return <VideoWithPlayer uri={uri} loading={loading} />;
  }

  if (attachment.type === "audio") {
    return <VoiceMessageBubble uri={uri} loading={loading} isMine={isMine} />;
  }

  // Generic file
  return (
    <View
      className={`flex-row items-center px-3 py-3 ${
        isMine ? "bg-ink/20" : "bg-paper-warm/60"
      } m-1`}
    >
      <View
        className={`w-10 h-10 items-center justify-center ${
          isMine ? "bg-cream/20" : "bg-paper-light"
        }`}
      >
        <Ionicons
          name="document-outline"
          color={isMine ? creamOnDark.DEFAULT : feed.ink}
          size={20}
        />
      </View>
      <View className="flex-1 ml-3">
        <Text
          className={`font-semibold text-sm ${isMine ? "text-cream" : "text-ink"}`}
          numberOfLines={1}
        >
          {attachment.filename ?? "Bestand"}
        </Text>
        <Text
          className={`text-xs ${isMine ? "text-cream-muted" : "text-ink-muted"}`}
        >
          {(attachment.size / 1024).toFixed(0)} KB
        </Text>
      </View>
      {uri && (
        <Pressable
          hitSlop={8}
          onPress={() =>
            Platform.OS === "web"
              ? downloadBlobUri(uri!, attachment.filename ?? "bestand")
              : Sharing.shareAsync(uri!, { mimeType: attachment.mime_type ?? undefined, dialogTitle: attachment.filename ?? undefined }).catch(() => {})
          }
          className="ml-2 p-2"
        >
          <Ionicons
            name="download-outline"
            color={isMine ? creamOnDark.DEFAULT : feed.ink}
            size={18}
          />
        </Pressable>
      )}
    </View>
  );
}

// ─── Inline chat kaarten voor call-plan en poll berichten ────────────────────

/**
 * Wat een poll- of belafspraakkaart toont zolang hij er niet is.
 *
 * Dit was altijd een draaiend wieltje — ook als het ophalen mislukte of de
 * kaart verwijderd was, en dan draaide hij voor altijd. Nu: laden, een fout
 * met "Opnieuw", of een regel dat hij weg is.
 */
function ChatCardPlaceholder({
  isMine,
  state,
  onRetry,
  goneText,
}: {
  isMine: boolean;
  state: "loading" | "error" | "gone";
  onRetry: () => void;
  goneText: string;
}) {
  return (
    <View
      className={`mx-3 mb-1 ${isMine ? "self-end" : "self-start"}`}
      style={{
        width: "85%",
        maxWidth: BUBBLE_MAX_W,
        paddingHorizontal: space.md,
        paddingVertical: space.md,
        borderWidth: FEED_BORDER,
        borderColor: rule.soft,
      }}
    >
      {state === "loading" ? (
        <ActivityIndicator size="small" color={feed.inkDim} />
      ) : state === "gone" ? (
        <Text style={[feedType.body, { color: feed.inkDim }]}>{goneText}</Text>
      ) : (
        <View className="flex-row items-center" style={{ gap: space.sm }}>
          <Text style={[feedType.body, { color: feed.inkDim, flex: 1 }]}>
            Kon niet geladen worden.
          </Text>
          <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
            <Text style={[feedType.label, { color: feed.ink, fontWeight: "700", textDecorationLine: "underline" }]}>
              Opnieuw
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function ChatCallPlanCard({
  callPlanId,
  senderName,
  isMine,
}: {
  callPlanId: string;
  senderName: string;
  isMine: boolean;
}) {
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const [saving, setSaving] = useState<string | null>(null);

  const toast = useToast();

  const { data: plan, refetch, isError, isSuccess } = useQuery({
    queryKey: ["call-plan", callPlanId],
    queryFn: () => getCallPlanWithDetails(callPlanId),
  });

  if (!plan) {
    return (
      <ChatCardPlaceholder
        isMine={isMine}
        state={isError ? "error" : isSuccess ? "gone" : "loading"}
        onRetry={() => refetch()}
        goneText="Deze belafspraak bestaat niet meer."
      />
    );
  }

  const bestSlot = [...plan.slots].sort((a, b) => b.yes_voters.length - a.yes_voters.length)[0];

  async function toggleSlot(slotId: string, currentlyYes: boolean) {
    setSaving(slotId);
    try {
      await voteCallPlanSlot({ slotId, userId: myUserId, available: !currentlyYes });
      // Het vakje vult zich na de herlading; de tik zegt al dat het telt.
      if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
      refetch();
    } catch {
      // Was stil: het vakje knipperde en bleef zoals het was.
      toast.error("Je keuze kon niet bewaard worden.", {
        action: { label: "Opnieuw", onPress: () => toggleSlot(slotId, currentlyYes) },
      });
    } finally {
      setSaving(null);
    }
  }

  return (
    /**
     * Een belafspraak als opgemaakt blok, niet als widget.
     *
     * Hier stond een gevuld paneel met daarin gevulde vakjes: het gekozen
     * tijdslot in lichtblauw met blauwe tekst, de tellers in teal, en een
     * "Agenda"-knop in nóg een groen. Vier kleuren en drie vullingen in een
     * kaart van tien regels, en geen van die kleuren staat in het palet —
     * blauw is hier het merk en verder niets (DESIGN.md §2).
     *
     * Nu draagt de vorm het: één kader, een rubriek met een lijn eronder,
     * en de tijdsloten als rijen tussen haarlijnen. Wat jíj hebt aangevinkt
     * is gevuld in plaats van gekleurd — vol of leeg is het enige verschil
     * dat je uit een ooghoek nog leest, dezelfde regel als bij de
     * reactiepillen.
     */
    <View
      className={`mx-3 mb-1 ${isMine ? "self-end" : "self-start"}`}
      style={{
        width: "90%",
        maxWidth: BUBBLE_MAX_W,
        borderWidth: FEED_BORDER,
        borderColor: feed.ink,
      }}
    >
      <View style={{ paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm }}>
        <View className="flex-row items-center" style={{ gap: 6, marginBottom: 6 }}>
          <Ionicons name="videocam-outline" color={flameDeep} size={13} />
          <Text style={[feedType.kicker, { color: flameDeep, letterSpacing: 0.55 }]}>
            BELAFSPRAAK
          </Text>
        </View>
        <Text
          style={[feedType.tile, { color: feed.ink }]}
          numberOfLines={2}
        >
          {plan.title}
        </Text>
        {plan.description ? (
          <Text
            style={[feedType.body, { color: feed.inkDim, marginTop: 2 }]}
            numberOfLines={2}
          >
            {plan.description}
          </Text>
        ) : null}
      </View>

      {/* De sloten: rijen tussen lijnen. De bovenste lijn is zwaarder —
          die scheidt de kop van de keuze, de lijnen daarbinnen scheiden
          alleen de rijen onderling (DESIGN.md §4). */}
      <View style={{ borderTopWidth: FEED_BORDER, borderTopColor: feed.ink }}>
        {plan.slots.slice(0, 4).map((slot, i) => {
          const myVote = slot.yes_voters.includes(myUserId);
          const isBest = slot.id === bestSlot?.id && bestSlot.yes_voters.length > 0;
          const isSaving = saving === slot.id;
          const onDark = myVote ? creamOnDark.DEFAULT : feed.ink;
          const onDarkDim = myVote ? creamOnDark.muted : feed.inkDim;
          return (
            <Pressable
              key={slot.id}
              onPress={() => toggleSlot(slot.id, myVote)}
              disabled={!!isSaving}
              className="flex-row items-center"
              style={{
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                backgroundColor: myVote ? feed.ink : "transparent",
                opacity: isSaving ? 0.5 : 1,
                ...(i === 0
                  ? {}
                  : { borderTopWidth: FEED_BORDER, borderTopColor: rule.soft }),
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[feedType.label, { fontSize: 13, fontWeight: "700", color: onDark }]}>
                  {new Date(slot.starts_at).toLocaleDateString(NL, { weekday: "short", day: "numeric", month: "short" })}
                </Text>
                <Text style={[feedType.label, { color: onDarkDim, marginTop: 1 }]}>
                  {new Date(slot.starts_at).toLocaleTimeString(NL, { hour: "2-digit", minute: "2-digit" })} – {new Date(slot.ends_at).toLocaleTimeString(NL, { hour: "2-digit", minute: "2-digit" })}
                </Text>
              </View>
              {/* Wie kan, en of dit de winnaar is. Het cijfer is de
                  hoofdzaak, "beste" het bijschrift eronder. */}
              <View className="items-end" style={{ marginLeft: space.sm }}>
                <Text style={[feedType.label, { fontSize: 13, fontWeight: "700", color: onDark }]}>
                  {`${slot.yes_voters.length} ✓`}
                </Text>
                {isBest ? (
                  <Text
                    style={[
                      feedType.kicker,
                      { color: myVote ? creamOnDark.soft : flameDeep, marginTop: 1 },
                    ]}
                  >
                    BESTE
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
        {plan.slots.length > 4 && (
          <Text
            style={[
              feedType.label,
              {
                color: feed.inkDim,
                textAlign: "center",
                paddingVertical: space.sm,
                borderTopWidth: FEED_BORDER,
                borderTopColor: rule.soft,
              },
            ]}
          >
            {`+${plan.slots.length - 4} meer opties`}
          </Text>
        )}
      </View>

      {/* De voet: wat je hier kunt doen, en de ene uitgang. Een regel en
          geen kader — dezelfde vorm als "Openen ↗" onder een bron. */}
      <View
        className="flex-row items-center justify-between"
        style={{
          paddingHorizontal: space.md,
          paddingVertical: space.sm,
          gap: space.sm,
          borderTopWidth: FEED_BORDER,
          borderTopColor: feed.ink,
        }}
      >
        <Text style={[feedType.label, { color: feed.inkDim, flex: 1 }]} numberOfLines={1}>
          Tik om beschikbaarheid aan te geven
        </Text>
        {bestSlot && bestSlot.yes_voters.length > 0 && (
          <Pressable
            onPress={() => {
              const { downloadCalendarEvent } = require("@/lib/calendar");
              downloadCalendarEvent({
                title: plan.title,
                description: plan.description ?? undefined,
                startsAt: new Date(bestSlot.starts_at),
                endsAt: new Date(bestSlot.ends_at),
              });
            }}
            hitSlop={8}
          >
            <Text style={[feedType.label, { color: flameDeep, fontWeight: "700" }]}>
              In agenda ↗
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function ChatPollCard({
  pollId,
  senderName,
  isMine,
}: {
  pollId: string;
  senderName: string;
  isMine: boolean;
}) {
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const [voting, setVoting] = useState(false);

  const toast = useToast();

  const { data: poll, refetch, isError, isSuccess } = useQuery({
    queryKey: ["poll", pollId],
    queryFn: () => getPollWithDetails(pollId, myUserId),
  });

  if (!poll) {
    return (
      <ChatCardPlaceholder
        isMine={isMine}
        state={isError ? "error" : isSuccess ? "gone" : "loading"}
        onRetry={() => refetch()}
        goneText="Deze poll bestaat niet meer."
      />
    );
  }

  const showResults = !!poll.my_vote_option_id || (poll.ends_at ? new Date(poll.ends_at) < new Date() : false);

  async function handleVote(optionId: string) {
    if (voting || showResults) return;
    setVoting(true);
    try {
      // Via vote_poll_option (0085): gesloten polls en één keuze worden daar bewaakt.
      const r = await votePollOption(optionId);
      if (r === "voted" && poll!.user_id !== myUserId) {
        createNotification({ userId: poll!.user_id, actorId: myUserId, type: "vote_on_poll", pollId: poll!.id });
      }
      if (r === "closed") toast.error("Deze poll is gesloten.");
      else if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
      refetch();
    } catch {
      // Was stil: je tikte, er gebeurde niets, en je wist niet of het telde.
      toast.error("Je stem kon niet bewaard worden.", {
        action: { label: "Opnieuw", onPress: () => handleVote(optionId) },
      });
    } finally {
      setVoting(false);
    }
  }

  return (
    /**
     * Dezelfde opbouw als de belafspraak hiernaast: één kader, een rubriek
     * met een lijn eronder, en de opties als rijen tussen haarlijnen.
     *
     * De uitslagbalk was een gestapeld vlakje op vier losse hexwaarden
     * (`#D4622012`, `#1A160E08`) die in de lichte stand niet meeschoven.
     * Het is nu de flame-kleur op lage dekking uit hetzelfde palet, en de
     * optie waar jij op stemde is gevuld in plaats van gekleurd.
     */
    <View
      className={`mx-3 mb-1 ${isMine ? "self-end" : "self-start"}`}
      style={{
        width: "90%",
        maxWidth: BUBBLE_MAX_W,
        borderWidth: FEED_BORDER,
        borderColor: feed.ink,
      }}
    >
      <View style={{ paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm }}>
        <View className="flex-row items-center" style={{ gap: 6, marginBottom: 6 }}>
          <Ionicons name="bar-chart-outline" color={flameDeep} size={13} />
          <Text style={[feedType.kicker, { color: flameDeep, letterSpacing: 0.55 }]}>
            PEILING
          </Text>
        </View>
        <Text style={[feedType.tile, { color: feed.ink }]} numberOfLines={3}>
          {poll.question}
        </Text>
      </View>

      <View style={{ borderTopWidth: FEED_BORDER, borderTopColor: feed.ink }}>
        {poll.options.map((option, i) => {
          const pct = poll.total_votes > 0 ? Math.round((option.vote_count / poll.total_votes) * 100) : 0;
          const isMyVote = poll.my_vote_option_id === option.id;
          const divider = i === 0 ? {} : { borderTopWidth: FEED_BORDER, borderTopColor: rule.soft };

          if (showResults) {
            return (
              <View
                key={option.id}
                className="flex-row items-center"
                style={{
                  paddingHorizontal: space.md,
                  paddingVertical: space.sm,
                  overflow: "hidden",
                  ...divider,
                }}
              >
                {/* De balk is de uitslag zelf, geen versiering: hij loopt
                    tot waar het percentage staat en verder niet. */}
                <View
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${pct}%`,
                    /**
                     * Het lichtste gewicht dat het palet kent (`postRule`,
                     * inkt op ~20%). Zwaarder en de tekst erop verliest
                     * zijn contrast; dat gebeurde met de losse hexwaarden
                     * die hier stonden, in de lichte stand.
                     */
                    backgroundColor: isMyVote
                      ? color("flame", "postRule")
                      : color("ink", "postRule"),
                  }}
                />
                <Text
                  style={[
                    feedType.label,
                    { fontSize: 13, flex: 1, color: feed.ink, fontWeight: isMyVote ? "700" : "600" },
                  ]}
                  numberOfLines={2}
                >
                  {option.label}
                </Text>
                <Text
                  style={[
                    feedType.label,
                    { fontSize: 13, fontWeight: "700", color: isMyVote ? flameDeep : feed.inkDim, marginLeft: space.sm },
                  ]}
                >
                  {`${pct}%`}
                </Text>
              </View>
            );
          }

          return (
            <Pressable
              key={option.id}
              onPress={() => handleVote(option.id)}
              style={({ pressed }) => ({
                paddingHorizontal: space.md,
                paddingVertical: space.sm,
                backgroundColor: pressed ? feed.ink : "transparent",
                ...divider,
              })}
            >
              {({ pressed }) => (
                <Text
                  style={[
                    feedType.label,
                    { fontSize: 13, color: pressed ? creamOnDark.DEFAULT : feed.ink },
                  ]}
                >
                  {option.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Text
        style={[
          feedType.label,
          {
            color: feed.inkDim,
            paddingHorizontal: space.md,
            paddingVertical: space.sm,
            borderTopWidth: FEED_BORDER,
            borderTopColor: feed.ink,
          },
        ]}
      >
        {`${poll.total_votes} ${poll.total_votes === 1 ? "stem" : "stemmen"}`}
      </Text>
    </View>
  );
}
