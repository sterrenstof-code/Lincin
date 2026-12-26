/**
 * Edge Function: send-push
 *
 * Verstuurt push-notificaties naar alle devices van de ontvanger(s).
 * Ondersteunt twee token-types:
 *   - Expo push tokens (native iOS/Android): naar exp.host
 *   - Web Push subscriptions (browser PWA): via VAPID naar de browser endpoint
 *
 * Triggeren via een Database Webhook (Supabase Studio → Database → Webhooks):
 *   - Table: messages,      Events: INSERT
 *   - Table: friendships,   Events: INSERT
 *   - Table: notifications, Events: INSERT   ← alles uit de meldingenlijst
 *
 * Die derde is de belangrijkste. De `notifications`-tabel is de enige bron
 * van waarheid voor wat er in de kring gebeurt: elke trigger uit
 * 0048_circle_notifications schrijft daarheen, en van daaruit gaat het in
 * één keer naar alle toestellen. Nieuwe meldingssoorten hoeven dus nooit
 * een eigen webhook — ze hebben alleen een regel in `NOTIFICATION_COPY`
 * hieronder nodig, en zonder die regel komen ze er nog steeds door met de
 * terugvalzin.
 *
 * Deploy:
 *   supabase functions deploy send-push --no-verify-jwt
 *
 * Required secrets (stel in via Supabase Studio → Edge Functions → Secrets):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (auto-injected)
 *   VAPID_PUBLIC_KEY     (zelfde waarde als EXPO_PUBLIC_VAPID_PUBLIC_KEY in de app)
 *   VAPID_PRIVATE_KEY    (geheim — nooit in de client)
 *   VAPID_SUBJECT        (mailto: of URL, bv. "mailto:tom@beyondesign.io")
 */

// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";
// @ts-ignore
import webpush from "https://esm.sh/web-push@3.6.7";

// @ts-ignore Deno
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
// @ts-ignore Deno
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
// @ts-ignore Deno
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:noreply@lincin.app";

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}

/** Een web push subscription zoals opgeslagen in user_devices.push_token. */
interface WebPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/**
 * Pushdiensten van de browsers. Een abonnement kiest iedereen zelf, dus
 * zonder deze lijst liet send-push onze servers naar elke https-host posten.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/,
  /\.push\.apple\.com$/,
  /\.notify\.windows\.com$/,
];

function isKnownPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && u.port === "" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/** Onderscheid web push subscriptions van Expo push tokens. */
function isWebPushSubscription(token: string): boolean {
  try {
    const obj = JSON.parse(token);
    return typeof obj?.endpoint === "string" && typeof obj?.keys?.auth === "string";
  } catch {
    return false;
  }
}

interface PushNotification {
  to: string;         // Expo push token OF JSON-string van web subscription
  title: string;
  body: string;
  data: Record<string, any>;
}

/** Stuur web push via VAPID naar één subscription. */
async function sendWebPush(
  subscriptionJson: string,
  title: string,
  body: string,
  data: Record<string, any>
): Promise<void> {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    console.warn("VAPID keys niet geconfigureerd — web push overgeslagen");
    return;
  }
  const subscription: WebPushSubscription = JSON.parse(subscriptionJson);
  if (!isKnownPushEndpoint(subscription.endpoint)) {
    throw Object.assign(new Error("onbekende pushdienst"), { statusCode: 410 });
  }
  const payload = JSON.stringify({ title, body, data });
  await webpush.sendNotification(subscription, payload);
}

// @ts-ignore Deno
// Alleen de database roept deze functie aan (server tot server): geen
// browser, dus geen CORS-toestemming voor andere sites.
const CORS_HEADERS: Record<string, string> = {};

/**
 * Wie mag deze functie aanroepen: alleen de drie database-webhooks
 * (on-message-insert, on-friendship-insert, on-notification-insert), die
 * de header `x-webhook-secret` meesturen. De functie staat op
 * --no-verify-jwt, dus zonder deze controle kon iedereen op internet een
 * push naar elke gebruiker sturen, met eigen tekst en uit naam van een
 * vriend. Ontbreekt het geheim (PUSH_WEBHOOK_SECRET), dan weigert hij alles.
 */
