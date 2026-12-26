/**
 * Een gekozen foto klaarmaken voor de upload: niet groter dan nodig.
 *
 * ---------------------------------------------------------------
 * WAAROM DIT BESTAAT
 * ---------------------------------------------------------------
 * Een moderne telefoon levert foto's van 4000 à 8000 pixels breed, 5 tot
 * 15 MB. Die gingen ongewijzigd de bucket in: traag op 4G, duur in
 * opslag, en de server moest elke keer opnieuw dat hele bestand lezen om
 * er een tegel van 900 van te maken (`lib/media.ts`). Geen scherm in de
 * app toont een foto groter dan 2048 aan zijn langste kant — de detailplaat
 * vraagt 1600 — dus alles daarboven is gewicht zonder winst.
 *
 * ---------------------------------------------------------------
 * WAT HIJ DOET, EN WAT NIET
 * ---------------------------------------------------------------
 *   - Alleen verkleinen als de langste kant boven `maxDim` ligt. Een foto
 *     die al klein genoeg is, blijft byte voor byte wat hij was: opnieuw
 *     coderen kost kwaliteit en levert dan niets op.
 *   - De verhouding blijft: we zetten alleen de langste kant vast.
 *   - JPEG eruit, behalve voor een PNG: die kan transparant zijn (een
 *     schermafbeelding, een logo), en JPEG maakt van doorzichtig zwart.
 *     We kijken naar mime en extensie, niet naar de pixels — een PNG
 *     blijft dus altijd een PNG.
 *   - Een GIF (animatie) en video gaan er onaangeroerd door; de omzetter
 *     zou van een GIF één stilstaand beeld maken.
 *   - Lukt het niet (een formaat dat de browser niet kan lezen, zoals HEIC
 *     op web), dan komt het origineel terug. Een grote upload is beter dan
 *     geen upload.
 *
 * Op web werkt `ImageManipulator` via een canvas. De beeldkiezer geeft daar
 * een `blob:`-URL (zie `expo-image-picker` → `readFile`), en een `<img>`
 * laadt die gewoon; het resultaat is weer een `blob:`-URL, die
 * `uriToBytes` met `fetch` leest. Een `data:`-URI werkt op dezelfde
 * manier.
 *
 * De module wordt pas bij de eerste foto geladen, en een fout daarbij is
 * geen fout: `expo-image-manipulator` is een native module, en de
 * runtimeVersion volgt de appversie (app.config.ts). Een OTA-update met
 * deze code op een binary van vóór de module zou bij een import bovenaan
 * het bestand al crashen zodra het scherm laadt; zo uploadt hij gewoon
 * het origineel, zoals voorheen.
 */

export type PreparedImage = {
  uri: string;
  /** Het type van wat er nú achter `uri` zit — kan van HEIC/PNG naar JPEG gaan. */
  mimeType: string | undefined;
  width?: number;
  height?: number;
};

