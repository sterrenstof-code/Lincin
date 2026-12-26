import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { useAuth } from "@/lib/auth/provider";
import { desk } from "@/lib/design/type";
import { takePendingAction } from "@/lib/pending-invite";

export default function Index() {
  const { session, loading } = useAuth();

  /**
   * Een openstaande uitnodiging gaat vóór de feed.
   *
   * `/e/{code}` is de enige link die deze app naar buiten stuurt, en juist
   * de ontvanger daarvan heeft meestal nog geen sessie. Die werd doorgestuurd
   * naar het inlogscherm en kwam daarna uit op een lege feed: het event
   * waarvoor iemand hem uitnodigde was nergens meer te vinden, en de link was
   * eenmalig doorgestuurd. Zie lib/pending-invite.ts.
   *
   * Pas lezen als er een sessie is: zonder sessie gaat het naar het welkom,
   * en een code die hier dan al verbruikt werd (na een herstart midden in
   * het aanmelden) was weg vóór je binnen was. Het lezen is async
   * (AsyncStorage); tot het klaar is blijft de spinner staan, anders flitst
   * de feed even voorbij. `undefined` = nog niet gekeken.
   */
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof takePendingAction>> | undefined>(undefined);
  const hasSession = !!session;
  useEffect(() => {
    if (loading || !hasSession) return;
    let cancelled = false;
    takePendingAction().then(
      (a) => !cancelled && setInvite(a),
      () => !cancelled && setInvite(null)
    );
    return () => {
      cancelled = true;
    };
  }, [loading, hasSession]);

  if (loading || (session && invite === undefined)) {
    return (
      <View className="flex-1 items-center justify-center bg-desk">
        <ActivityIndicator color={desk.ink} />
      </View>
    );
  }

  if (!session) return <Redirect href="/(auth)/welcome" />;
  // Terug naar het uitnodigingsscherm zelf: dat kent de RPC, de drie
  // uitkomsten (open, gesloten, mislukt) en de weg terug. Die logica hier
  // nog eens uitschrijven zou een tweede versie ervan zijn.
  if (invite?.kind === "event") return <Redirect href={`/e/${encodeURIComponent(invite.code)}`} />;
  // Een vriendcode van vóór het aanmelden (0082): nu inwisselen.
  if (invite?.kind === "friend") return <Redirect href={`/c/${encodeURIComponent(invite.code)}`} />;
  return <Redirect href="/(app)/feed" />;
}
