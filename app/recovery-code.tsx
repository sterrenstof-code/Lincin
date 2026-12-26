import { router } from "expo-router";

import { BackupView } from "@/components/KeyGate";
import { RequireSession } from "@/components/RequireSession";
import { useAuth } from "@/lib/auth/provider";
import { safeBack } from "@/lib/nav";
import { usePageTitle } from "@/lib/page-title";
import { useToast } from "@/lib/toast";

/** Instellingen → Herstelcode: een nieuwe code, de oude vervalt (0094). */
function RecoveryCodeBody() {
  const { session } = useAuth();
  const toast = useToast();
  const back = () => safeBack(router, "/settings");
  // De oude code vervalt hier; dat mag je niet hoeven raden.
  const done = () => {
    back();
    toast.show("Nieuwe herstelcode bewaard.");
  };
  return <BackupView userId={session!.user.id} renew onBack={back} onDone={done} />;
}

export default function RecoveryCodeScreen() {
  usePageTitle("Herstelcode");
  return (
    <RequireSession>
      <RecoveryCodeBody />
    </RequireSession>
  );
}
