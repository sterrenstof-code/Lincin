import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View, type TextInputProps } from "react-native";

import { Avatar } from "@/components/Avatar";
import { CharCount } from "@/components/CharCount";
import { FormatBar } from "@/components/FormatBar";
import { bodyStyle, Button, Field, IconBtn, labelStyle, Note, Section, SubPage } from "@/components/lincin/SubPage";
import { Band } from "@/components/lincin/catalogus/Delen";
import { GroepKop, Rij, UitlegRij, VeldRij } from "@/components/lincin/catalogus/Rij";
import { ProfielBewerkenView } from "@/components/lincin/catalogus/schermen/JijViews";
import { lincKleur } from "@/components/lincin/catalogus/stijl";
import type { Staat, TaakKnop } from "@/components/lincin/catalogus/Taakbalk";
import { deleteMyAccount } from "@/lib/api/account";
import { listBlockedUsers, unblockUser } from "@/lib/api/friends";
import { useAuth } from "@/lib/auth/provider";
import {
  getProfile,
  MAX_PROFILE_LINKS,
  normalizeLinks,
  updateMyProfile,
  uploadAvatar,
  validateUsername,
  type ProfileLink,
} from "@/lib/api/profiles";
import { uriToBytes } from "@/lib/crypto/file";
import { color, hueFor, useThemeSpec, type LincinTheme } from "@/lib/design/theme";
import { sans, serif } from "@/lib/design/type";
import { humanizeError } from "@/lib/errors";
import { safeBack } from "@/lib/nav";
import { useToast } from "@/lib/toast";
import { usePageTitle } from "@/lib/page-title";
import { prepareImageForUpload } from "@/lib/image-prep";

/**
 * Je profiel bewerken, in de vorm van het thema (components/lincin/SubPage).
 *
 * Een zusje van Instellingen: dezelfde kop, dezelfde rubrieken. De kop is
 * jij zelf — "Profiel bewerken", je handle eronder, en je profielfoto
 * ernaast, die je aantikt om hem te wijzigen (zoals de groepsfoto op
 * Groep info). Daaronder wie je bent, je links, Bewaren, en apart de
 * beveiliging: je wachtwoord heeft een eigen knop, want het wordt niet
 * met de rest bewaard.
 */
