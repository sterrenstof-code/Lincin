import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "../supabase/client";

/**
 * Ephemeral typing-indicator channel. Uses Supabase Realtime broadcast (no DB
 * writes). Each chat has its own channel; clients send a "typing" event
 * throttled to ~once per 2s while the user is composing, and clear themselves
 * on the receiver side after 4s of inactivity.
 */

type TypingEvent = {
  user_id: string;
  name: string;
};

type TypingHandle = {
  channel: RealtimeChannel;
  /** Send a typing event from the current user; throttled to once per 2 seconds. */
  sendTyping(name: string): void;
  /** Cleanly unsubscribe. */
  unsubscribe(): void;
};

const SEND_THROTTLE_MS = 2000;

/** Re-export of the receiver indicator's expiration (in ms) for use in UIs. */
export const TYPING_EXPIRY_MS = 5000; // "verdwijnt na 5 s stilte" (HANDOFF okt 2026)

/**
 * Eén kanaal per gesprek op dit toestel, gedeeld door wie erom vraagt.
 *
 * Ditzelfde gesprek kan twee keer gemount staan (een stack houdt een scherm
 * in leven als je erbovenop navigeert). `supabase.channel(naam)` geeft dan
 * het bestaande kanaal terug, en wie als eerste wegging deed
 * `removeChannel` — waarmee het andere exemplaar zonder kanaal zat: geen
 * "aan het typen…" meer, in beide richtingen. Een unieke naam
 * (`uniqueTopic`) kan hier niet: broadcast gaat per naam, dan zit iedereen
 * in zijn eigen kamer (zie lib/supabase/channel.ts). Dus tellen we wie er
 * meeluistert en sluiten pas als de laatste weg is.
 */
type Shared = {
  channel: RealtimeChannel;
  listeners: Set<(evt: TypingEvent) => void>;
};
const sharedByChat = new Map<string, Shared>();

function openShared(chatId: string): Shared {
  const hit = sharedByChat.get(chatId);
  if (hit) return hit;
  const listeners = new Set<(evt: TypingEvent) => void>();
  const channel = supabase.channel(`chat-typing:${chatId}`, {
    config: { broadcast: { self: false } },
  });
  channel
    .on("broadcast", { event: "typing" }, (payload) => {
      const evt = (payload.payload ?? {}) as TypingEvent;
      if (!evt.user_id) return;
      for (const l of listeners) l(evt);
    })
    .subscribe();
  const shared = { channel, listeners };
  sharedByChat.set(chatId, shared);
  return shared;
}

export function subscribeToTyping(
  chatId: string,
  myUserId: string,
  onTyping: (event: TypingEvent) => void
): TypingHandle {
  const shared = openShared(chatId);
  const listener = (evt: TypingEvent) => {
    if (evt.user_id === myUserId) return;
    onTyping(evt);
  };
  shared.listeners.add(listener);
  const { channel } = shared;

  let lastSent = 0;
  let closed = false;

  return {
    channel,
    sendTyping(name: string) {
      if (closed) return;
      const now = Date.now();
      if (now - lastSent < SEND_THROTTLE_MS) return;
      lastSent = now;
      channel.send({
        type: "broadcast",
        event: "typing",
        payload: { user_id: myUserId, name },
      });
    },
    unsubscribe() {
      if (closed) return;
      closed = true;
      shared.listeners.delete(listener);
      if (shared.listeners.size > 0) return;
      if (sharedByChat.get(chatId) === shared) sharedByChat.delete(chatId);
      // removeChannel haalt de channel uit Supabase's interne registry,
      // niet enkel uit subscribed-state. Voorkomt de "cannot add callbacks
      // after subscribe()" race onder React StrictMode.
      supabase.removeChannel(channel);
    },
  };
}
