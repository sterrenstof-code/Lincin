import { router } from "expo-router";
import { useState } from "react";

import { BackupView, useHerstelcode } from "@/components/KeyGate";
import { RequireSession } from "@/components/RequireSession";
import { HerstelcodeView } from "@/components/lincin/catalogus/schermen/JijViews";
import type { Staat } from "@/components/lincin/catalogus/Taakbalk";
import { useAuth } from "@/lib/auth/provider";
import { useThemeSpec } from "@/lib/design/theme";
import { safeBack } from "@/lib/nav";
import { usePageTitle } from "@/lib/page-title";
import { copyToClipboard } from "@/lib/share";
import { useToast } from "@/lib/toast";

/** Instellingen → Herstelcode: een nieuwe code, de oude vervalt (0094). */
function RecoveryCodeBody() {
  const { session } = useAuth();
  const toast = useToast();
  const catalogus = useThemeSpec().layout === "catalogus";
  const back = () => safeBack(router, "/settings");
  // De oude code vervalt hier; dat mag je niet hoeven raden.
  const done = () => {
    back();
    toast.show("Nieuwe herstelcode bewaard.");
  };
  if (catalogus) return <HerstelcodeCatalogus userId={session!.user.id} terug={back} klaar={done} />;
  return <BackupView userId={session!.user.id} renew onBack={back} onDone={done} />;
}

/**
 * Catalogus (ontwerp "Herstelcode, licht"): tik op het vak met de staat om
 * te kopiëren; Klaar bewaart de code (de vorige vervalt) en gaat terug.
 */
function HerstelcodeCatalogus({ userId, terug, klaar }: { userId: string; terug: () => void; klaar: () => void }) {
  const h = useHerstelcode(userId, true);
  const [gekopieerd, setGekopieerd] = useState<boolean | null>(null);
  const kopieer = async () => setGekopieerd(await copyToClipboard(h.code));
  const bewaar = async () => {
    if (await h.bewaar()) klaar();
  };
  const staat: Staat = h.busy ? "bezig" : h.error ? "fout" : gekopieerd ? "gelukt" : "rust";
  const staatTekst = h.busy
    ? "Bezig met bewaren…"
    : h.error
      ? "Niet bewaard · probeer opnieuw"
      : gekopieerd
        ? "Gekopieerd · zet hem in je wachtwoordbeheerder"
        : gekopieerd === false
          ? "Kopiëren lukte niet · schrijf hem over"
          : "Nog niet gekopieerd · tik om te kopiëren";
  return (
    <HerstelcodeView
      terug={terug}
      status="nog niet"
      code={h.code}
      opmerking="Je vorige code werkt hierna niet meer."
      fout={h.error}
      staat={staat}
      staatTekst={staatTekst}
      kopieer={() => void kopieer()}
      knop={{ label: h.error ? "Opnieuw" : "Klaar", onPress: () => void bewaar(), uit: h.busy }}
    />
  );
}

export default function RecoveryCodeScreen() {
  usePageTitle("Herstelcode");
  return (
    <RequireSession>
      <RecoveryCodeBody />
    </RequireSession>
  );
}
