import { bytesToBase64, base64ToBytes } from "../crypto/base64";
import {
  clearIdentity,
  derivePublicFromPrivate,
  generateAndStoreIdentity,
  getIdentityOwner,
  loadIdentity,
  setIdentityOwner,
  storeIdentity,
} from "../crypto/keys";
import { createPasskeyCopy, openWithPasskey } from "../crypto/passkey";
import { unwrapPrivateKey, wrapPrivateKey } from "../crypto/recovery";
import { supabase } from "../supabase/client";

/**
 * Waar je sleutel staat na het inloggen:
 *   ready    sleutel op dit toestel, en een versleutelde kopie op de server
 *   backup   sleutel op dit toestel, maar nog geen kopie met herstelcode:
 *            toon de code (`saveRecoveryBackup`) voor je verder gaat
 *   restore  de server kent je sleutel, dit toestel niet: haal hem met een
 *            QR van een ander toestel of met je herstelcode
 *            (`restoreWithRecoveryCode`), met een passkey
 *            (`restoreWithPasskey`), of begin opnieuw (`startFresh`)
 */
export type KeyStatus =
  | { state: "ready" }
  | { state: "backup" }
  | { state: "restore"; hasBackup: boolean; hasPasskey: boolean };

/**
 * Wordt aangeroepen na succesvolle login. Zorgt voor:
 *   1. Een sleutelpaar op dit toestel dat bij dít account hoort.
 *   2. Een kopie van de privésleutel op de server (`private_keys`), maar
 *      alleen versleuteld met je herstelcode (0094). Wat er nog leesbaar
 *      stond (`privkey`, van vóór 0094) wordt één keer gebruikt om de
 *      sleutel terug te zetten, en verdwijnt zodra je code bewaard is.
 *
 * De regels (veiligheidscontrole okt 2026):
 *   - Sleutels op het toestel horen bij één account (`identity_owner_v1`).
 *     Sleutels van een ander account worden nooit gebruikt of geüpload —
 *     anders nam wie op hetzelfde toestel inlogde (of je liet inloggen in
 *     zijn account) jouw sleutel mee naar zijn profiel.
 *   - Staat er op de server al een sleutel en verschilt die van de lokale,
 *     dan wint de server; de lokale overschrijft hem niet. Ook niet stil
 *     door een nieuwe: dan zou je oude berichten kwijt zijn.
 */
export function bootstrapProfile(args: {
  userId: string;
  email: string;
  preferredUsername?: string;
}): Promise<BootstrapResult> {
  // Eén tegelijk per account. Twee rondes naast elkaar (een tokenwissel of
  // een tweede auth-event vlak na het inloggen) zagen bij een nieuw account
  // allebei "nog geen profiel" en maakten elk een sleutelpaar: de ene zette
  // zijn publieke sleutel op de server, de andere zijn privésleutel op het
  // toestel. Bij de volgende start klopten ze niet en wiste de app de
  // sleutel — zonder herstelcode, want die stap was nooit getoond.
  const running = bootstrapping.get(args.userId);
  if (running) return running;
  const task = runBootstrap(args).finally(() => bootstrapping.delete(args.userId));
  bootstrapping.set(args.userId, task);
  return task;
}

const bootstrapping = new Map<string, Promise<BootstrapResult>>();