export async function prepareImageForUpload(
  uri: string,
  {
    maxDim = 2048,
    quality = 0.85,
    mimeType,
    width,
    height,
    format,
  }: {
    maxDim?: number;
    quality?: number;
    /** Wat de kiezer meldde (`asset.mimeType`); anders raden we op de extensie. */
    mimeType?: string | null;
    /** De maten van de kiezer, als die er zijn: dan hoeft een kleine foto niet eerst gedecodeerd te worden. */
    width?: number | null;
    height?: number | null;
    /**
     * `"jpeg"`: altijd JPEG eruit, ook voor een PNG of GIF (eerste beeld).
     * Voor de avatars-bucket, die alleen jpeg/png/webp tot 2 MB neemt: een
     * PNG-schermafbeelding van een paar MB werd daar geweigerd. Een video
     * blijft ook dan onaangeroerd.
     */
    format?: "jpeg";
  } = {},
): Promise<PreparedImage> {
  const forceJpeg = format === "jpeg";
  const kind = kindOf(uri, mimeType);
  const original: PreparedImage = { uri, mimeType: mimeType ?? undefined, width: width ?? undefined, height: height ?? undefined };
  if (kind === "passthrough" && !(forceJpeg && !isVideo(uri, mimeType))) return original;
  // De kiezer kende de maat al en die is klein genoeg: niets te doen. Behalve
  // als het formaat om moet: HEIC moet altijd JPEG worden, ook klein. Chrome
  // en Firefox tonen geen HEIC, en de beeldomzetter van Supabase slaat hem
  // over — een iPhone-foto die klein genoeg bleef was op web een kapot beeld.
  const mustConvert = kind === "heic" || (forceJpeg && !isJpeg(uri, mimeType));
  const known = !!width && !!height;
  if (!mustConvert && known && Math.max(width!, height!) <= maxDim) return original;

  let mod: typeof import("expo-image-manipulator");
  try {
    mod = await import("expo-image-manipulator");
  } catch {
    return original;
  }
  const { ImageManipulator, SaveFormat } = mod;
  let ctx: ReturnType<typeof ImageManipulator.manipulate>;
  try {
    ctx = ImageManipulator.manipulate(uri);
  } catch {
    return original;
  }
  // Elk gerenderd beeld houdt een volle bitmap vast (tot ~100 MB bij 24 MP)
  // tot het wordt vrijgegeven; wachten op de garbage collector is op een
  // iPhone met zes foto's na elkaar te laat.
  const rendered: { release(): void }[] = [];
  try {
    let w = known ? width! : 0;
    let h = known ? height! : 0;
    if (!known) {
      // Alleen als de kiezer de maat niet gaf: eerst decoderen om hem te weten.
      const loaded = await ctx.renderAsync();
      rendered.push(loaded);
      w = loaded.width;
      h = loaded.height;
      if (!w || !h) return original;
    }
    const tooBig = Math.max(w, h) > maxDim;
    if (!tooBig && !mustConvert) return { ...original, width: w, height: h };
    // Alleen de langste kant vast; de andere rekent de omzetter mee.
    if (tooBig) ctx.resize(w >= h ? { width: maxDim } : { height: maxDim });
    const resized = await ctx.renderAsync();
    rendered.push(resized);
    const png = kind === "png" && !forceJpeg;
    const saved = await resized.saveAsync({ compress: quality, format: png ? SaveFormat.PNG : SaveFormat.JPEG });
    return { uri: saved.uri, mimeType: png ? "image/png" : "image/jpeg", width: saved.width, height: saved.height };
  } catch {
    return original;
  } finally {
    for (const r of rendered) {
      try {
        r.release();
      } catch {
        // Al vrijgegeven: niets aan te doen.
      }
    }
    try {
      ctx.release();
    } catch {
      // Al vrijgegeven, of het platform kent geen release: niets aan te doen.
    }
  }
}

/**
 * Meerdere gekozen foto's, één voor één. Naast elkaar decodeerde een
 * iPhone tot zes originelen van 12 à 48 megapixel tegelijk in het geheugen,
 * en dan sluit iOS de app zonder melding — midden in het kiezen.
 */
export async function prepareImagesForUpload(
  assets: { uri: string; mimeType?: string | null; width?: number | null; height?: number | null }[],
): Promise<PreparedImage[]> {
  const out: PreparedImage[] = [];
  for (const a of assets) {
    out.push(await prepareImageForUpload(a.uri, { mimeType: a.mimeType, width: a.width, height: a.height }));
  }
  return out;
}

function extOf(uri: string): string {
  return uri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1]?.toLowerCase() ?? "";
}

function isVideo(uri: string, mimeType?: string | null): boolean {
  return !!mimeType?.toLowerCase().startsWith("video/") || ["mp4", "mov", "m4v", "webm"].includes(extOf(uri));
}

function isJpeg(uri: string, mimeType?: string | null): boolean {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime) return mime === "image/jpeg" || mime === "image/jpg";
  return ["jpg", "jpeg"].includes(extOf(uri));
}

/**
 * Wat voor beeld het is, op mime of anders op de extensie (of het type in
 * een `data:`-URI). Onbekend telt als foto: dat is wat een camera levert.
 */
function kindOf(uri: string, mimeType?: string | null): "png" | "heic" | "photo" | "passthrough" {
  const fromData = uri.startsWith("data:") ? uri.slice(5, uri.indexOf(";")) : "";
  const mime = (mimeType || fromData || "").toLowerCase();
  const ext = uri.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/)?.[1]?.toLowerCase() ?? "";
  if (mime.startsWith("video/") || ["mp4", "mov", "m4v", "webm"].includes(ext)) return "passthrough";
  if (mime === "image/gif" || ext === "gif") return "passthrough";
  if (mime === "image/svg+xml" || ext === "svg") return "passthrough";
  if (mime === "image/png" || ext === "png") return "png";
  if (mime === "image/heic" || mime === "image/heif" || ext === "heic" || ext === "heif") return "heic";
  return "photo";
}
