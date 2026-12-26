import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { createElement, useEffect, useState } from "react";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";

import { bodyStyle, Button, Field, labelStyle, Note, Section, SubPage } from "@/components/lincin/SubPage";
import { useAuth } from "@/lib/auth/provider";
import {
  createEvent,
  getEvent,
  updateEvent,
  type EventJoinPolicy,
  type EventRevealMode,
} from "@/lib/api/events";
import { color, friendColor, hueFor, useScheme, useThemeSpec, type Hue } from "@/lib/design/theme";
import { sans, serif } from "@/lib/design/type";
import { safeBack } from "@/lib/nav";
import { useUnsavedGuard } from "@/lib/unsaved";
import { usePageTitle } from "@/lib/page-title";
import { prepareImageForUpload } from "@/lib/image-prep";
import { useToast } from "@/lib/toast";

function plusHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

function toLocalISO(date: Date): string {
  // yyyy-mm-ddThh:mm formaat voor <input type="datetime-local">
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Hoeveel tekens je nog hebt — pas vanaf het laatste vijfde, zoals
 * `CharCount` het elders doet: een teller die vanaf het eerste teken
 * meeloopt maakt van schrijven een wedstrijd.
 */
function charsLeft(value: string, max: number): string | undefined {
  if (value.length < max * 0.8) return undefined;
  const left = max - value.length;
  return left <= 0 ? "Maximum bereikt" : `Nog ${left} tekens`;
}

/**
 * Nieuw event, in de vorm van het thema (components/lincin/SubPage).
 *
 * Het formulier staat in rubrieken: wat, cover, wanneer, wie, foto's,
 * gasten. De hoofdknop staat onderaan. De kleur van de pagina is die van
 * jou: jij wordt de gastheer, dus het event krijgt straks dezelfde kleur.
 *
 * Met `?edit=<id>` is het hetzelfde formulier voor een bestaand event:
 * vooraf ingevuld, alleen wat, cover en wanneer (toegang staat onder
 * Instellingen op het event zelf), en "Bewaar" in plaats van "Maak event".
 */
export default function EventCreateScreen() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editId = typeof edit === "string" && edit ? edit : null;
  usePageTitle(editId ? "Event bewerken" : "Nieuw event");
  const router = useRouter();
  const qc = useQueryClient();
  const { session } = useAuth();
  const myUserId = session!.user.id;
  const existing = useQuery({
    queryKey: ["event", editId],
    queryFn: () => getEvent(editId!, myUserId),
    enabled: !!editId,
  });

  const defaultStart = plusHours(new Date(), 1);
  const defaultEnd = plusHours(new Date(), 5);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [startsAt, setStartsAt] = useState(toLocalISO(defaultStart));
  const [endsAt, setEndsAt] = useState(toLocalISO(defaultEnd));
  const [reveal, setReveal] = useState<EventRevealMode>("after");
  // Gesloten is de standaard: een event dat per ongeluk open staat kost je
  // gasten die je niet uitgenodigd hebt, en dat kan je achteraf niet meer
  // ongedaan maken.
  const [joinPolicy, setJoinPolicy] = useState<EventJoinPolicy>("closed");
  const [delayHours, setDelayHours] = useState("24");
  const [maxGuests, setMaxGuests] = useState("100");
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverMime, setCoverMime] = useState<string | null>(null);
  /** Bij bewerken: is de cover vervangen of weggehaald? */
  const [coverChanged, setCoverChanged] = useState(false);

  // Het bestaande event vult het formulier één keer.
  const [loaded, setLoaded] = useState(false);
  const ev = existing.data;
  useEffect(() => {
    if (!ev || loaded) return;
    setName(ev.name);
    setDescription(ev.description ?? "");
    setPlace(ev.place ?? "");
    setStartsAt(toLocalISO(new Date(ev.starts_at)));
    setEndsAt(toLocalISO(new Date(ev.ends_at)));
    setCoverUri(ev.cover_url);
    setLoaded(true);
  }, [ev, loaded]);
  const editDirty =
    !!ev &&
    loaded &&
    (name !== ev.name ||
      description !== (ev.description ?? "") ||
      place !== (ev.place ?? "") ||
      startsAt !== toLocalISO(new Date(ev.starts_at)) ||
      endsAt !== toLocalISO(new Date(ev.ends_at)) ||
      coverChanged);

  const [submitting, setSubmitting] = useState(false);

  /**
   * Weglopen met tekst die nog nergens staat.
   *
   * Er was geen enkele bewaking op verlaten in de hele app, en juist hier
   * doet dat pijn: de tekst bestaat nergens anders dan in dit veld — er is
   * geen concept op de server, want de server ziet alleen ciphertext.
   * Tijdens het versturen staat de bewaking uit, anders houdt hij de
   * navigatie tegen die het versturen zelf veroorzaakt.
   */
  useUnsavedGuard(
    !submitting && (editId ? editDirty : name.trim().length > 0 || description.trim().length > 0),
    {
      message: editId
        ? "Je wijzigingen zijn nog niet bewaard. Weggaan betekent dat je ze kwijt bent."
        : "Dit event is nog niet aangemaakt. Weggaan betekent dat je het kwijt bent.",
    }
  );
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function pickCover() {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Geen toegang tot je foto's. Geef Lincin permissie in je systeeminstellingen.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
      allowsEditing: true,
      aspect: [16, 9],
      selectionLimit: 1,
    });
    if (result.canceled || !result.assets[0]) return;
    // Verkleind vóór hij in het vak komt: de cover gaat zo de bucket in,
    // en een origineel van 12 MB is daar alleen maar gewicht.
    const a = result.assets[0];
    const prepared = await prepareImageForUpload(a.uri, { mimeType: a.mimeType, width: a.width, height: a.height });
    setCoverUri(prepared.uri);
    setCoverMime(prepared.mimeType ?? "image/jpeg");
    setCoverChanged(true);
  }

  const trimmedName = name.trim();
  const canSubmit = !submitting && trimmedName.length > 0 && startsAt && endsAt && (!editId || editDirty);

  async function onSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const start = new Date(startsAt);
      const end = new Date(endsAt);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new Error("Ongeldige datum. Formaat: 2025-12-31T18:00");
      }
      if (end <= start) {
        throw new Error("Eindtijd moet na starttijd liggen.");
      }
      if (editId) {
        await updateEvent({
          eventId: editId,
          name: trimmedName,
          description: description || null,
          place: place || null,
          startsAt: start,
          endsAt: end,
          cover: coverChanged ? (coverUri ? { uri: coverUri, mimeType: coverMime } : null) : undefined,
        });
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["event", editId] }),
          qc.invalidateQueries({ queryKey: ["events", myUserId] }),
        ]);
        // Terug naar de eventpagina waar je vandaan kwam: replace zette er
        // een tweede kopie bovenop, en "terug" toonde dan de oude versie.
        safeBack(router, `/event/${editId}`);
        toast.show("Event bewaard.");
        return;
      }
      const created = await createEvent({
        hostUserId: myUserId,
        name: trimmedName,
        description: description || null,
        place: place || null,
        startsAt: start,
        endsAt: end,
        reveal,
        joinPolicy,
        revealDelayHours: reveal === "delayed" ? parseInt(delayHours, 10) || 24 : 0,
        maxGuests: Math.max(1, Math.min(1000, parseInt(maxGuests, 10) || 100)),
        coverUri,
        coverMimeType: coverMime,
      });
      await qc.invalidateQueries({ queryKey: ["events", myUserId] });
      router.replace(`/event/${created.id}`);
      toast.show("Event gemaakt.");
    } catch (e: any) {
      setError(e?.message ?? (editId ? "Kon het event niet bewaren." : "Kon event niet aanmaken."));
      // Mislukt: pas hier mag de knop weer aan, en de bewaking dus ook.
      setSubmitting(false);
    }
  }

  const th = useThemeSpec().id;
  const hue = hueFor(myUserId);

  return (
    <SubPage
      title={editId ? "Event bewerken" : "Nieuw event"}
      kicker="Event"
      back={editId ? `/event/${editId}` : "/(app)/events"}
      tab="events"
      hue={hue}
      keyboard
    >
      {editId && existing.isLoading ? <Note>Laden…</Note> : null}
      {editId && (existing.isError || (existing.isFetched && !ev)) ? <Note tone="red">Dit event kon niet geladen worden.</Note> : null}
      <Section label="Wat" pad>
        <Field
          label="Naam"
          value={name}
          onChangeText={setName}
          placeholder="bv. Paris 2025, Tom's verjaardag…"
          maxLength={80}
        />
        <Field
          label="Beschrijving (optioneel)"
          value={description}
          onChangeText={setDescription}
          placeholder="Een paar lijnen over je event"
          multiline
          maxLength={500}
          hint={charsLeft(description, 500)}
          style={{ minHeight: 84 }}
        />
        <Field
          label="Plek (optioneel)"
          value={place}
          onChangeText={setPlace}
          placeholder="bv. Marken, Paradiso, bij Noor thuis"
          maxLength={80}
        />
      </Section>

      <Section label="Cover (optioneel)" pad>
        {coverUri ? (
          <View style={{ gap: 10 }}>
            <Image
              source={{ uri: coverUri }}
              style={{ width: "100%", height: 190, borderRadius: th === "modern" ? 14 : 0 }}
              contentFit="cover"
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="Vervang" icon="image-outline" small grow onPress={pickCover} />
              <Button
                label="Verwijder"
                icon="trash-outline"
                small
                grow
                onPress={() => {
                  setCoverUri(null);
                  setCoverMime(null);
                  setCoverChanged(true);
                }}
              />
            </View>
          </View>
        ) : (
          <CoverPicker hue={hue} onPress={pickCover} />
        )}
      </Section>

      <Section label="Wanneer" pad>
        <DateInput label="Start" value={startsAt} onChange={setStartsAt} />
        <DateInput label="Einde" value={endsAt} onChange={setEndsAt} />
      </Section>

      {editId ? null : (
      <>
      {/* Toegang — open of gesloten groep */}
      <Section label="Wie mag meedoen" pad>
        <Text style={bodyStyle(th, 13, color("ink", "inkDim"))}>
          De link en QR blijven in beide gevallen deelbaar. Het verschil is
          wat er gebeurt wanneer iemand erop tikt.
        </Text>
        <View style={{ gap: 6 }}>
          <ChoiceOption
            hue={hue}
            active={joinPolicy === "closed"}
            onPress={() => setJoinPolicy("closed")}
            title="Gesloten groep"
            subtitle="Jij keurt elk verzoek goed — geen ongenode gasten"
          />
          <ChoiceOption
            hue={hue}
            active={joinPolicy === "open"}
            onPress={() => setJoinPolicy("open")}
            title="Open groep"
            subtitle="Iedereen met de link komt meteen binnen"
          />
        </View>
      </Section>

      {/* Onthulling */}
      <Section label="Foto's zichtbaar" pad>
        <Text style={bodyStyle(th, 13, color("ink", "inkDim"))}>
          Wanneer mogen gasten elkaars bijdragen zien?
        </Text>
        <View style={{ gap: 6 }}>
          <ChoiceOption
            hue={hue}
            active={reveal === "during"}
            onPress={() => setReveal("during")}
            title="Tijdens het event"
            subtitle="Iedereen ziet alles realtime"
          />
          <ChoiceOption
            hue={hue}
            active={reveal === "after"}
            onPress={() => setReveal("after")}
            title="Na het event"
            subtitle="Surprise-onthulling op het eind"
          />
          <ChoiceOption
            hue={hue}
            active={reveal === "delayed"}
            onPress={() => setReveal("delayed")}
            title="Na vertraging"
            subtitle="X uur na het einde"
          />
        </View>

        {reveal === "delayed" && (
          <Field label="Vertraging (uren)" value={delayHours} onChangeText={setDelayHours} keyboardType="number-pad" />
        )}
      </Section>

      <Section label="Gasten" pad>
        <Field
          label="Aantal gasten (max)"
          value={maxGuests}
          onChangeText={setMaxGuests}
          keyboardType="number-pad"
          hint={
            joinPolicy === "closed"
              ? "1–1000. Ook goedgekeurde verzoeken tellen mee tot deze limiet."
              : "1–1000. Iedereen kan via een gedeelde link of QR meedoen tot deze limiet."
          }
        />
      </Section>
      </>
      )}

      {error ? <Note tone="red">{error}</Note> : null}

      <Button
        label={submitting ? "Bezig…" : editId ? "Bewaar" : "Maak event"}
        icon={editId ? "checkmark" : "add"}
        tone="primary"
        busy={submitting}
        disabled={!canSubmit}
        onPress={onSubmit}
      />
    </SubPage>
  );
}

