/**
 * De uitnodiging die je nog niet kon aannemen.
 *
 * ---------------------------------------------------------------
 * WAAROM DIT ER IS
 * ---------------------------------------------------------------
 * `/e/{code}` is de enige link die deze app naar buiten stuurt naar iemand
 * die er misschien nog niet in zit — dat is letterlijk waar hij voor
 * bedoeld is. En precies in dat geval ging hij verloren.
 *
 * Het scherm stuurde je bij een lege sessie door naar
 * `/(auth)/login?event=CODE`, met de opmerking "bewaar code voor na login
 * (eenvoudig: in URL via redirect)". Alleen: niets las die parameter ooit
 * uit. Het inlogscherm kent hem niet, `app/index.tsx` kent hem niet, en na
 * het inloggen vervangt de router de URL. Je kwam dus binnen op een lege
 * feed, en het event waarvoor je uitgenodigd was bestond nergens meer —
 * geen melding, geen spoor, en de link was eenmalig doorgestuurd.
 *
 * ---------------------------------------------------------------
 * WAAROM NIET IN DE URL
 * ---------------------------------------------------------------
 * De omweg langs de URL kán niet werken: tussen `/e/{code}` en het moment
 * dat er een sessie is, zitten op web een e-mailbevestiging en een
 * terugkeer vanaf een heel ander adres. Wat die reis overleeft is opslag,
 * niet een queryparameter.
 *
 * AsyncStorage op beide (op web is dat gewoon `localStorage`, onder
 * dezelfde sleutel als vroeger). Op native stond hij eerst alleen in het
 * geheugen, in de veronderstelling dat de deep-link in dezelfde app-sessie
 * terugkomt. Maar wie zich aanmeldt gaat naar Mail om te bevestigen, en
 * iOS sluit de app in de achtergrond zonder te vragen — dan was de
 * uitnodiging weg. De variabele in het geheugen blijft als snelle weg en
 * als vangnet als de opslag weigert.
 *
 * De code wordt verbruikt zodra hij gebruikt is (`takePendingInvite`), niet
 * alleen gelezen. Anders sleept iedere volgende start je terug naar
 * hetzelfde event, ook nadat je er al in zat.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "lincin.pendingInvite";

let memory: string | null = null;
let taking: Promise<string | null> | null = null;

/** Onthouden dat er nog een uitnodiging open staat. */
export function rememberPendingInvite(code: string): void {
  const clean = code.trim();
  if (!clean) return;
  memory = clean;
  // Niet wachten: de aanroeper navigeert meteen door, en `memory` dekt de
  // tijd tot de schrijfactie klaar is.
  AsyncStorage.setItem(KEY, clean).catch(() => {
    // Vol of geweigerd; `memory` blijft over.
  });
}

/**
 * De uitnodiging ophalen én meteen verbruiken.
 *
 * Geen aparte `peek`/`clear`: elke aanroeper die hem leest gaat er ook
 * naartoe navigeren, en een code die blijft staan stuurt je bij élke
 * volgende start opnieuw naar hetzelfde event.
 *
 * Twee aanroepen tegelijk (een effect dat in dev twee keer draait) krijgen
 * hetzelfde antwoord; anders at de eerste hem op en kreeg de tweede, die
 * wél bleef staan, niets.
 */
export function takePendingInvite(): Promise<string | null> {
  if (taking) return taking;
  taking = (async () => {
    let code = memory;
    memory = null;
    if (!code) code = await AsyncStorage.getItem(KEY).catch(() => null);
    await AsyncStorage.removeItem(KEY).catch(() => {});
    return code;
  })().finally(() => {
    taking = null;
  });
  return taking;
}

/**
 * Een vriendcode (0082) gaat dezelfde weg: `/c/{code}` zonder sessie →
 * welkom → aanmelden → hier weer opgepakt door `app/index.tsx`. Hij krijgt
 * een voorvoegsel, zodat hij niet als eventcode gelezen wordt.
 */
const FRIEND_PREFIX = "friend:";

export function rememberPendingFriendCode(code: string): void {
  rememberPendingInvite(FRIEND_PREFIX + code.trim());
}

/** Wat er nog wacht: een event (`/e/`) of een vriendcode (`/c/`). */
export async function takePendingAction(): Promise<{ kind: "event" | "friend"; code: string } | null> {
  const raw = await takePendingInvite();
  if (!raw) return null;
  return raw.startsWith(FRIEND_PREFIX)
    ? { kind: "friend", code: raw.slice(FRIEND_PREFIX.length) }
    : { kind: "event", code: raw };
}