// @ts-ignore Deno
const WEBHOOK_SECRET: string = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";

function sameSecret(given: string | null): boolean {
  if (!WEBHOOK_SECRET || !given || given.length !== WEBHOOK_SECRET.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ WEBHOOK_SECRET.charCodeAt(i);
  return diff === 0;
}

/** Kort de tekst in op een woordgrens — een half woord leest slordig. */
function trim(text: string, max = 80): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut) + "…";
}

/**
 * Hoe je een vondst noemt op een vergrendelscherm.
 *
 * De titel van de bron gaat voor: bij een link of een boekfragment is
 * "Het schip der dwazen" herkenbaarder dan de toelichting die de deler er
 * zelf bij typte. Pas als er geen bron is, valt hij terug op wat er wél is.
 */
function describePost(post: Record<string, any> | null): string {
  if (!post) return "een vondst";
  const source = post.source_title
    ? post.source_author
      ? `${post.source_title} — ${post.source_author}`
      : post.source_title
    : null;
  const text = source ?? post.caption ?? post.body_text ?? null;
  if (text) return `„${trim(text, 60)}”`;
  return post.kind === "image" ? "een foto" : "een vondst";
}

/**
 * De zin onder de naam. De naam staat al in de titel, dus dit begint met
 * een werkwoord: "Sara" / "reageerde op je vondst".
 *
 * Een onbekende soort krijgt een terugvalzin in plaats van niets. Zo kan
 * er nooit een melding in de lijst staan die op het toestel stil blijft —
 * dat is precies het soort gat waar mensen het systeem om wantrouwen.
 */
function buildNotificationBody(args: {
  type: string;
  emoji: string | null;
  postLabel: string;
  commentBody: string | null;
  eventName: string;
  pollQuestion?: string | null;
  listTitle?: string | null;
}): string {
  const { type, emoji, postLabel, commentBody, eventName, pollQuestion, listTitle } = args;
  const said = commentBody ? `: „${trim(commentBody, 70)}”` : "";

  switch (type) {
    // ---- de kring rond een vondst (0048) ----
    case "friend_post":
      return `deelde een nieuwe vondst — ${postLabel}`;
    case "comment_on_post":
      return `reageerde op je vondst${said}`;
    case "comment_on_thread":
      return `reageerde ook op ${postLabel}${said}`;
    case "followed_post_comment":
      return `reageerde op een vondst die je volgt${said}`;
    case "post_boost":
      return "duwde je vondst omhoog";
    case "thread_boost":
      return `duwde ${postLabel} omhoog`;
    case "post_reaction":
      return emoji ? `${emoji} op je vondst` : "reageerde op je vondst";
    case "thread_reaction":
      return emoji ? `${emoji} op ${postLabel}` : `reageerde op ${postLabel}`;
    case "mention":
      return `noemde je${said}`;
    // ---- reacties op reacties (0084) ----
    case "comment_reply":
      return `antwoordde op je reactie${said}`;
    case "comment_like":
      return emoji && emoji !== "❤️" ? `${emoji} op je reactie` : "vond je reactie leuk";

    // ---- het bugbord (0049) ----
    case "bug_resolved":
      return "je bugmelding is afgehandeld";

    // ---- stemmingen, lijsten, calls ----
    case "friend_poll":
      return pollQuestion ? `vraagt: „${trim(pollQuestion, 70)}”` : "startte een poll";
    case "vote_on_poll":
      return pollQuestion ? `stemde op „${trim(pollQuestion, 60)}”` : "stemde op je stemming";
    case "vote_on_call":
      return "koos een tijdslot voor je call";
    case "invited_to_list":
      return listTitle ? `nodigde je uit voor „${trim(listTitle, 60)}”` : "nodigde je uit voor een lijst";
    case "invited_to_call":
      return "nodigde je uit voor een videocall";

    // ---- events ----
    case "event_join":
      return `nam deel aan ${eventName}`;
    case "event_join_request":
      return `vraagt toegang tot ${eventName}`;
    case "event_join_approved":
      return `liet je toe tot ${eventName}`;
    case "event_contribution":
      return `plaatste iets in ${eventName}`;

    default:
      return "deed iets in je kring";
  }
}


