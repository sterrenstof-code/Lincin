import { openLightbox } from "@/components/lincin/Lightbox";
import type { AttachmentInfo } from "@/lib/api/messages";
import { useAttachmentUris } from "@/lib/attachment-cache";

import { GedeeldVak } from "./GesprekkenDesktop";

/**
 * Het beeld dat in een gesprek gedeeld is, in de zijkolom van Gesprekken
 * (catalogus, desktop): twee vakken van 200 hoog per rij (`GedeeldVak`, zoals
 * het ontwerp), met het nummer en de soort, nieuwste eerst. Een klik opent de
 * lichtbak op die foto, met alle andere om doorheen te bladeren. Wie en wat
 * staan er niet onder: een bijlage weet dat niet.
 *
 * De beelden zijn versleuteld; `useAttachmentUris` haalt en ontsleutelt ze,
 * uit dezelfde cache als de draad (lib/attachment-cache.ts).
 */
export function GedeeldeBeelden({ media, naam }: { media: AttachmentInfo[]; naam: string }) {
  const uris = useAttachmentUris(media);
  const klaar = uris.filter((u): u is string => !!u);
  return (
    <div className="grid" style={{ flex: "none", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gridAutoRows: "auto" }} data-meet="gedeeld">
      {media.map((a, i) => {
        const uri = uris[i] ?? null;
        return (
          <GedeeldVak
            key={a.path}
            nr={String(i + 1).padStart(2, "0")}
            soort={a.type === "video" ? "video" : "foto"}
            beeld={uri}
            label={`Gedeeld beeld ${i + 1} van ${media.length}`}
            open={() => {
              if (!uri) return;
              openLightbox({ uris: klaar, index: Math.max(0, klaar.indexOf(uri)), author: naam, kind: "foto", time: "", title: "" });
            }}
          />
        );
      })}
      {/* De rest van de laatste rij: vlak, geen gat in de naad. */}
      {media.length % 2 ? <span style={{ background: "var(--g)" }} /> : null}
    </div>
  );
}