export default function ProfileEditScreen() {
  usePageTitle("Profiel bewerken");
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const { session, setPassword } = useAuth();
  const myUserId = session!.user.id;
  const th = useThemeSpec().id;

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  /**
   * Waar de cursor staat in de bio, en waar hij na een opmaakknop hóórt te
   * staan. Twee stukjes staat en niet één, want ze bewegen de andere kant
   * op — dezelfde opbouw als in de composer (`app/post-compose.tsx`).
   */
  const [bioSelection, setBioSelection] = useState({ start: 0, end: 0 });
  const [forcedBioSelection, setForcedBioSelection] = useState<
    { start: number; end: number } | null
  >(null);
  const [links, setLinks] = useState<ProfileLink[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<{ uri: string; mimeType: string } | null>(null);
  const displayNameRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const [loading, setLoading] = useState(true);
  /** Waarom het formulier er niet is; zie de laadhaak hieronder. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Catalogus: wanneer bewaard, en wat er toen stond (zo weet de taakbalk of er sindsdien iets veranderde). */
  const [bewaard, setBewaard] = useState<{ tijd: string; snap: string } | null>(null);
  const [geladen, setGeladen] = useState<string | null>(null);

  const [password, setPwd] = useState("");
  const [passwordConfirm, setPwdConfirm] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdResult, setPwdResult] = useState<
    null | { ok: true } | { ok: false; message: string }
  >(null);

  /**
   * Je profiel ophalen — en waarom een mislukking hier gevaarlijk is.
   *
   * Kwam er `null` terug (een rij die de RLS niet teruggeeft, een net
   * aangemaakt account), dan verscheen het formulier eerder met lege
   * velden. Die velden zíjn de invoer: op "Bewaren" drukken overschreef
   * dan je echte gegevens met niets. Vandaar drie standen in plaats van
   * twee, en "Bewaren" bestaat alleen in de derde.
   */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const p = await getProfile(myUserId);
        if (cancelled) return;
        if (!p) {
          setLoadError(
            "Je profiel kon niet gelezen worden. Bewaren zou nu je bestaande gegevens overschrijven, dus dat kan even niet."
          );
          return;
        }
        setUsername(p.username);
        setDisplayName(p.display_name ?? "");
        setBio(p.bio ?? "");
        setLinks(p.links ?? []);
        setAvatarUrl(p.avatar_url);
        setGeladen(JSON.stringify([p.username, p.display_name ?? "", p.bio ?? "", p.links ?? [], null]));
      } catch (e: unknown) {
        if (cancelled) return;
        setLoadError(
          humanizeError(e, "profile-edit", "Je profiel kon niet geladen worden. Probeer het opnieuw.")
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [myUserId]);

  async function onPickAvatar() {
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
    } catch {
      toast.error("Die foto kon niet geladen worden.", { action: { label: "Opnieuw", onPress: () => void onPickAvatar() } });
      return;
    }
    if (result.canceled) return;
    const asset = result.assets[0];
    const mime = asset.mimeType ?? "image/jpeg";
    setPendingAvatar({ uri: asset.uri, mimeType: mime });
    setAvatarUrl(asset.uri); // lokale voorvertoning meteen
  }

  const usernameError =
    username.length > 0 ? validateUsername(username.toLowerCase()) : null;
  const canSave = !saving && username.length >= 3 && !usernameError;

  async function onSave() {
    setSaving(true);
    setError(null);
    try {
      /**
       * Eerst de velden, dan pas de foto. Andersom stond de nieuwe foto al
       * op `{uid}/avatar.jpg` (zelfde pad, overschreven) vóór de database
       * "gebruikersnaam bezet" zei: je kreeg de fout, en je oude foto was
       * toch weg. Nu raakt de foto pas de opslag als de rest bewaard is.
       */
      await updateMyProfile(myUserId, {
        username: username.toLowerCase(),
        display_name: displayName,
        bio: bio.trim() ? bio.trim() : null,
        links: normalizeLinks(links),
      });
      if (pendingAvatar) {
        try {
          // Altijd JPEG tot 1024: de avatars-bucket neemt alleen jpeg/png/webp
          // tot 2 MB, en een HEIC of grote PNG-schermafbeelding viel erbuiten.
          const prepared = await prepareImageForUpload(pendingAvatar.uri, {
            maxDim: 1024,
            mimeType: pendingAvatar.mimeType,
            format: "jpeg",
          });
          const bytes = await uriToBytes(prepared.uri);
          const url = await uploadAvatar(myUserId, bytes, prepared.mimeType ?? pendingAvatar.mimeType);
          await updateMyProfile(myUserId, { avatar_url: url });
        } catch (e: unknown) {
          // De rest stáát al; zeg dat, zodat je niet alles opnieuw invult.
          await qc.invalidateQueries({ queryKey: ["profile", myUserId] });
          setError(`Je profiel is bewaard, je foto niet. ${humanizeError(e, "profile-avatar", "Probeer de foto opnieuw.")}`);
          return;
        }
      }
      await qc.invalidateQueries({ queryKey: ["profile", myUserId] });
      if (th === "catalogus") {
        // Catalogus blijft staan: de taakbalk zegt "Bewaard · 14:02", Klaar gaat terug.
        const nu = new Date();
        setPendingAvatar(null);
        setBewaard({
          tijd: `${String(nu.getHours()).padStart(2, "0")}:${String(nu.getMinutes()).padStart(2, "0")}`,
          snap: JSON.stringify([username.toLowerCase(), displayName, bio, links, null]),
        });
        return;
      }
      // Je gaat terug naar je profiel; daar staat niet dát het bewaard is.
      toast.show(pendingAvatar ? "Profiel en foto bewaard." : "Profiel bewaard.");
      safeBack(router, "/(app)/profile");
    } catch (e: any) {
      setError(e?.message ?? "Kon profiel niet opslaan.");
    } finally {
      setSaving(false);
    }
  }

  const passwordValid =
    password.length >= 8 && password === passwordConfirm && !pwdSaving;

  async function onSavePassword() {
    if (!passwordValid) return;
    setPwdSaving(true);
    setPwdResult(null);
    const { error } = await setPassword(password);
    if (error) {
      setPwdResult({ ok: false, message: error.message });
    } else {
      setPwdResult({ ok: true });
      setPwd("");
      setPwdConfirm("");
    }
    setPwdSaving(false);
  }

  const ready = !loading && !loadError;
  const dim = color("ink", "inkDim");

  // De profielfoto naast de kop, zoals de groepsfoto op Groep info: los,
  // met een rond cameraknopje. Tik om te wijzigen.
  const photo = ready ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profielfoto wijzigen"
      onPress={onPickAvatar}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Avatar name={displayName || username} avatarUrl={avatarUrl} size="hero" />
      <View
        style={{
          position: "absolute",
          right: -2,
          bottom: -2,
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: color("ink"),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="camera" color={color("paper")} size={13} />
      </View>
    </Pressable>
  ) : null;

  if (th === "catalogus") {
    const snap = JSON.stringify([username, displayName, bio, links, pendingAvatar?.uri ?? null]);
    const gewijzigd = snap !== geladen;
    const staat: Staat = !ready ? (loadError ? "fout" : "rust") : saving ? "bezig" : error ? "fout" : bewaard && bewaard.snap === snap ? "gelukt" : "rust";
    const staatTekst = loading
      ? "Laden…"
      : loadError
        ? "Niet geladen"
        : staat === "bezig"
          ? pendingAvatar
            ? "Foto uploaden…"
            : "Bezig met bewaren…"
          : staat === "fout"
            ? `Niet bewaard · ${error}`
            : staat === "gelukt"
              ? `Bewaard · ${bewaard!.tijd}`
              : gewijzigd
                ? "Wijzigingen niet bewaard"
                : "Niets gewijzigd";
    const knop: TaakKnop | null = !ready
      ? null
      : staat === "gelukt"
        ? { label: "Klaar", onPress: () => safeBack(router, "/settings") }
        : { label: staat === "fout" ? "Opnieuw" : "Bewaar", onPress: () => void onSave(), uit: !canSave };
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ProfielBewerkenView
          terug={() => safeBack(router, "/settings")}
          status={staat === "bezig" ? "bezig" : staat === "gelukt" ? "bewaard" : gewijzigd || staat === "fout" ? "niet bewaard" : "ongewijzigd"}
          naam={{ waarde: displayName, zet: setDisplayName }}
          gebruiker={{ waarde: username, zet: (v) => setUsername(v.toLowerCase()), fout: usernameError }}
          foto={{ beeld: avatarUrl, kleur: lincKleur(myUserId), initiaal: (displayName || username || "?").slice(0, 1).toUpperCase() }}
          kiesFoto={() => void onPickAvatar()}
          staat={staat}
          staatTekst={staatTekst}
          knop={knop}
          melding={loading ? { tekst: "Laden…" } : loadError ? { tekst: loadError, gevaar: true } : null}
        >
          {/* Niet in het ontwerp, wel in de app: in dezelfde rijen eronder. */}
          {error ? <UitlegRij tekst={error} gevaar /> : null}
          <Band style={{ paddingTop: 10, paddingHorizontal: 12 }}>
            <FormatBar
              value={bio}
              selection={bioSelection}
              onChange={(next) => {
                setBio(next.text);
                setForcedBioSelection(next.selection);
              }}
            />
          </Band>
          <VeldRij
            label="Bio"
            value={bio}
            onChangeText={setBio}
            onSelectionChange={(e) => {
              setBioSelection(e.nativeEvent.selection);
              if (forcedBioSelection) setForcedBioSelection(null);
            }}
            selection={forcedBioSelection ?? undefined}
            placeholder="Waar ben je mee bezig?"
            multiline
            maxLength={280}
            hoogte={88}
            uitleg={`${bio.length}/280 · Selecteer tekst en tik B of I, of typ **vet** en *cursief*.`}
          />
          <GroepKop titel={`Links · ${links.length}/${MAX_PROFILE_LINKS}`} />
          {links.map((link, i) => (
            <View key={i}>
              <VeldRij
                label={`Link ${i + 1} · naam`}
                value={link.label}
                onChangeText={(t) => setLinks((prev) => prev.map((l, j) => (j === i ? { ...l, label: t } : l)))}
                placeholder="Naam"
                maxLength={48}
              />
              <VeldRij
                label={`Link ${i + 1} · adres`}
                value={link.url}
                onChangeText={(t) => setLinks((prev) => prev.map((l, j) => (j === i ? { ...l, url: t } : l)))}
                placeholder="voorbeeld.be"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                maxLength={200}
              />
              <Rij label={`Link ${i + 1} verwijderen`} gevaar pijl={false} onPress={() => setLinks((prev) => prev.filter((_, j) => j !== i))} />
            </View>
          ))}
          {links.length < MAX_PROFILE_LINKS ? (
            <Rij label="Link toevoegen" waarde={links.length ? "" : "Zonder naam het adres"} onPress={() => setLinks((prev) => [...prev, { label: "", url: "" }])} />
          ) : null}
          <GroepKop titel="Wachtwoord" />
          <VeldRij
            label="Nieuw wachtwoord"
            value={password}
            onChangeText={setPwd}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder="min. 8 tekens"
            fout={password.length > 0 && password.length < 8 ? "Minstens 8 tekens." : null}
            uitleg="Waarmee je inlogt; je blijft overal ingelogd."
          />
          <VeldRij
            label="Bevestig"
            value={passwordConfirm}
            onChangeText={setPwdConfirm}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            placeholder="herhaal je wachtwoord"
            onSubmitEditing={() => {
              if (passwordValid) void onSavePassword();
            }}
            fout={!(password.length > 0 && password.length < 8) && passwordConfirm.length > 0 && password !== passwordConfirm ? "De bevestiging is niet hetzelfde." : null}
          />
          <Rij
            label="Wachtwoord opslaan"
            waarde={pwdSaving ? "bezig" : pwdResult?.ok ? "ingesteld" : ""}
            uit={!passwordValid}
            onPress={() => void onSavePassword()}
          />
          {pwdResult && pwdResult.ok === false ? <UitlegRij tekst={pwdResult.message} gevaar /> : null}
          <BlockedUsers catalogus />
          <DeleteAccount catalogus />
        </ProfielBewerkenView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <SubPage
      title="Profiel bewerken"
      kicker="Jij"
      sub={ready && username ? `@${username}` : undefined}
      back="/(app)/profile"
      tab="you"
      hue={hueFor(myUserId)}
      keyboard
      right={photo}
    >
      {loading ? (
        <View style={{ paddingVertical: 48, alignItems: "center" }}>
          <ActivityIndicator color={dim} />
        </View>
      ) : loadError ? (
        /* Geen leeg formulier tonen dat je profiel kan wissen zodra je op
           Bewaren drukt — zie de laadhaak. */
        <Note tone="red">{loadError}</Note>
      ) : (
        <>
          <Section label="Wie je bent" pad>
            <HandleField
              th={th}
              error={usernameError}
              value={username}
              onChangeText={(t) => setUsername(t.toLowerCase())}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="kies een handle"
              maxLength={32}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => displayNameRef.current?.focus()}
            />
            <Field
              ref={displayNameRef}
              label="Weergavenaam — optioneel"
              hint="Dit zien je vrienden in chats en op je vondsten."
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="bv. Tom"
              maxLength={48}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (canSave) void onSave();
              }}
            />
          </Section>

          {/* De bio draagt opmaak sinds 0054: dezelfde balk als boven de
              tekst van een vondst. Platte tekst is geldige markdown, dus
              bestaande bio's lezen ongewijzigd door. */}
          <Section label="Bio — optioneel" pad>
            <FormatBar
              value={bio}
              selection={bioSelection}
              onChange={(next) => {
                setBio(next.text);
                setForcedBioSelection(next.selection);
              }}
            />
            <View>
              <Field
                accessibilityLabel="Bio"
                value={bio}
                onChangeText={setBio}
                onSelectionChange={(e) => {
                  setBioSelection(e.nativeEvent.selection);
                  if (forcedBioSelection) setForcedBioSelection(null);
                }}
                selection={forcedBioSelection ?? undefined}
                placeholder="Waar ben je mee bezig?"
                multiline
                maxLength={280}
                hint="Een paar regels over jezelf, bovenaan je profiel. Selecteer tekst en tik B of I, of typ **vet** en *cursief*."
                style={{ minHeight: 88 }}
              />
              <CharCount value={bio} max={280} />
            </View>
          </Section>

          <Section
            label={`Links — optioneel · ${links.length}/${MAX_PROFILE_LINKS}`}
            action={
              links.length < MAX_PROFILE_LINKS
                ? { label: "Voeg toe", icon: "add", onPress: () => setLinks((prev) => [...prev, { label: "", url: "" }]) }
                : undefined
            }
            pad
          >
            <Note>{`Waar je heen wijst — hoogstens ${MAX_PROFILE_LINKS}. Zonder naam gebruiken we het adres.`}</Note>
            {links.map((link, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                  <Field
                    label={`Link ${i + 1}`}
                    value={link.label}
                    onChangeText={(t) =>
                      setLinks((prev) => prev.map((l, j) => (j === i ? { ...l, label: t } : l)))
                    }
                    placeholder="Naam"
                    maxLength={48}
                    accessibilityLabel={`Naam van link ${i + 1}`}
                  />
                  <Field
                    value={link.url}
                    onChangeText={(t) =>
                      setLinks((prev) => prev.map((l, j) => (j === i ? { ...l, url: t } : l)))
                    }
                    placeholder="voorbeeld.be"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    maxLength={200}
                    accessibilityLabel={`Adres van link ${i + 1}`}
                  />
                </View>
                <View style={{ paddingTop: 26 }}>
                  <IconBtn
                    icon="close"
                    label={`Link ${i + 1} verwijderen`}
                    onPress={() => setLinks((prev) => prev.filter((_, j) => j !== i))}
                  />
                </View>
              </View>
            ))}
          </Section>

          {error ? <Note tone="red">{error}</Note> : null}

          <Button
            label={saving ? (pendingAvatar ? "Foto uploaden…" : "Bezig…") : "Bewaren"}
            tone="primary"
            icon="checkmark"
            busy={saving}
            disabled={!canSave}
            onPress={onSave}
          />

          {/* ---- Wachtwoord: een eigen knop, los van Bewaren ---- */}
          <Section label="Beveiliging" pad>
            <View style={{ gap: 4 }}>
              <Text style={th === "magazine" ? { ...serif(), fontSize: 24, lineHeight: 27, color: color("ink") } : { ...sans(500), fontSize: 16, lineHeight: 20, color: color("ink") }}>
                Wachtwoord
              </Text>
              <Text style={bodyStyle(th, 13, dim)}>
                Waarmee je inlogt. Na &quot;Wachtwoord vergeten&quot; kies je hier een nieuw; je blijft
                overal ingelogd.
              </Text>
            </View>
            <Field
              label="Nieuw wachtwoord"
              value={password}
              onChangeText={setPwd}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder="min. 8 tekens"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => confirmRef.current?.focus()}
              error={password.length > 0 && password.length < 8 ? "Minstens 8 tekens." : null}
            />
            <Field
              ref={confirmRef}
              label="Bevestig"
              value={passwordConfirm}
              onChangeText={setPwdConfirm}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder="herhaal je wachtwoord"
              returnKeyType="done"
              onSubmitEditing={() => {
                if (passwordValid) void onSavePassword();
              }}
              error={
                !(password.length > 0 && password.length < 8) &&
                passwordConfirm.length > 0 &&
                password !== passwordConfirm
                  ? "De bevestiging is niet hetzelfde."
                  : null
              }
            />
            <View style={{ flexDirection: "row" }}>
              <Button
                label={pwdSaving ? "Bezig…" : "Wachtwoord opslaan"}
                icon="lock-closed-outline"
                busy={pwdSaving}
                disabled={!passwordValid}
                onPress={onSavePassword}
              />
            </View>
            {pwdResult?.ok === true ? <Note tone="ink">Wachtwoord ingesteld.</Note> : null}
            {pwdResult && pwdResult.ok === false ? <Note tone="red">{pwdResult.message}</Note> : null}
          </Section>

          <BlockedUsers />

          <DeleteAccount />
        </>
      )}
    </SubPage>
  );
}

