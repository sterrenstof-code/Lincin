import { router } from "expo-router";
import { Component, Fragment, type ReactNode } from "react";
import { DevSettings, Pressable, Text, View } from "react-native";

type Props = { children: ReactNode };
type State = { error: Error | null; resetKey: number };

/**
 * Vangt onverwachte React-render-errors op zodat we niet op een wit scherm
 * eindigen — vooral nuttig op web waar de Hermes-style red box ontbreekt.
 * Toont een paper-cream fallback met reload-knop en, in dev, de stacktrace.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    // Loggen naar console zodat we het in DevTools terugzien. Voor MVP geen
    // remote logging — voegen we later toe (Sentry, Logflare, whatever).
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  /**
   * "Herlaad app" moet ook op native écht opnieuw beginnen.
   *
   * Eerst zette dit alleen de fout terug, en dan tekende dezelfde boom op
   * hetzelfde scherm met dezelfde gegevens — een fout die elke keer optreedt
   * kwam meteen terug, en de knop deed voor je gevoel niets. Nu: de JS
   * opnieuw laden via expo-updates (in productie), via DevSettings in dev,
   * en lukt geen van beide, dan de boom van nul (nieuwe `key`) op de feed.
   */
  handleReload = async () => {
    if (typeof window !== "undefined" && window.location) {
      window.location.reload();
      return;
    }
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      DevSettings.reload();
      return;
    }
    try {
      // Pas hier geladen: een native module bovenaan importeren kan een
      // build zonder die module al bij het starten laten vallen.
      const Updates = await import("expo-updates");
      await Updates.reloadAsync();
      return;
    } catch {
      // Geen expo-updates in deze build, of uitgeschakeld: val terug.
    }
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1 }));
    setTimeout(() => {
      try {
        router.replace("/(app)/feed");
      } catch {
        // Navigatie nog niet klaar; de nieuwe boom begint dan bij de start.
      }
    }, 0);
  };

  render() {
    if (!this.state.error) return <Fragment key={this.state.resetKey}>{this.props.children}</Fragment>;
    const isDev = typeof __DEV__ !== "undefined" && __DEV__;
    return (
      <View className="flex-1 bg-desk items-center justify-center px-8">
        <View className="bg-paper p-6 w-full max-w-md">
          <Text className="text-ink text-2xl font-bold mb-2">
            Er ging iets mis.
          </Text>
          <Text className="text-ink-soft text-base mb-5 leading-6">
            Lincin liep tegen een onverwachte fout aan. Laad opnieuw — meestal
            is dat genoeg. Blijft het terugkomen, geef ons een seintje.
          </Text>
          <Pressable
            onPress={() => void this.handleReload()}
            className="bg-ink active:bg-ink-soft px-6 py-3 items-center"
          >
            <Text className="text-cream font-semibold">Herlaad app</Text>
          </Pressable>
          {isDev && (
            <View className="mt-5 pt-5 border-t border-line-paper">
              <Text className="text-ink-muted text-xs font-mono">
                {this.state.error.name}: {this.state.error.message}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  }
}
