import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
// Legacy-ingang: de klassieke functies op de hoofdingang gooien sinds
// SDK 54 bij aanroep. Zie de toelichting in `lib/crypto/file.ts`.
import * as FileSystem from "expo-file-system/legacy";

export type CalendarEvent = {
  title: string;
  description?: string;
  location?: string;
  startsAt: Date;
  endsAt: Date;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toICSDate(d: Date): string {
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`
  );
}

/**
 * Tekst voor een ICS-eigenschap (RFC 5545 §3.3.11): `\`, `;` en `,` zijn
 * scheidingstekens en krijgen een backslash, een nieuwe regel wordt `\n`.
 * Anders breekt een komma in de titel of plek het veld in stukken.
 */
function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Aantal UTF-8-bytes van één tekenpunt. */
function utf8Len(ch: string): number {
  const cp = ch.codePointAt(0)!;
  return cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
}

/**
 * Regels langer dan 75 octets vouwen (RFC 5545 §3.1): CRLF + spatie. Per
 * tekenpunt geteld, zodat een emoji of é nooit middendoor gaat.
 */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let len = 0;
  for (const ch of line) {
    const n = utf8Len(ch);
    // Vervolgregels beginnen met een spatie; die telt mee in de 75.
    if (len + n > 75) {
      out.push(cur);
      cur = " ";
      len = 1;
    }
    cur += ch;
    len += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

function generateICS(event: CalendarEvent): string {
  const uid = `${Date.now()}@lincin`;
  const now = toICSDate(new Date());
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lincin//Lincin//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${toICSDate(event.startsAt)}`,
    `DTEND:${toICSDate(event.endsAt)}`,
    `SUMMARY:${escapeText(event.title)}`,
    event.description ? `DESCRIPTION:${escapeText(event.description)}` : "",
    event.location ? `LOCATION:${escapeText(event.location)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .map(fold)
    .join("\r\n");
}

export async function downloadCalendarEvent(event: CalendarEvent): Promise<void> {
  const ics = generateICS(event);
  const filename = `${event.title.replace(/[^a-z0-9]/gi, "_")}.ics`;

  if (Platform.OS === "web") {
    // Trigger browser download
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  // Native: een file:// uit de cache openen mag niet (iOS kan het niet,
  // Android 7+ weigert het). Het deelvenster biedt "Agenda" zelf aan.
  const path = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(path, ics, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(path, { mimeType: "text/calendar", UTI: "com.apple.ical.ics", dialogTitle: event.title });
}