/** Wie je blokkeerde (0106), met opheffen. Alleen als er iemand is. */
function BlockedUsers({ catalogus = false }: { catalogus?: boolean }) {
  const th = useThemeSpec().id;
  const qc = useQueryClient();
  const toast = useToast();
  const blocked = useQuery({ queryKey: ["blocked-users"], queryFn: listBlockedUsers });
  const [busy, setBusy] = useState<string | null>(null);
  if (!blocked.data?.length) return null;

  async function onUnblock(id: string) {
    setBusy(id);
    try {
      await unblockUser(id);
      await qc.invalidateQueries();
    } catch {
      toast.error("Opheffen lukte niet.", { action: { label: "Opnieuw", onPress: () => void onUnblock(id) } });
    } finally {
      setBusy(null);
    }
  }

  if (catalogus) {
    return (
      <>
        <GroepKop titel="Geblokkeerd" />
        {blocked.data.map((u) => (
          <Rij key={u.id} label={u.display_name || `@${u.username}`} waarde={busy === u.id ? "bezig" : "Opheffen"} pijl={false} onPress={() => void onUnblock(u.id)} />
        ))}
      </>
    );
  }

  return (
    <Section label="Geblokkeerd" pad>
      <View style={{ gap: 10 }}>
        {blocked.data.map((u) => (
          <View key={u.id} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Text style={bodyStyle(th, 15, color("ink"))} numberOfLines={1}>
              {u.display_name || `@${u.username}`}
            </Text>
            <Button label="Opheffen" tone="quiet" small busy={busy === u.id} onPress={() => void onUnblock(u.id)} />
          </View>
        ))}
      </View>
    </Section>
  );
}