/**
 * Het vak waar je een cover kiest. Magazine zet het in de kleur van de
 * pagina, als een spread zonder beeld; modern houdt het bij een kader.
 */
function CoverPicker({ hue, onPress }: { hue: Hue; onPress: () => void }) {
  const th = useThemeSpec().id;
  const scheme = useScheme();
  const fc = friendColor(hue, scheme);
  const fg = th === "magazine" ? fc.ink : color("ink", "inkDim");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Kies een cover-foto"
      onPress={onPress}
      style={({ pressed }) => ({
        height: 150,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        opacity: pressed ? 0.8 : 1,
        ...(th === "magazine"
          ? { backgroundColor: fc.fill }
          : { borderRadius: 14, borderWidth: 1, borderColor: color("ink", "postRule"), borderStyle: "dashed", backgroundColor: color("paper") }),
      })}
    >
      <Ionicons name="image-outline" color={fg} size={26} />
      <Text style={th === "magazine" ? { ...serif(true), fontSize: 19, lineHeight: 24, color: fg } : labelStyle(th, 10, fg)}>
        Kies een cover-foto
      </Text>
    </Pressable>
  );
}

/** Het vak rond een invoerveld, zoals `Field` het tekent. */
function fieldBox(th: ReturnType<typeof useThemeSpec>["id"]): ViewStyle {
  return {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: th === "magazine" ? 0 : 14,
    borderRadius: th === "modern" ? 14 : 0,
    borderWidth: th === "magazine" ? 0 : 1,
    borderBottomWidth: 1,
    borderColor: color("ink", "postRule"),
    backgroundColor: th === "magazine" ? "transparent" : color("paper"),
  };
}

