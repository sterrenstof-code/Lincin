import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";

import { confirm } from "./confirm";
import { supabase } from "./supabase/client";

/**
 * iOS notification categories — actieknoppen in de notificatie zelf.
 *
 * "message" categorie: "Beantwoorden"-knop opent direct de chat.
 * Roep dit aan bij app-start, samen met setupNotificationChannels.
 *
 * De Edge Function die pushes verstuurt moet `categoryIdentifier: "message"`
 * meesturen in de notification payload voor iOS.
 */
export async function setupNotificationCategories(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.setNotificationCategoryAsync("message", [
      {
        identifier: "reply",
        buttonTitle: "Beantwoorden",
        // Opent de app naar de juiste chat
        options: { opensAppToForeground: true },
      },
    ]);
    await Notifications.setNotificationCategoryAsync("friend_request", [
      {
        identifier: "view",
        buttonTitle: "Bekijken",
        options: { opensAppToForeground: true },
      },
    ]);
  } catch {
    /* Niet-fataal — notificaties werken zonder categorieën gewoon */
  }
}

/**
 * Maak de Android-notificatiekanalen aan. Op Android 8+ (API 26) worden
 * notificaties zonder kanaal stilletjes genegeerd. Veilig om meerdere keren
 * te aanroepen — Android negeert duplicaten.
 *
 * Roep dit aan bij app-start vóór de eerste push-registratie.
 */
export async function setupNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("messages", {
    name: "Berichten",
    description: "Notificaties voor nieuwe chatberichten.",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#E66B3F",
    sound: "default",
    enableVibrate: true,
    showBadge: true,
  });
  await Notifications.setNotificationChannelAsync("general", {
    name: "Algemeen",
    description: "Overige Lincin-meldingen (vriendschapsverzoeken, events).",
    importance: Notifications.AndroidImportance.DEFAULT,
    showBadge: true,
  });
}

/**
 * Configureer wat er gebeurt wanneer een notificatie binnenkomt terwijl de
 * app open is. Standaard tonen we de banner + speel het geluid niet
 * (gebruiker is al in de app, dus subtieler).
 */
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // Een bericht in het gesprek dat je nu voor je hebt: dat zie je al
    // binnenkomen. Een banner per bericht erbovenop was alleen ruis — en
    // een tik erop opende hetzelfde gesprek nog eens.
    const data = (notification.request.content.data ?? {}) as Record<string, unknown>;
    const here = isChatOnScreen(data.chat_id);
    return {
      shouldShowBanner: !here,
      shouldShowList: !here,
      shouldPlaySound: false,
      shouldSetBadge: false,
    };
  },
});

/**
 * Het gesprek dat nu op het scherm staat (app/chat/[id].tsx zet het bij
 * focus en haalt het weg bij blur). Eén waarde: er staat er hooguit één
 * vooraan, ook als er een tweede exemplaar onder in de stack leeft.
 */
let openChatId: string | null = null;

/** Zet het open gesprek; de teruggave haalt het weer weg (als het nog dit is). */
export function setOpenChat(chatId: string): () => void {
  openChatId = chatId;
  return () => {
    if (openChatId === chatId) openChatId = null;
  };
}

/** Staat dit gesprek nu vooraan? Neemt een id of een pad (`/chat/<id>`). */
export function isChatOnScreen(chatIdOrPath: unknown): boolean {
  if (!openChatId || typeof chatIdOrPath !== "string") return false;
  return chatIdOrPath === openChatId || chatIdOrPath === `/chat/${openChatId}`;
}

/**
 * Converteer de URL-safe base64 VAPID public key naar Uint8Array zoals de
 * browser PushManager dat verwacht als applicationServerKey.
 */
function vapidKeyToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * De publieke VAPID-sleutel.
 *
 * Twee bronnen, in volgorde: een omgevingsvariabele van de deploy, en
 * anders de waarde uit `app.config.ts`. Die tweede is er zodat een build
 * zonder extra configuratie tóch werkt — dat het er eerder alleen de eerste
 * was, is precies waarom web push nooit is aangegaan.
 */
function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

function vapidPublicKey(): string | null {
  const fromEnv = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;
  if (fromEnv) return fromEnv;
  const fromConfig = (Constants.expoConfig?.extra as any)?.vapidPublicKey;
  return typeof fromConfig === "string" && fromConfig.length > 0 ? fromConfig : null;
}

