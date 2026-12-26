import { Platform } from "react-native";

/**
 * Bytes naar Supabase Storage, en terug.
 *
 * Op web is een Blob het handigst. React Native kan geen Blob maken uit een
 * Uint8Array ("Creating blobs from 'ArrayBuffer' … are not supported") en
 * zijn Blob kent geen `arrayBuffer()`. Daar gaat er een ArrayBuffer heen,
 * wat supabase-js ook aanneemt, en komt er een terug via FileReader.
 */
export function uploadBody(bytes: Uint8Array, type: string): Blob | ArrayBuffer {
  if (Platform.OS === "web") return new Blob([bytes as BlobPart], { type });
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function blobBytes(blob: Blob): Promise<Uint8Array> {
  if (Platform.OS === "web" || typeof blob.arrayBuffer === "function") return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error("Lezen lukte niet."));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Wat voor beeld de bytes zelf zeggen dat ze zijn, aan de eerste bytes.
 *
 * De extensie van de URI liegt te vaak: op web is het een `blob:` zonder
 * extensie (dan werd alles `.jpg`, ook een PNG, GIF of HEIC), en na het
 * verkleinen kan een HEIC een JPEG zijn geworden. Een verkeerd label laat
 * de beeldomzetter van Supabase struikelen of maakt van een gif een foto.
 * `null` als het geen beeld is dat we herkennen; dan telt de extensie.
 */
export function sniffImageType(bytes: Uint8Array): { ext: string; mime: string } | null {
  const b = bytes;
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { ext: "gif", mime: "image/gif" };
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (brand === "avif" || brand === "avis") return { ext: "avif", mime: "image/avif" };
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand)) return { ext: "heic", mime: "image/heic" };
  }
  return null;
}