/** Cross-platform datetime input. Op web: HTML datetime-local. Native: de kiezer van het toestel. */
function DateInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const th = useThemeSpec().id;
  if (Platform.OS === "web") {
    // Render een HTML5 datetime-local input via createElement zodat we niet
    // tegen react-native-web's TextInput sanitizers oplopen. Het vak eromheen
    // heeft de vorm van `Field`; het veld zelf is kaal. De browser tekent
    // zijn eigen focusring, dus `outline` blijft uit.
    const font = th === "magazine" ? serif() : sans(400);
    return (
      <View style={{ gap: 6 }}>
        <Text style={labelStyle(th, 9, color("ink", "inkDim"))}>{label}</Text>
        <View style={fieldBox(th)}>
          {createElement("input", {
            type: "datetime-local",
            value,
            "aria-label": label,
            onChange: (e: any) => onChange(e.target.value),
            style: {
              backgroundColor: "transparent",
              color: color("ink"),
              border: "none",
              borderRadius: 0,
              padding: "12px 0",
              fontSize: th === "magazine" ? 20 : 15,
              fontFamily: font.fontFamily,
              outline: "none",
              width: "100%",
              boxSizing: "border-box",
            },
          })}
        </View>
      </View>
    );
  }
  return <NativeDateInput label={label} value={value} onChange={onChange} />;
}

