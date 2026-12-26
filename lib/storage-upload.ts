/**
 * Een bestand van schijf naar een (onversleutelde) Storage-bucket.
 *
 * ---------------------------------------------------------------
 * WAAROM NIET VIA `supabase.storage.upload`
 * ---------------------------------------------------------------
 * Op native moest het bestand daarvoor eerst helemaal in JS staan:
 * `uriToBytes` leest het als base64-tekst en decodeert dat. Een video van
 * 60 MB werd zo ~80 MB tekst plus 60 MB bytes plus een kopie voor de body —
 * rond de 200 MB, en dan sluit iOS de app zonder melding.
 *
 * `uploadAsync` streamt het bestand vanaf schijf; JS ziet geen byte. We
 * doen precies wat supabase-js zelf doet bij een niet-Blob body (zie
 * `uploadOrUpdate` in @supabase/storage-js): POST naar
 * `/storage/v1/object/{bucket}/{pad}` met `x-upsert`, `content-type` en
 * `cache-control: max-age=3600`, plus de sessietoken en de anon key.
 *
 * Op web blijft het de bestaande weg: daar is het een `blob:`-URL die de
 * browser zelf beheert, en `fetch` + Blob kost geen base64-omweg.
 *
 * Alleen voor buckets zonder versleuteling. Chatbijlagen moeten in het
 * geheugen versleuteld worden en gaan hier dus nooit langs.
 */
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

import { uriToBytes } from "./crypto/file";
import { PlainError } from "./errors";
import { supabase } from "./supabase/client";
import { uploadBody } from "./upload-body";

const MB = 1024 * 1024;

/** De `file_size_limit` per bucket (0019 voor event-photos, 0055 voor posts). */
export const BUCKET_LIMIT = {
  posts: 50 * MB,
  "event-photos": 100 * MB,
} as const;

type UnencryptedBucket = keyof typeof BUCKET_LIMIT;

/** "Deze video is 80 MB; dat kan tot 50 MB." — of null als hij past. */
export function tooLargeMessage(
  bucket: UnencryptedBucket,
  size: number | null | undefined,
  what = "Dit bestand",
): string | null {
  const limit = BUCKET_LIMIT[bucket];
  if (!size || size <= limit) return null;
  return `${what} is ${Math.ceil(size / MB)} MB; dat kan tot ${limit / MB} MB.`;
}

export async function uploadFileToBucket(
  bucket: UnencryptedBucket,
  path: string,
  uri: string,
  contentType: string,
  { upsert = false }: { upsert?: boolean } = {},
): Promise<void> {
  if (Platform.OS === "web") {
    const bytes = await uriToBytes(uri);
    const tooBig = tooLargeMessage(bucket, bytes.byteLength);
    if (tooBig) throw new PlainError(tooBig);
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, uploadBody(bytes, contentType), { contentType, upsert });
    if (error) throw error;
    return;
  }

  // Vóór de upload: een te groot bestand eerst 100 MB laten versturen om
  // daarna een vage serverfout te krijgen, is twee keer verliezen.
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) throw new PlainError("Dit bestand is niet meer te vinden. Kies het opnieuw.");
  const tooBig = tooLargeMessage(bucket, info.size);
  if (tooBig) throw new PlainError(tooBig);

  // `getSession` ververst een verlopen token, net als supabase-js zelf doet.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new PlainError("Je bent uitgelogd. Log opnieuw in en probeer het nog eens.");

  const base = process.env.EXPO_PUBLIC_SUPABASE_URL!.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/|\/$/g, "").replace(/\/+/g, "/");
  const res = await FileSystem.uploadAsync(`${base}/storage/v1/object/${bucket}/${cleanPath}`, uri, {
    httpMethod: "POST",
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
      authorization: `Bearer ${token}`,
      "content-type": contentType,
      "cache-control": "max-age=3600",
      "x-upsert": String(upsert),
    },
  });
  if (res.status >= 200 && res.status < 300) return;

  // Dezelfde vorm als een StorageError, zodat `humanizeError` hem herkent.
  let message = `Upload mislukt (${res.status})`;
  try {
    const body = JSON.parse(res.body) as { message?: string; error?: string };
    message = body.message || body.error || message;
  } catch {
    // Geen JSON: de status zegt dan genoeg.
  }
  if (res.status === 413) throw new PlainError(`Dit bestand is te groot; dat kan tot ${BUCKET_LIMIT[bucket] / MB} MB.`);
  throw Object.assign(new Error(message), { statusCode: String(res.status) });
}