/**
 * Je account verwijderen (AVG art. 17, 0105). Twee stappen, geen
 * browservenster: eerst de knop, dan zeggen wat er weggaat en nog eens
 * bevestigen.
 */
function DeleteAccount({ catalogus = false }: { catalogus?: boolean }) {
  const { signOut } = useAuth();
  const th = useThemeSpec().id;
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount();
      await signOut().catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verwijderen lukte niet. Probeer het opnieuw.");
      setBusy(false);
    }
  }

  if (catalogus) {
    return (
      <>
        <GroepKop titel="Account" />
        {ask ? (
          <>
            <UitlegRij tekst="Je profiel, bijdragen, reacties, berichten, foto's en sleutels worden voorgoed gewist. Gesprekken blijven voor de anderen, zonder jouw berichten. Dit kan niet ongedaan gemaakt worden." />
            <Rij label={busy ? "Bezig…" : "Ja, verwijder alles"} gevaar pijl={false} uit={busy} onPress={() => void onDelete()} />
            <Rij label="Toch niet" pijl={false} uit={busy} onPress={() => setAsk(false)} />
          </>
        ) : (
          <Rij label="Account verwijderen" gevaar pijl={false} onPress={() => setAsk(true)} />
        )}
        {error ? <UitlegRij tekst={error} gevaar /> : null}
      </>
    );
  }

  return (
    <Section label="Account" pad>
      <Text style={bodyStyle(th, 14, color("ink", "inkDim"))}>
        {ask
          ? "Je profiel, bijdragen, reacties, berichten, foto's en sleutels worden voorgoed gewist. Gesprekken blijven voor de anderen, zonder jouw berichten. Dit kan niet ongedaan gemaakt worden."
          : "Je account en alles wat je op Lincin zette voorgoed verwijderen."}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        {ask ? (
          <>
            <Button label={busy ? "Bezig…" : "Ja, verwijder alles"} tone="danger" busy={busy} onPress={onDelete} />
            <Button label="Toch niet" tone="quiet" disabled={busy} onPress={() => setAsk(false)} />
          </>
        ) : (
          <Button label="Account verwijderen" tone="danger" icon="trash-outline" onPress={() => setAsk(true)} />
        )}
      </View>
      {error ? <Note tone="red">{error}</Note> : null}
    </Section>
  );
}