async function runBootstrap(args: {
  userId: string;
  email: string;
  preferredUsername?: string;
}): Promise<BootstrapResult> {
  // Vier onafhankelijke lezingen tegelijk: twee rondes naar de server en
  // twee uit de sleutelopslag van het toestel. Na elkaar waren dat drie
  // wachttijden vóór het eerste scherm; nu is het de traagste van de vier.
  // `private_keys` vragen we ook als er (nog) geen profiel is: dan komt er
  // niets terug, en dat kost minder dan erop wachten.
  const [
    { data: existing, error: selErr },
    { data: row, error: keyErr },
    { count: passkeys, error: passkeyErr },
    loaded,
    owner,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, identity_pubkey, onboarded_at")
      .eq("id", args.userId)
      .maybeSingle(),
    supabase
      .from("private_keys")
      .select("privkey, wrapped")
      .eq("user_id", args.userId)
      .maybeSingle(),
    supabase.from("key_passkeys").select("credential_id", { count: "exact", head: true }).eq("user_id", args.userId),
    loadIdentity(),
    getIdentityOwner(),
  ]);
  if (selErr) throw selErr;
  // Ook deze twee: een mislukte lezing is géén "geen kopie". Anders kreeg
  // wie al een herstelcode had bij een haperend netwerk een nieuwe te zien,
  // en maakte bewaren de opgeschreven code waardeloos.
  if (keyErr) throw keyErr;
  if (passkeyErr) throw passkeyErr;

  const legacyPrivkey: string | null = existing ? row?.privkey ?? null : null;
  const wrapped: string | null = existing ? row?.wrapped ?? null : null;
  // Meegelezen met het profiel, zodat de app er geen aparte vraag voor
  // hoeft te stellen (0082). Een nieuw account heeft de stappen nog niet gehad.
  const onboarded = existing ? existing.onboarded_at !== null : false;
  const hasPasskey = existing ? (passkeys ?? 0) > 0 : false;
  const keys = await settleKeys(args, existing, legacyPrivkey, wrapped, hasPasskey, loaded, owner);
  return { keys, onboarded, hasPasskey };
}

/**
 * Wat het opstarten oplevert: de stand van je sleutel, of je de stappen na
 * het aanmaken al had, en of er een passkey-kopie van je sleutel is (0101).
 */
export type BootstrapResult = { keys: KeyStatus; onboarded: boolean; hasPasskey: boolean };

async function settleKeys(
  args: { userId: string; email: string; preferredUsername?: string },
  existing: { identity_pubkey: string | null } | null,
  legacyPrivkey: string | null,
  wrapped: string | null,
  hasPasskey: boolean,
  loaded: Awaited<ReturnType<typeof loadIdentity>>,
  owner: string | null,
): Promise<KeyStatus> {
  // Lokale sleutels: alleen als ze van dit account zijn (of van vóór de
  // eigenaarsregel én ze passen bij wat de server van dit account kent).
  let local = loaded;
  if (local && owner && owner !== args.userId) {
    await clearIdentity();
    local = null;
  }
  const localPub = local ? bytesToBase64(local.publicKey) : null;
  const ownedHere = !!local && owner === args.userId;

  // ── Nieuw account ────────────────────────────────────────────────────────
  if (!existing) {
    // Nooit sleutels hergebruiken die niet aantoonbaar van dit account zijn.
    const kp = ownedHere && local ? local : await generateAndStoreIdentity();
    await setIdentityOwner(args.userId);
    const username = args.preferredUsername ?? args.email.split("@")[0].toLowerCase();
    const { error: insErr } = await supabase.from("profiles").insert({
      id: args.userId,
      username,
      identity_pubkey: bytesToBase64(kp.publicKey),
    });
    if (insErr) throw insErr;
    return { state: "backup" };
  }

  const serverPub = existing.identity_pubkey || null;

  // ── Lokaal en server zijn dezelfde sleutel ───────────────────────────────
  if (local && serverPub && localPub === serverPub) {
    await setIdentityOwner(args.userId);
    return wrapped ? { state: "ready" } : { state: "backup" };
  }

  // ── Nog een leesbare kopie van vóór 0094: die zet hem terug ──────────────
  if (legacyPrivkey && serverPub) {
    await storeIdentity({ secretKey: base64ToBytes(legacyPrivkey), publicKey: base64ToBytes(serverPub) });
    await setIdentityOwner(args.userId);
    return { state: "backup" };
  }

  // ── Server kent nog geen sleutel: een eigen lokale mag erheen ────────────
  if (local && !serverPub) {
    await setIdentityOwner(args.userId);
    await supabase.from("profiles").update({ identity_pubkey: localPub! }).eq("id", args.userId);
    return { state: "backup" };
  }

  // ── De server kent je sleutel, dit toestel niet ──────────────────────────
  if (serverPub) {
    if (local) await clearIdentity();
    return { state: "restore", hasBackup: !!wrapped, hasPasskey };
  }

  // ── Nergens een sleutel: een nieuwe ──────────────────────────────────────
  if (local) await clearIdentity();
  const fresh = await generateAndStoreIdentity();
  await setIdentityOwner(args.userId);
  await supabase.from("profiles").update({ identity_pubkey: bytesToBase64(fresh.publicKey) }).eq("id", args.userId);
  return { state: "backup" };
}