// ---------------------------------------------------------------
// Instellingen en bundelen (HANDOFF okt 2026: "Pushmeldingen … gebundeld
// … Instelbaar in Instellingen")
// ---------------------------------------------------------------
//
// De webhooks die deze functie aanroepen (on-message-insert,
// on-friendship-insert, on-notification-insert) staan in Supabase Studio
// en níet in een migratie: ze dragen de service-sleutel in hun headers, en
// die hoort niet in git.

type PushCategory = "messages" | "likes" | "comments" | "mentions" | "posts" | "other";

/** Welke soort melding dit is, voor de schakelaars in Instellingen. */
function categoryOf(type: string): PushCategory {
  if (type === "post_reaction" || type === "thread_reaction" || type === "comment_like") return "likes";
  if (type === "comment_on_post" || type === "comment_on_thread" || type === "comment_reply" || type === "followed_post_comment") return "comments";
  if (type === "mention") return "mentions";
  if (type === "friend_post" || type === "friend_poll") return "posts";
  return "other";
}

/** Is het nu tussen 22:00 en 07:00 in de tijdzone van de ontvanger? */
function inQuietHours(tz: string | undefined): boolean {
  try {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz || "Europe/Brussels" }).format(new Date()),
    );
    return hour >= 22 || hour < 7;
  } catch {
    return false;
  }
}

/**
 * Wie van deze ontvangers deze soort melding wil krijgen.
 *   - `push.<soort>` false: uit (alles staat standaard aan)
 *   - `pushNew` false: geen meldingen over nieuwe bijdragen (bestond al)
 *   - `quiet` aan: stil tussen 22:00 en 07:00 — behalve berichten, die
 *     "komen wel binnen" (zo staat het in Instellingen)
 */
async function allowedRecipients(admin: any, userIds: string[], category: PushCategory): Promise<Set<string>> {
  const ok = new Set(userIds);
  if (userIds.length === 0) return ok;
  const { data } = await admin.from("user_prefs").select("user_id, prefs").in("user_id", userIds);
  for (const row of data ?? []) {
    const p = (row.prefs ?? {}) as Record<string, any>;
    const push = (p.push ?? {}) as Record<string, any>;
    if (push[category] === false) ok.delete(row.user_id);
    if (category === "posts" && p.pushNew === false) ok.delete(row.user_id);
    if (category !== "messages" && p.quiet === true && inQuietHours(p.tz)) ok.delete(row.user_id);
  }
  return ok;
}