/**
 * De gebruikersnaam: een veld met een vaste "@" ervoor. Dezelfde vorm als
 * `Field` uit de kit — een lijn eronder (magazine), een afgerond vlak
 * (modern) — maar met het apenstaartje ín
 * het vak, zodat je ziet dat het een handle is.
 */
function HandleField({
  th,
  error,
  ...input
}: TextInputProps & { th: LincinTheme; error?: string | null }) {
  const ink = color("ink");
  const dim = color("ink", "inkDim");
  const letter = th === "magazine" ? { ...serif(), fontSize: 20 } : { ...sans(400), fontSize: 15 };
  return (
    <View style={{ gap: 6 }}>
      <Text style={labelStyle(th, 9, dim)}>Gebruikersnaam</Text>
      <View
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: th === "magazine" ? 0 : 14,
          borderRadius: th === "modern" ? 14 : 0,
          borderWidth: th === "magazine" ? 0 : 1,
          borderBottomWidth: 1,
          borderColor: error ? color("red") : color("ink", "postRule"),
          backgroundColor: th === "magazine" ? "transparent" : color("paper"),
        }}
      >
        <Text style={[letter, { color: dim }]}>@</Text>
        <TextInput
          accessibilityLabel="Gebruikersnaam"
          placeholderTextColor={dim}
          {...input}
          style={[
            letter,
            { flex: 1, minHeight: 46, paddingLeft: 3, color: ink },
            Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null,
          ]}
        />
      </View>
      {error ? (
        <Text style={[labelStyle(th, 9, color("red")), { textTransform: "none", letterSpacing: 0.3 }]}>{error}</Text>
      ) : (
        <Text style={bodyStyle(th, 12, dim)}>
          3–32 tekens. Kleine letters, cijfers, punt of underscore.
        </Text>
      )}
    </View>
  );
}