/**
 * De sleutel van dit toestel versleuteld naar de server, met `code`. Wist
 * meteen een leesbare kopie van vóór 0094. Ook om een nieuwe code te maken
 * (de oude werkt daarna niet meer).
 */
export async function saveRecoveryBackup(userId: string, code: string): Promise<void> {
  const local = await loadIdentity();
  if (!local) throw new Error("Geen sleutel op dit toestel.");
  const wrappedKey = await wrapPrivateKey(local.secretKey, code, userId);
  const { error } = await supabase
    .from("private_keys")
    .upsert({ user_id: userId, wrapped: wrappedKey, privkey: null, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/** Je sleutel terug met je herstelcode. `false` als de code niet past. */
export async function restoreWithRecoveryCode(userId: string, code: string): Promise<boolean> {
  const [{ data: row, error }, { data: profile }] = await Promise.all([
    supabase.from("private_keys").select("wrapped").eq("user_id", userId).maybeSingle(),
    supabase.from("profiles").select("identity_pubkey").eq("id", userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (!row?.wrapped) return false;
  const secretKey = await unwrapPrivateKey(row.wrapped, code, userId);
  if (!secretKey) return false;
  const publicKey = derivePublicFromPrivate(secretKey);
  // Past hij niet bij wat je vrienden van je kennen, dan is het een oude kopie.
  if (profile?.identity_pubkey && profile.identity_pubkey !== bytesToBase64(publicKey)) return false;
  await storeIdentity({ secretKey, publicKey });
  await setIdentityOwner(userId);
  return true;
}

/**
 * Een passkey maken en de sleutel van dit toestel ermee versleuteld naar de
 * server (0101). Gooit `PasskeyError` als de gebruiker annuleert of de
 * passkey het niet kan.
 */
export async function savePasskeyCopy(userId: string, name: string): Promise<void> {
  const local = await loadIdentity();
  if (!local) throw new Error("Geen sleutel op dit toestel.");
  const row = await createPasskeyCopy({ userId, name, secretKey: local.secretKey });
  const { error } = await supabase.from("key_passkeys").insert({ user_id: userId, ...row });
  if (error) throw error;
}

/** Je sleutel terug met een passkey. `false` als die niet bij dit account past. */
export async function restoreWithPasskey(userId: string): Promise<boolean> {
  const [{ data: rows, error }, { data: profile }] = await Promise.all([
    supabase.from("key_passkeys").select("credential_id, wrapped").eq("user_id", userId),
    supabase.from("profiles").select("identity_pubkey").eq("id", userId).maybeSingle(),
  ]);
  if (error) throw error;
  if (!rows?.length) return false;
  const secretKey = await openWithPasskey(userId, rows);
  if (!secretKey) return false;
  const publicKey = derivePublicFromPrivate(secretKey);
  // Past hij niet bij wat je vrienden van je kennen, dan is het een oude kopie.
  if (profile?.identity_pubkey && profile.identity_pubkey !== bytesToBase64(publicKey)) return false;
  await storeIdentity({ secretKey, publicKey });
  await setIdentityOwner(userId);
  return true;
}

/** Heeft dit account een passkey-kopie? */
export async function hasPasskeyCopy(userId: string): Promise<boolean> {
  const { count } = await supabase.from("key_passkeys").select("credential_id", { count: "exact", head: true }).eq("user_id", userId);
  return (count ?? 0) > 0;
}

/**
 * Opnieuw beginnen zonder je oude sleutel: berichten van vroeger blijven
 * onleesbaar, nieuwe werken weer. Alleen na een bevestiging in de app.
 */
export async function startFresh(userId: string): Promise<void> {
  await clearIdentity();
  const fresh = await generateAndStoreIdentity();
  await setIdentityOwner(userId);
  const { error } = await supabase
    .from("profiles")
    .update({ identity_pubkey: bytesToBase64(fresh.publicKey) })
    .eq("id", userId);
  if (error) throw error;
  await supabase.from("private_keys").delete().eq("user_id", userId);
  // Ook de passkey-kopieën: die bevatten de oude sleutel.
  await supabase.from("key_passkeys").delete().eq("user_id", userId);
}