/** "vonden je bijdrage leuk": wat meerdere mensen samen deden. */
function bundledBody(type: string, postLabel: string): string | null {
  switch (type) {
    case "post_reaction": return "vonden je vondst leuk";
    case "thread_reaction": return `reageerden op ${postLabel}`;
    case "comment_like": return "vonden je reactie leuk";
    case "comment_on_post": return "reageerden op je vondst";
    case "comment_on_thread": return `reageerden ook op ${postLabel}`;
    case "comment_reply": return "antwoordden op je reactie";
    case "vote_on_poll": return "stemden op je poll";
    case "post_boost": return "duwden je vondst omhoog";
    default: return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: CORS_HEADERS });
  }
  if (!sameSecret(req.headers.get("x-webhook-secret"))) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const payload = await req.json();
    const table: string = payload.table;
    const record: Record<string, any> = payload.record ?? {};

    const admin = createClient(
      // @ts-ignore Deno
      Deno.env.get("SUPABASE_URL")!,
      // @ts-ignore Deno
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let notifications: PushNotification[] = [];

    if (table === "messages") {
      const chatId = record.chat_id;
      const senderId = record.sender_id;

      const { data: chat } = await admin
        .from("chats")
        .select("id, type, name")
        .eq("id", chatId)
        .maybeSingle();
      if (!chat) return new Response("chat not found", { status: 200 });

      const { data: members } = await admin
        .from("chat_members")
        .select("user_id")
        .eq("chat_id", chatId)
        .neq("user_id", senderId);
      const allRecipients = (members ?? []).map((m: any) => m.user_id);
      const allowed = await allowedRecipients(admin, allRecipients, "messages");
      const recipientIds = allRecipients.filter((id: string) => allowed.has(id));
      if (recipientIds.length === 0) return new Response("no recipients", { status: 200 });

      // Gebundeld per gesprek: hoeveel er sinds je laatste keer lezen
      // binnenkwamen. "3 nieuwe berichten" vervangt de vorige melding van
      // dit gesprek (zelfde tag) in plaats van er een vierde bij te zetten.
      const { data: reads } = await admin
        .from("chat_members")
        .select("user_id, last_read_at")
        .eq("chat_id", chatId)
        .in("user_id", recipientIds);
      const unreadFor = new Map<string, number>();
      await Promise.all(
        (reads ?? []).map(async (r: any) => {
          let q = admin.from("messages").select("id", { count: "exact", head: true }).eq("chat_id", chatId).neq("sender_id", r.user_id);
          if (r.last_read_at) q = q.gt("created_at", r.last_read_at);
          const { count } = await q;
          unreadFor.set(r.user_id, count ?? 1);
        }),
      );

      const { data: sender } = await admin
        .from("profiles")
        .select("display_name, username")
        .eq("id", senderId)
        .maybeSingle();
      const senderName = sender?.display_name ?? sender?.username ?? "Iemand";

      const { data: devices } = await admin
        .from("user_devices")
        .select("push_token, user_id")
        .in("user_id", recipientIds);

      const title =
        chat.type === "group"
          ? `${senderName} in ${chat.name ?? "groep"}`
          : senderName;

      notifications = (devices ?? []).map((d: any) => {
        const n = unreadFor.get(d.user_id) ?? 1;
        return {
          to: d.push_token,
          title,
          // De inhoud is versleuteld; de server kan hem niet tonen.
          body: n > 1 ? `${n} nieuwe berichten` : "Nieuw bericht",
          data: { chat_id: chatId, type: "message", tag: `chat-${chatId}` },
        };
      });
    } else if (table === "friendships") {
      if (record.status !== "pending") {
        return new Response("not a new request", { status: 200 });
      }
      const requesterId = record.requester_id;
      const addresseeId = record.addressee_id;

      const { data: requester } = await admin
        .from("profiles")
        .select("display_name, username")
        .eq("id", requesterId)
        .maybeSingle();
      const name = requester?.display_name ?? requester?.username ?? "Iemand";

      // Dezelfde schakelaars als de andere meldingen: wie "overig" uit heeft
      // of in de stille uren zit, krijgt het verzoek pas in de app te zien.
      const allowed = await allowedRecipients(admin, [addresseeId], categoryOf("friend_request"));
      if (!allowed.has(addresseeId)) return new Response("muted by prefs", { status: 200 });

      const { data: devices } = await admin
        .from("user_devices")
        .select("push_token")
        .eq("user_id", addresseeId);

      notifications = (devices ?? []).map((d: any) => ({
        to: d.push_token,
        title: "Nieuw vriendschapsverzoek",
        body: `${name} wil je toevoegen op Lincin.`,
        // Een tik opent de linc-verzoeken (app/(app)/friends.tsx), niet de feed.
        data: { type: "friend_request", path: "/friends", tag: `friend-${requesterId}` },
      }));
    } else if (table === "notifications") {
      const recipientId = record.user_id;
      const actorId = record.actor_id;
      const type: string = record.type;
      if (!recipientId || !actorId) {
        return new Response("incomplete notification", { status: 200 });
      }

      const allowed = await allowedRecipients(admin, [recipientId], categoryOf(type));
      if (!allowed.has(recipientId)) return new Response("muted by prefs", { status: 200 });

      const { data: devices } = await admin
        .from("user_devices")
        .select("push_token")
        .eq("user_id", recipientId);
      if (!devices || devices.length === 0) {
        return new Response("no devices", { status: 200 });
      }

      // Gebundeld: hoeveel verschillende mensen hetzelfde deden met
      // hetzelfde (nog ongelezen, laatste etmaal). "Noor en 2 anderen
      // vonden je vondst leuk" in plaats van drie losse meldingen.
      let others = 0;
      {
        let q = admin
          .from("notifications")
          .select("actor_id")
          .eq("user_id", recipientId)
          .eq("type", type)
          .eq("read", false)
          .gt("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
        if (record.post_id) q = q.eq("post_id", record.post_id);
        else if (record.poll_id) q = q.eq("poll_id", record.poll_id);
        if (type === "comment_like" && record.entity_comment_id) q = q.eq("entity_comment_id", record.entity_comment_id);
        const { data: same } = await q;
        const actors = new Set((same ?? []).map((r: any) => r.actor_id).filter(Boolean));
        actors.delete(actorId);
        others = actors.size;
      }

      // Alle context in één ronde: wie het deed, waarover het gaat.
      const [actorRes, postRes, commentRes, eventRes, pollRes, callRes, listRes] = await Promise.all([
        admin
          .from("profiles")
          .select("display_name, username")
          .eq("id", actorId)
          .maybeSingle(),
        record.post_id
          ? admin
              .from("posts")
              .select("kind, caption, source_title, source_author, body_text")
              .eq("id", record.post_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        record.entity_comment_id
          ? admin
              .from("entity_comments")
              .select("body")
              .eq("id", record.entity_comment_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        record.event_id
          ? admin
              .from("events")
              .select("name")
              .eq("id", record.event_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        record.poll_id
          ? admin.from("polls").select("question").eq("id", record.poll_id).maybeSingle()
          : Promise.resolve({ data: null }),
        record.call_plan_id
          ? admin.from("call_plans").select("title, chat_id").eq("id", record.call_plan_id).maybeSingle()
          : Promise.resolve({ data: null }),
        record.list_id
          ? admin.from("shared_lists").select("title").eq("id", record.list_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const pollQuestion: string | null = (pollRes as any)?.data?.question ?? null;
      const listTitle: string | null = (listRes as any)?.data?.title ?? null;
      const callChatId: string | null = (callRes as any)?.data?.chat_id ?? null;

      // Waar een tik naartoe gaat. Eén plek, zodat de service worker en de
      // native app niet elk hun eigen lijst bijhouden (die kenden alleen
      // gesprek, bijdrage en event — een poll opende de app op de feed).
      // Over een reactie: de draad open en de reactie even gemarkeerd (0084).
      const c = record.entity_comment_id ? `?c=${record.entity_comment_id}` : "";
      const path = record.event_id
        ? `/event/${record.event_id}`
        : record.post_id
          ? `/post/${record.post_id}${c}`
          : record.poll_id
            ? `/poll/${record.poll_id}${c}`
            : record.list_id
              ? `/list/${record.list_id}`
              : callChatId
                ? `/chat/${callChatId}`
                : record.bug_report_id
                  ? "/bugs"
                  : "/notifications";

      const actorName =
        (actorRes as any)?.data?.display_name ??
        (actorRes as any)?.data?.username ??
        "Iemand";
      const post = (postRes as any)?.data ?? null;
      const commentBody = (commentRes as any)?.data?.body ?? null;
      const eventName = (eventRes as any)?.data?.name ?? "een event";

      const body = buildNotificationBody({
        type,
        // `detail` is bij een reactie de emoji: nooit meer dan een paar tekens.
        emoji: typeof record.detail === "string" ? record.detail.slice(0, 16) : null,
        postLabel: describePost(post),
        commentBody,
        eventName,
        pollQuestion,
        listTitle,
      });

      const bundled = others > 0 ? bundledBody(type, describePost(post)) : null;
      const tag = `${type}-${record.post_id ?? record.poll_id ?? record.event_id ?? record.entity_comment_id ?? record.id}`;
      notifications = devices.map((d: any) => ({
        to: d.push_token,
        title: bundled ? `${actorName} en ${others} ${others === 1 ? "ander" : "anderen"}` : actorName,
        body: bundled ?? body,
        data: {
          type,
          path,
          tag,
          notification_id: record.id,
          ...(record.post_id ? { post_id: record.post_id } : {}),
          ...(record.event_id ? { event_id: record.event_id } : {}),
          ...(record.bug_report_id ? { bug_report_id: record.bug_report_id } : {}),
        },
      }));
    } else {
      return new Response("unsupported table", { status: 200 });
    }

    if (notifications.length === 0) {
      return new Response("nothing to send", { status: 200 });
    }

    // Splits in Expo tokens vs web push subscriptions.
    const expoNotifications = notifications.filter(
      (n) => !isWebPushSubscription(n.to)
    );
    const webNotifications = notifications.filter(
      (n) => isWebPushSubscription(n.to)
    );

    const results: Record<string, any> = {};

    // --- Expo push (native iOS/Android) ---
    if (expoNotifications.length > 0) {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
        },
        body: JSON.stringify(
          expoNotifications.map((n) => {
            // De kanalen (Android) en knoppen (iOS) die de app zelf aanmaakt
            // in lib/push.ts; zonder deze velden viel alles in Expo's
            // standaardkanaal en verscheen "Beantwoorden" nooit.
            const type = (n.data as { type?: string } | undefined)?.type;
            const message = type === "message";
            return {
              to: n.to,
              title: n.title,
              body: n.body,
              data: n.data,
              sound: "default",
              channelId: message ? "messages" : "general",
              priority: message ? "high" : "default",
              ...(type === "message" || type === "friend_request" ? { categoryId: type } : {}),
            };
          })
        ),
      });
      results.expo = await response.json();
    }

    // --- Web push (PWA) ---
    if (webNotifications.length > 0) {
      const webResults = await Promise.allSettled(
        webNotifications.map((n) =>
          sendWebPush(n.to, n.title, n.body, n.data)
        )
      );
      /**
       * 404 en 410 zeggen: dit abonnement bestaat niet meer (browser
       * gewist, PWA opnieuw geïnstalleerd, toestemming ingetrokken). Die
       * rij blijft anders eeuwig staan en faalt bij élke melding opnieuw —
       * zo stonden er tien dode naast één levende voor dezelfde persoon.
       * De statuscode staat in het resultaat; "Received unexpected response
       * code" alleen zei niet wát er misging.
       */
      const dead: string[] = [];
      results.web = webResults.map((r, i) => {
        if (r.status === "fulfilled") return "ok";
        const code = r.reason?.statusCode;
        const body0 = typeof r.reason?.body === "string" ? r.reason.body : "";
        // Ook een abonnement van een oude VAPID-sleutel is voorgoed dood
        // (403 bij Google, 400 VapidPkHashMismatch bij Apple). De app meldt
        // zich bij de volgende keer openen opnieuw aan met de goede sleutel.
        const wrongKey = code === 403 || body0.includes("VapidPkHashMismatch");
        if (code === 404 || code === 410 || wrongKey) dead.push(webNotifications[i].to);
        return code ? `${code} ${body0.slice(0, 120)}`.trim() : r.reason?.message ?? "error";
      });
      if (dead.length) {
        // Eén voor één: .in() zet aanhalingstekens rond waarden met komma's
        // maar ontsnapt die in de JSON zelf niet, dus dat filter faalde.
        await Promise.all(dead.map((t) => admin.from("user_devices").delete().eq("push_token", t)));
        results.pruned = dead.length;
      }
    }

    return new Response(JSON.stringify({ ok: true, ...results }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: (e as Error).message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