/**
 * Web Push registratie via de native browser Push API.
 * Bypassed expo-notifications — die is bedoeld voor native iOS/Android.
 *
 * Flow:
 *   1. Registreer service worker (/sw.js)
 *   2. Vraag Notification-permissie
 *   3. Abonneer via pushManager met VAPID public key
 *   4. Sla de subscription JSON op in user_devices
 *
 * iOS-noot: Web Push werkt op iOS 16.4+ MAAR enkel als de app geïnstalleerd
 * is als PWA (via "Zet op beginscherm"). In de browser zelf doet het niets.
 * De InstallBanner component begeleidt gebruikers hierin.
 */
async function registerWebPush(userId: string): Promise<string | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  if (!("PushManager" in window)) return null;

  const vapidKey = vapidPublicKey();
  if (!vapidKey) return null; // Web push uitgeschakeld op deze deploy

  try {
    // Registreer de SW. Als hij al actief is, krijg je de bestaande
    // registratie terug — geen dubbele installatie.
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
    });
    await navigator.serviceWorker.ready;

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;

    /**
     * Een abonnement van een andere sleutel eerst opzeggen.
     *
     * subscribe() is idempotent zolang de sleutel dezelfde is. Is hij dat
     * niet — het abonnement stamt van vóór de huidige VAPID-sleutel — dan
     * gooit subscribe() een InvalidStateError, en dat verdween hieronder in
     * de catch. Het oude abonnement bleef dus staan, en de pushdienst weigert
     * het (403 bij Google, VapidPkHashMismatch bij Apple): zo kreeg niemand
     * op een iPhone nog een melding. Opzeggen en opnieuw aanmelden lost het
     * op zonder dat iemand iets hoeft te doen; de toestemming blijft staan.
     */
    const appKey = vapidKeyToUint8Array(vapidKey);
    const existing = await registration.pushManager.getSubscription();
    if (existing && !sameKey(existing.options.applicationServerKey, appKey)) {
      await existing.unsubscribe();
    }
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appKey,
    });

    const subscriptionJson = JSON.stringify(subscription.toJSON());

    const { error } = await supabase.from("user_devices").upsert(
      {
        user_id: userId,
        push_token: subscriptionJson,
        platform: "web",
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "push_token" }
    );
    if (error) {
      console.warn("registerWebPush db error", error.message);
      return null;
    }
    await rememberPushToken(subscriptionJson);

    return subscription.endpoint;
  } catch (e) {
    console.warn("registerWebPush failed", e);
    return null;
  }
}

/**
 * Vraag permissie + registreer push token + sla op in user_devices.
 * Roep dit één keer per sessie aan, na succesvolle bootstrap.
 *
 * Op web: gebruikt de native browser Push API + VAPID (zie registerWebPush).
 * Op iOS/Android: gebruikt Expo push tokens via Expo's push service.
 */
export async function registerPushToken(userId: string, opts: { ask?: boolean } = {}): Promise<string | null> {
  // Web: volledig eigen pad via browser Push API.
  if (Platform.OS === "web") {
    return registerWebPush(userId);
  }

  // Native: expo-notifications werkt niet op simulators.
  if (!Device.isDevice) return null;

  // Het venster van het systeem komt alleen na `offerPushOnce` (ask: true):
  // op iOS krijg je die vraag maar één keer.
  const settings = await Notifications.getPermissionsAsync();
  let granted = settings.status === "granted";
  if (!granted && opts.ask) {
    const ask = await Notifications.requestPermissionsAsync();
    granted = ask.status === "granted";
  }
  if (!granted) return null;

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId;

    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResponse.data;
    if (!token) return null;

    const { error } = await supabase.from("user_devices").upsert(
      {
        user_id: userId,
        push_token: token,
        platform: Platform.OS === "ios" ? "ios" : "android",
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "push_token" }
    );
    if (error) {
      console.warn("registerPushToken db error", error.message);
      return null;
    }
    await rememberPushToken(token);

    return token;
  } catch (e) {
    console.warn("registerPushToken failed", e);
    return null;
  }
}

const PUSH_TOKEN_KEY = "lincin-push-token";

async function rememberPushToken(token: string): Promise<void> {
  await AsyncStorage.setItem(PUSH_TOKEN_KEY, token).catch(() => {});
}

/**
 * Bij uitloggen: dit toestel niet meer aan dit account koppelen.
 *
 * Het pushtoken hoort bij de installatie, niet bij de persoon. Bleef de rij
 * staan, dan kreeg wie hierna op dit toestel inlogde de meldingen van de
 * vorige (met namen van afzenders), en mislukte zijn eigen registratie: de
 * rij is van een ander en RLS laat hem die niet overnemen. Moet vóór
 * `auth.signOut`, want daarna mag je je eigen rij niet meer wissen.
 */