/**
 * Native: de kiezer van het toestel. iOS heeft er één voor datum en tijd
 * samen (compact: een knopje dat de kalender opent). Android kent geen
 * gecombineerde; daar eerst de datum, dan de tijd, elk in een eigen venster.
 * `value` blijft dezelfde yyyy-mm-ddThh:mm (lokale tijd) als op web.
 */
function NativeDateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const th = useThemeSpec().id;
  const date = new Date(value);
  const valid = !Number.isNaN(date.getTime());
  const current = valid ? date : new Date();

  if (Platform.OS === "ios") {
    return (
      <View style={{ gap: 6 }}>
        <Text style={labelStyle(th, 9, color("ink", "inkDim"))}>{label}</Text>
        <View style={[fieldBox(th), { alignItems: "flex-start", paddingVertical: 8 }]}>
          <DateTimePicker
            value={current}
            mode="datetime"
            display="compact"
            locale="nl-NL"
            minuteInterval={5}
            accessibilityLabel={label}
            onChange={(_e, d) => d && onChange(toLocalISO(d))}
          />
        </View>
      </View>
    );
  }

  function openAndroid() {
    DateTimePickerAndroid.open({
      value: current,
      mode: "date",
      onChange: (e, d) => {
        if (e.type !== "set" || !d) return;
        DateTimePickerAndroid.open({
          value: d,
          mode: "time",
          is24Hour: true,
          onChange: (e2, t) => {
            if (e2.type !== "set" || !t) return;
            const out = new Date(d);
            out.setHours(t.getHours(), t.getMinutes(), 0, 0);
            onChange(toLocalISO(out));
          },
        });
      },
    });
  }

  const shown = valid
    ? current.toLocaleString("nl-NL", { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
    : "Kies een moment";
  return (
    <View style={{ gap: 6 }}>
      <Text style={labelStyle(th, 9, color("ink", "inkDim"))}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} onPress={openAndroid} style={fieldBox(th)}>
        <Text style={[th === "magazine" ? { ...serif(), fontSize: 20 } : { ...sans(400), fontSize: 15 }, { color: color("ink"), paddingVertical: 12 }]}>
          {shown}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Eén keuze met een regel uitleg eronder.
 *
 * `Choice` uit de kit is een segmentrij met alleen een label; hier moet
 * de uitleg erbij, dus staan de opties onder elkaar. De gekozen optie is
 * inkt in modern, en in magazine de kleur van de pagina.
 */
function ChoiceOption({
  hue,
  active,
  onPress,
  title,
  subtitle,
}: {
  hue: Hue;
  active: boolean;
  onPress: () => void;
  title: string;
  subtitle: string;
}) {
  const th = useThemeSpec().id;
  const scheme = useScheme();
  const fc = friendColor(hue, scheme);
  const ink = color("ink");
  const bg = active ? (th === "magazine" ? fc.fill : ink) : "transparent";
  const fg = active ? (th === "magazine" ? fc.ink : color("paper")) : ink;
  const dim = active ? fg : color("ink", "inkDim");
  const frame: ViewStyle =
    th === "magazine"
      ? active
        ? {}
        : { borderTopWidth: 1, borderBottomWidth: 1, borderColor: color("ink", "postRule") }
      : { borderRadius: 14, borderWidth: 1, borderColor: active ? ink : color("ink", "postRule") };
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          minHeight: 60,
          paddingHorizontal: 14,
          paddingVertical: 10,
          backgroundColor: bg,
          opacity: pressed ? 0.8 : 1,
        },
        frame,
      ]}
    >
      <Ionicons name={active ? "radio-button-on" : "radio-button-off"} color={dim} size={20} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text
          style={[
            th === "magazine"
              ? { ...serif(), fontSize: 20, lineHeight: 24 }
              : { ...sans(400), fontSize: 15.5, lineHeight: 20, letterSpacing: -0.3 },
            { color: fg },
          ]}
        >
          {title}
        </Text>
        <Text style={labelStyle(th, 9, dim)}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}
