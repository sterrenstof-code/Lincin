import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/**
 * Een tik in de hand bij wat je net deed. Op het web doet het niets.
 *
 * `tick` is licht: voor wat je toch al ziet gebeuren (een hart, een stem,
 * een reactie die in de lijst verschijnt). `done` is de bevestiging van iets
 * dat klaar is en waarvan je het resultaat niet ziet — gedeeld, bewaard.
 */
export function tick() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function done() {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