export async function forgetPushToken(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (!token) return;
    const { error } = await supabase.from("user_devices").delete().eq("push_token", token);
    if (!error) await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {
    // Offline: de rij blijft, en de volgende aanmelding probeert het opnieuw.
  }
}

const OFFER_KEY = (userId: string) => `lincin-push-offer:${userId}`;
const OFFER_AGAIN_MS = 7 * 24 * 3_600_000;
const OFFER_MAX = 3;

/**
 * Meldingen aanbieden, de gebruikelijke manier (nov 2026). Eerst onze eigen
 * vraag met uitleg; pas bij "Zet aan" het venster van het systeem. Op iOS
 * mag dat venster maar één keer: een "nee" daar is voorgoed, tenzij je zelf
 * naar Instellingen gaat. Zo verspillen we hem niet aan iemand die de app
 * net opent en nog niet weet waarvoor.
 *
 * "Later": na een week nog eens, hoogstens drie keer. Al toegestaan: meteen
 * registreren. Al geweigerd in het systeem: niets meer vragen.
 */
export async function offerPushOnce(userId: string): Promise<void> {
  if (Platform.OS === "web" || !Device.isDevice) return;
  try {
    const settings = await Notifications.getPermissionsAsync();
    if (settings.status === "granted") {
      await registerPushToken(userId);
      return;
    }
    if (!settings.canAskAgain) return;
    const raw = await AsyncStorage.getItem(OFFER_KEY(userId));
    const seen: { count: number; last: number } = raw ? JSON.parse(raw) : { count: 0, last: 0 };
    if (seen.count >= OFFER_MAX || Date.now() - seen.last < OFFER_AGAIN_MS) return;
    const yes = await confirm(
      "Meldingen aanzetten?",
      "Dan weet je wanneer een vriend je een bericht stuurt, op je bijdrage reageert of je wil toevoegen. Geen reclame, geen samenvattingen. Je telefoon vraagt het hierna nog één keer.",
      { affirmativeLabel: "Zet aan" },
    );
    if (yes) await registerPushToken(userId, { ask: true });
    else await AsyncStorage.setItem(OFFER_KEY(userId), JSON.stringify({ count: seen.count + 1, last: Date.now() }));
  } catch {
    // Niet aangeboden: volgende keer opnieuw.
  }
}

/**
 * Een meldingsschakelaar in Instellingen aangezet: dat is een duidelijke
 * ja, dus meteen het systeemvenster. Weigerde je eerder in het systeem,
 * dan kan alleen Instellingen van je telefoon het nog omzetten.
 */
export async function ensurePushPermission(userId: string): Promise<void> {
  if (Platform.OS === "web" || !Device.isDevice) return;
  const settings = await Notifications.getPermissionsAsync();
  if (settings.status === "granted") return void (await registerPushToken(userId));
  if (settings.canAskAgain) return void (await registerPushToken(userId, { ask: true }));
  const open = await confirm(
    "Meldingen staan uit",
    "Je telefoon blokkeert meldingen van Lincin. Zet ze aan in de instellingen van je telefoon.",
    { affirmativeLabel: "Open instellingen" },
  );
  if (open) await Linking.openSettings();
}

/**
 * Listener voor inkomende notificaties (native). Roep dit in een useEffect
 * aan en cleanup de returnwaarde. Op web worden taps afgehandeld via de
 * service worker (zie public/sw.js notificationclick + postMessage).
 */
/** Elke melding maar één keer openen (luisteraar én koude start). */
const handledResponses = new Set<string>();

export function addNotificationTapListener(
  onTap: (data: Record<string, any>) => void
) {
  if (Platform.OS === "web") return () => {};
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (handledResponses.has(id)) return;
    handledResponses.add(id);
    // "reply"-actie vanuit notificatie-center — zelfde navigatie als tap
    // (chat opent, gebruiker kan beantwoorden). Inline-send zonder app-open
    // vereist background task en is fase 2.
    onTap((response.notification.request.content.data ?? {}) as Record<string, any>);
  };
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  // Werd de app gestart door op een melding te tikken, dan was die tik er
  // al vóór deze luisteraar; hij staat dan klaar als "laatste antwoord".
  Notifications.getLastNotificationResponseAsync().then(handle, () => {});
  return () => sub.remove();
}

/** Het getal op het app-icoon (iOS, en Android-launchers die het tonen). */
export function setNativeBadge(count: number): void {
  if (Platform.OS === "web") return;
  Notifications.setBadgeCountAsync(Math.max(0, count)).catch(() => {});
}
