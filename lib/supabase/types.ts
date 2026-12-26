/**
 * Hand-maintained database types.
 *
 * ---------------------------------------------------------------
 * DIT BESTAND MOET MEEGROEIEN MET `supabase/migrations/`
 * ---------------------------------------------------------------
 * Elke tabel die hier ontbreekt, geeft `never` terug uit
 * `supabase.from(...)`. Niet als foutmelding op de plek waar de tabel
 * mist, maar als een regen van "Property 'x' does not exist on type
 * 'never'" verderop in `lib/api/`. Dat is precies wat er gebeurd is: het
 * bestand liep 16 tabellen achter, goed voor ~133 van de 173 typefouten
 * in het project, en daardoor was `npm run typecheck` niet meer bruikbaar
 * als poort — echte fouten verdronken in de ruis.
 *
 * Voeg dus bij élke nieuwe migratie de tabel hier toe. De kolommen komen
 * één op één uit de SQL; de `/** 00xx_naam *\/`-verwijzingen hieronder
 * wijzen naar de migratie die de kolom introduceerde, zodat je bij twijfel
 * de bron terugvindt.
 *
 * Regenereren is beter dan bijhouden zodra je toegang hebt:
 *
 *   supabase link --project-ref <ref>
 *   supabase gen types typescript --linked > lib/supabase/types.ts
 *
 * Dat kon hier niet — de CLI is niet gekoppeld en er draait geen lokale
 * instantie — dus is dit handmatig afgeleid uit de 42 migraties.
 */

/** `posts_kind_check` uit 0042_feed_finds, uitgebreid in 0056. */
export type PostKind =
  | "note"
  | "image"
  | "link"
  | "video"
  | "music"
  | "fragment"
  | "fact"
  | "idea"
  | "quote"
  | "swatch";

/** `activity_kind`-enum uit 0031_feed_features. */
export type ActivityKind =
  | "friend_accepted"
  | "post_created"
  | "event_created"
  | "event_joined";

/** `entity_comments.entity_type` uit 0038_entity_comments. */
export type CommentEntityType = "post" | "poll" | "call_plan" | "list";

/** `event_join_policy`-enum uit 0043_event_join_policy. */
export type EventJoinPolicyValue = "open" | "closed";

/**
 * De rij die `list_my_events` en `get_event_meta` teruggeven: een event
 * plus de afgeleide tellingen. Staat hier los omdat beide functies exact
 * dezelfde vorm hebben (zie 0041_event_improvements en 0043_event_join_policy).
 */
export type EventMetaRow = Database["public"]["Tables"]["events"]["Row"] & {
  /** `bigint` in SQL; komt als number over de wire. */
  members_count: number;
  contributions_count: number;
  /** Openstaande toegangsverzoeken. Alleen gevuld voor de host; anders 0. */
  pending_requests_count: number;
};

export type Database = {
  public: {
    Tables: {
      /** 0090 — je eigen privésleutel (base64 X25519); alleen jij leest je rij. */
      /** 0101 — je sleutel, versleuteld met een passkey (lib/crypto/passkey.ts). */
      key_passkeys: {
        Row: { credential_id: string; user_id: string; wrapped: string; created_at: string };
        Insert: { credential_id: string; user_id: string; wrapped: string; created_at?: string };
        Update: { wrapped?: string };
        Relationships: [];
      };
      private_keys: {
        Row: { user_id: string; privkey: string | null; wrapped: string | null; updated_at: string };
        Insert: { user_id: string; privkey?: null; wrapped?: string | null; updated_at?: string };
        Update: { privkey?: null; wrapped?: string | null; updated_at?: string };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string | null;
          avatar_url: string | null;
          identity_pubkey: string;
          created_at: string;
          /** 0035_last_seen — voedt de activiteitsindicator. */
          last_seen_at: string | null;
          /**
           * 0044_bio_follows_boosts — vrije tekst op je profiel.
           * Sinds 0054 markdown; zie lib/richtext.ts.
           */
          bio: string | null;
          /** 0054_profile_hero_links — de plaat bovenaan. */
          hero_url: string | null;
          /** 0054_profile_hero_links — hoogstens tien {label, url}. */
          links: { label: string; url: string }[];
          /** 0058, 0067, 0071, 0081 — magazine | modern; leeg = nooit gekozen (modern). */
          theme: "magazine" | "modern" | null;
          /** 0082 — de eigen kleur; leeg = de kleur uit het id. */
          hue: "orange" | "blue" | "ochre" | "green" | "red" | null;
          /** 0082 — stappen na het aanmaken klaar/overgeslagen; leeg = nog te doen. */
          onboarded_at: string | null;
        };
        Insert: {
          id: string;
          username: string;
          display_name?: string | null;
          avatar_url?: string | null;
          identity_pubkey: string;
          created_at?: string;
          last_seen_at?: string | null;
          bio?: string | null;
          hero_url?: string | null;
          links?: { label: string; url: string }[];
          theme?: "magazine" | "modern" | null;
          hue?: "orange" | "blue" | "ochre" | "green" | "red" | null;
          onboarded_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      /** 0084 — reacties die je voor jezelf verborg. */
      comment_hides: {
        Row: { user_id: string; comment_id: string; created_at: string };
        Insert: { user_id: string; comment_id: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["comment_hides"]["Insert"]>;
        Relationships: [];
      };
      /** 0084 — rapporten; de melder ziet alleen zijn eigen. */
      content_reports: {
        Row: { id: string; reporter_id: string; entity_comment_id: string | null; post_id: string | null; reason: string | null; status: "open" | "handled"; created_at: string };
        Insert: { id?: string; reporter_id?: string; entity_comment_id?: string | null; post_id?: string | null; reason?: string | null; status?: "open" | "handled"; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["content_reports"]["Insert"]>;
        Relationships: [];
      };
      /** 0083 — wat je opende; alleen van jou (geen leesbevestiging). */
      item_seen: {
        Row: { user_id: string; item_id: string; seen_at: string };
        Insert: { user_id: string; item_id: string; seen_at?: string };
        Update: Partial<Database["public"]["Tables"]["item_seen"]["Insert"]>;
        Relationships: [];
      };
      /** 0083 — het einde van je vorige bezoek, over al je toestellen. */
      reading_state: {
        Row: { user_id: string; last_active_at: string };
        Insert: { user_id: string; last_active_at?: string };
        Update: Partial<Database["public"]["Tables"]["reading_state"]["Insert"]>;
        Relationships: [];
      };
      /** 0082 — één vriendcode per persoon; alleen de eigenaar leest hem. */
      friend_codes: {
        Row: { code: string; user_id: string; token: string; created_at: string };
        Insert: { code: string; user_id: string; token?: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["friend_codes"]["Insert"]>;
        Relationships: [];
      };

      profile_devices: {
        Row: {
          user_id: string;
          device_id: string;
          identity_pubkey: string;
          label: string | null;
          created_at: string;
          last_seen_at: string;
        };
        Insert: {
          user_id: string;
          device_id: string;
          identity_pubkey: string;
          label?: string | null;
          created_at?: string;
          last_seen_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profile_devices"]["Insert"]>;
        Relationships: [];
      };

      friendships: {
        Row: {
          id: string;
          requester_id: string;
          addressee_id: string;
          status: "pending" | "accepted" | "blocked";
          created_at: string;
          accepted_at: string | null;
        };
        Insert: {
          id?: string;
          requester_id: string;
          addressee_id: string;
          status?: "pending" | "accepted" | "blocked";
          created_at?: string;
          accepted_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["friendships"]["Insert"]>;
        Relationships: [];
      };

      chats: {
        Row: {
          id: string;
          type: "direct" | "group";
          name: string | null;
          created_by: string | null;
          created_at: string;
          last_message_at: string | null;
          /** 0029_chat_avatar */
          avatar_url: string | null;
          /** 0096 — geheime belkamer, wisselt als iemand vertrekt */
          call_room: string;
        };
        Insert: {
          id?: string;
          type: "direct" | "group";
          name?: string | null;
          created_by: string;
          created_at?: string;
          last_message_at?: string | null;
          avatar_url?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["chats"]["Insert"]>;
        Relationships: [];
      };

      chat_members: {
        Row: {
          chat_id: string;
          user_id: string;
          role: "owner" | "member";
          joined_at: string;
          last_read_at: string | null;
          hidden_at: string | null;
          // Alleen via mark_chat_delivered (0100); bewust niet in Insert/Update.
          last_delivered_at: string | null;
        };
        Insert: {
          chat_id: string;
          user_id: string;
          role?: "owner" | "member";
          joined_at?: string;
          last_read_at?: string | null;
          hidden_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["chat_members"]["Insert"]>;
        Relationships: [];
      };

      messages: {
        Row: {
          id: string;
          chat_id: string;
          sender_id: string;
          recipient_payloads: Record<
            string,
            { ephemeral_pub: string; nonce: string; ciphertext: string }
          >;
          created_at: string;
          /** 0030_message_edit_delete */
          edited_at: string | null;
        };
        Insert: {
          id?: string;
          chat_id: string;
          sender_id: string;
          recipient_payloads: Database["public"]["Tables"]["messages"]["Row"]["recipient_payloads"];
          created_at?: string;
          edited_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["messages"]["Insert"]>;
        Relationships: [];
      };

      message_reactions: {
        Row: {
          message_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          message_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["message_reactions"]["Insert"]>;
        Relationships: [];
      };

      posts: {
        Row: {
          id: string;
          user_id: string;
          image_path: string | null;
          caption: string | null;
          link_url: string | null;
          created_at: string;
          /** 0042_feed_finds — de soort vondst; zie `posts_kind_check`. */
          kind: PostKind;
          source_title: string | null;
          source_author: string | null;
          body_text: string | null;
          tags: string[];
          meta: Record<string, unknown>;
          /** 0055_moodboard — geüploade clip; image_path blijft het voorblad. */
          video_path: string | null;
          /** 0055_moodboard — 'feed' gaat rond, 'profile' staat alleen op je bord. */
          visibility: "feed" | "profile";
          /** 0055_moodboard — gevuld is vastgeprikt bovenaan je bord. */
          pinned_at: string | null;
          /** 0055_moodboard — maat op het moodboard. */
          tile_span: "1x1" | "2x1" | "1x2" | "2x2";
          /** 0056_quote_swatch — alleen bij kind = swatch. #RRGGBB. */
          swatch_hex: string | null;
          /** 0074 — voor één groepsgesprek; null = al je lincs. */
          audience_chat_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          image_path?: string | null;
          caption?: string | null;
          link_url?: string | null;
          created_at?: string;
          kind?: PostKind;
          source_title?: string | null;
          source_author?: string | null;
          body_text?: string | null;
          tags?: string[];
          meta?: Record<string, unknown>;
          video_path?: string | null;
          visibility?: "feed" | "profile";
          pinned_at?: string | null;
          tile_span?: "1x1" | "2x1" | "1x2" | "2x2";
          swatch_hex?: string | null;
          audience_chat_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["posts"]["Insert"]>;
        Relationships: [];
      };

      comments: {
        Row: {
          id: string;
          post_id: string;
          user_id: string;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          user_id: string;
          body: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["comments"]["Insert"]>;
        Relationships: [];
      };

      events: {
        Row: {
          id: string;
          host_user_id: string;
          name: string;
          description: string | null;
          place: string | null;
          cover_image_path: string | null;
          starts_at: string;
          ends_at: string;
          reveal: "during" | "after" | "delayed";
          reveal_delay_hours: number;
          max_guests: number;
          join_code: string;
          join_policy: EventJoinPolicyValue;
          created_at: string;
        };
        Insert: {
          id?: string;
          host_user_id: string;
          name: string;
          description?: string | null;
          place?: string | null;
          cover_image_path?: string | null;
          starts_at: string;
          ends_at: string;
          reveal?: "during" | "after" | "delayed";
          reveal_delay_hours?: number;
          max_guests?: number;
          join_code?: string;
          join_policy?: EventJoinPolicyValue;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["events"]["Insert"]>;
        Relationships: [];
      };

      /** 0043_event_join_policy — verzoeken om binnen te mogen. */
      event_join_requests: {
        Row: {
          event_id: string;
          user_id: string;
          status: "pending" | "approved" | "declined";
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
        };
        Insert: {
          event_id: string;
          user_id: string;
          status?: "pending" | "approved" | "declined";
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["event_join_requests"]["Insert"]
        >;
        Relationships: [];
      };

      event_members: {
        Row: {
          event_id: string;
          user_id: string;
          role: "host" | "guest";
          joined_at: string;
        };
        Insert: {
          event_id: string;
          user_id: string;
          role?: "host" | "guest";
          joined_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_members"]["Insert"]>;
        Relationships: [];
      };

      event_contributions: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          image_path: string | null;
          caption: string | null;
          link_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id: string;
          image_path?: string | null;
          caption?: string | null;
          link_url?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_contributions"]["Insert"]>;
        Relationships: [];
      };

      key_transfers: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          blob: string;
          expires_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          blob: string;
          expires_at?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["key_transfers"]["Insert"]>;
        Relationships: [];
      };

      user_devices: {
        Row: {
          id: string;
          user_id: string;
          push_token: string;
          platform: "ios" | "android" | "web";
          last_seen_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          push_token: string;
          platform: "ios" | "android" | "web";
          last_seen_at?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["user_devices"]["Insert"]>;
        Relationships: [];
      };

      // =============================================================
      // 0031_feed_features — activiteit, polls, belafspraken
      // =============================================================

      activity_events: {
        Row: {
          id: string;
          actor_id: string;
          kind: ActivityKind;
          post_id: string | null;
          event_id: string | null;
          friend_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id: string;
          kind: ActivityKind;
          post_id?: string | null;
          event_id?: string | null;
          friend_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["activity_events"]["Insert"]>;
        Relationships: [];
      };

      polls: {
        Row: {
          id: string;
          user_id: string;
          question: string;
          /** `null` = geen deadline. */
          ends_at: string | null;
          created_at: string;
          /** 0060 — meerdere keuzes per linc. */
          allow_multiple: boolean;
          /** 0063 — het gesprek waarin hij gestuurd werd; `null` = feedpoll. */
          chat_id: string | null;
          /** 0078 — de gekozen kleur; `null` = de kleur van de maker. */
          swatch: string | null;
          /** 0085 — anoniem, en of eigen voorstellen mogen. */
          anonymous: boolean;
          allow_proposals: boolean;
        };
        Insert: {
          id?: string;
          user_id: string;
          question: string;
          ends_at?: string | null;
          created_at?: string;
          allow_multiple?: boolean;
          chat_id?: string | null;
          swatch?: string | null;
          anonymous?: boolean;
          allow_proposals?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["polls"]["Insert"]>;
        Relationships: [];
      };

      poll_options: {
        Row: {
          id: string;
          poll_id: string;
          label: string;
          position: number;
          /** 0085 — wie deze keuze voorstelde; leeg = de maker. */
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          poll_id: string;
          label: string;
          position?: number;
          created_by?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["poll_options"]["Insert"]>;
        Relationships: [];
      };

      poll_votes: {
        Row: {
          id: string;
          poll_option_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          poll_option_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["poll_votes"]["Insert"]>;
        Relationships: [];
      };

      call_plans: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          created_at: string;
          /** 0064 — het gesprek waarin hij gestuurd werd; `null` = feed. */
          chat_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string | null;
          created_at?: string;
          chat_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["call_plans"]["Insert"]>;
        Relationships: [];
      };

      call_plan_slots: {
        Row: {
          id: string;
          call_plan_id: string;
          starts_at: string;
          ends_at: string;
        };
        Insert: {
          id?: string;
          call_plan_id: string;
          starts_at: string;
          ends_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["call_plan_slots"]["Insert"]>;
        Relationships: [];
      };

      call_plan_votes: {
        Row: {
          id: string;
          call_plan_slot_id: string;
          user_id: string;
          available: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          call_plan_slot_id: string;
          user_id: string;
          available?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["call_plan_votes"]["Insert"]>;
        Relationships: [];
      };

      /** 0033_call_plan_invites */
      call_plan_invites: {
        Row: {
          id: string;
          call_plan_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          call_plan_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["call_plan_invites"]["Insert"]>;
        Relationships: [];
      };

      // =============================================================
      // 0032_notifications / 0034_post_reactions / 0009_invites
      // =============================================================

      notifications: {
        Row: {
          id: string;
          user_id: string;
          actor_id: string;
          /** Bijv. 'comment_on_post' | 'comment_on_thread'. */
          type: string;
          post_id: string | null;
          comment_id: string | null;
          /** 0048 — verwijzing naar `entity_comments`; `comment_id` is de oude tabel. */
          entity_comment_id: string | null;
          /** 0041_event_improvements */
          event_id: string | null;
          /** 0048 — soort-specifiek detail, nu de emoji bij een reactie. */
          detail: string | null;
          /** 0049 — de bugmelding waar deze melding over gaat. */
          bug_report_id: string | null;
          /** 0079 — stonden eerder in `post_id`, waar de foreign key ze weigerde. */
          poll_id: string | null;
          call_plan_id: string | null;
          list_id: string | null;
          read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          actor_id: string;
          type: string;
          post_id?: string | null;
          comment_id?: string | null;
          entity_comment_id?: string | null;
          event_id?: string | null;
          detail?: string | null;
          bug_report_id?: string | null;
          poll_id?: string | null;
          call_plan_id?: string | null;
          list_id?: string | null;
          read?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["notifications"]["Insert"]>;
        Relationships: [];
      };

      post_reactions: {
        Row: {
          post_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["post_reactions"]["Insert"]>;
        Relationships: [];
      };

      // 0059_comment_reactions
      comment_reactions: {
        Row: {
          comment_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          comment_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["comment_reactions"]["Insert"]>;
        Relationships: [];
      };

      // 0062_friend_colors — jouw kleur per persoon.
      friend_colors: {
        Row: {
          owner_id: string;
          friend_id: string;
          hue: "orange" | "blue" | "ochre" | "green" | "red" | "acid";
          updated_at: string;
        };
        Insert: {
          owner_id: string;
          friend_id: string;
          hue: "orange" | "blue" | "ochre" | "green" | "red" | "acid";
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["friend_colors"]["Insert"]>;
        Relationships: [];
      };

      // 0044_bio_follows_boosts
      post_follows: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["post_follows"]["Insert"]>;
        Relationships: [];
      };

      post_boosts: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["post_boosts"]["Insert"]>;
        Relationships: [];
      };

      // 0045_post_images — meerdere foto's onder één vondst
      post_images: {
        Row: {
          id: string;
          post_id: string;
          image_path: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          image_path: string;
          position?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["post_images"]["Insert"]>;
        Relationships: [];
      };

      pending_invites: {
        Row: {
          id: string;
          inviter_user_id: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          inviter_user_id: string;
          email: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pending_invites"]["Insert"]>;
        Relationships: [];
      };

      // =============================================================
      // 0036_shared_lists / 0038_entity_comments / 0042_feed_finds
      // =============================================================

      shared_lists: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          emoji?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["shared_lists"]["Insert"]>;
        Relationships: [];
      };

      list_items: {
        Row: {
          id: string;
          list_id: string;
          user_id: string;
          text: string;
          checked: boolean;
          checked_by: string | null;
          checked_at: string | null;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          list_id: string;
          user_id: string;
          text: string;
          checked?: boolean;
          checked_by?: string | null;
          checked_at?: string | null;
          position?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["list_items"]["Insert"]>;
        Relationships: [];
      };

      list_members: {
        Row: {
          list_id: string;
          user_id: string;
        };
        Insert: {
          list_id: string;
          user_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["list_members"]["Insert"]>;
        Relationships: [];
      };

      entity_comments: {
        Row: {
          id: string;
          entity_type: CommentEntityType;
          entity_id: string;
          user_id: string;
          body: string;
          created_at: string;
          edited_at: string | null;
          /** 0084 — de hoofdreactie; leeg = hoofdreactie. */
          parent_id: string | null;
          /** 0046_comment_media — gif of meme bij een reactie. */
          image_path: string | null;
        };
        Insert: {
          id?: string;
          entity_type: CommentEntityType;
          entity_id: string;
          user_id: string;
          body: string;
          created_at?: string;
          edited_at?: string | null;
          parent_id?: string | null;
          image_path?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["entity_comments"]["Insert"]>;
        Relationships: [];
      };

      /**
       * Cache voor link-unfurls. Wordt gevuld door de `unfurl`-edge function,
       * niet door de app zelf — vandaar dat de app hem alleen leest.
       */
      /** 0049_bug_reports — het bord met wat er stuk is. */
      bug_reports: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          body: string | null;
          route: string | null;
          platform: string | null;
          app_version: string | null;
          status: string;
          resolution: string | null;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          body?: string | null;
          route?: string | null;
          platform?: string | null;
          app_version?: string | null;
          status?: string;
          resolution?: string | null;
          created_at?: string;
          resolved_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["bug_reports"]["Insert"]>;
        Relationships: [];
      };
      bug_confirms: {
        Row: {
          report_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          report_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bug_confirms"]["Insert"]>;
        Relationships: [];
      };
      /** 0072 — ik kom / misschien per lid per event. */
      event_rsvps: {
        Row: { event_id: string; user_id: string; status: "yes" | "maybe"; updated_at: string };
        Insert: { event_id: string; user_id: string; status: "yes" | "maybe"; updated_at?: string };
        Update: Partial<{ status: "yes" | "maybe"; updated_at: string }>;
        Relationships: [];
      };
      /** 0070 — voorkeuren per gebruiker, alleen leesbaar voor de eigenaar. */
      user_prefs: {
        Row: { user_id: string; prefs: Record<string, unknown>; updated_at: string };
        Insert: { user_id: string; prefs?: Record<string, unknown>; updated_at?: string };
        Update: Partial<{ user_id: string; prefs: Record<string, unknown>; updated_at: string }>;
        Relationships: [];
      };
      link_previews: {
        Row: {
          url_hash: string;
          url: string;
          canonical_url: string | null;
          provider: string | null;
          kind: string;
          title: string | null;
          description: string | null;
          image_url: string | null;
          site_name: string | null;
          author: string | null;
          embed_url: string | null;
          duration_s: number | null;
          favicon_url: string | null;
          word_count: number | null;
          error: string | null;
          fetched_at: string;
        };
        Insert: {
          url_hash: string;
          url: string;
          canonical_url?: string | null;
          provider?: string | null;
          kind?: string;
          title?: string | null;
          description?: string | null;
          image_url?: string | null;
          site_name?: string | null;
          author?: string | null;
          embed_url?: string | null;
          duration_s?: number | null;
          favicon_url?: string | null;
          word_count?: number | null;
          error?: string | null;
          fetched_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["link_previews"]["Insert"]>;
        Relationships: [];
      };
    };

    Views: {
      accepted_friends: {
        Row: {
          user_id: string;
          friend_id: string;
        };
        Relationships: [];
      };
      /**
       * 0049 — bug_reports plus hoeveel mensen de bug hebben en of jij een
       * van hen bent. `security_invoker`, dus de RLS op de tabel geldt hier
       * onverkort.
       */
      bug_board: {
        Row: Database["public"]["Tables"]["bug_reports"]["Row"] & {
          affected: number;
          confirmed_by_me: boolean;
        };
        Relationships: [];
      };
    };

    Functions: {
      /** 0106 — blokkeren. */
      block_user: { Args: { p_user: string }; Returns: undefined };
      unblock_user: { Args: { p_user: string }; Returns: undefined };
      /** 0108 — een gesprek verlaten; een vertrekkende eigenaar geeft de groep door. */
      leave_chat: { Args: { p_chat: string }; Returns: undefined };
      my_blocked_users: { Args: Record<string, never>; Returns: { id: string; username: string; display_name: string | null; avatar_url: string | null }[] };
      /** 0103 — laatst actief, alleen voor jezelf, je lincs en wie met je in een gesprek zit. */
      last_seen_of: { Args: { p_ids: string[] }; Returns: { id: string; last_seen_at: string }[] };
      /** 0085/0086 — polls. */
      poll_results: { Args: { p_poll_id: string }; Returns: { option_id: string; votes: number }[] };
      poll_voter_count: { Args: { p_poll_id: string }; Returns: number };
      vote_poll_option: { Args: { p_option_id: string }; Returns: string };
      propose_poll_option: { Args: { p_poll_id: string; p_label: string }; Returns: string };
      remove_poll_option: { Args: { p_option_id: string }; Returns: boolean };
      /** 0098 — polls met keuzes, aantallen en eigen stem, voor een hele lijst. */
      feed_polls_with_details: {
        Args: { p_poll_ids: string[] };
        Returns: {
          id: string;
          user_id: string;
          question: string;
          ends_at: string | null;
          created_at: string;
          allow_multiple: boolean;
          swatch: string | null;
          anonymous: boolean;
          allow_proposals: boolean;
          /** Per keuze: id, poll_id, label, position, created_by, votes, voter_ids. */
          options: unknown;
          my_option_ids: string[] | null;
          voter_count: number | null;
        }[];
      };
      /** 0098 — emoji, duwen en reacties per vondst, geteld in de database. */
      post_counts: {
        Args: { p_post_ids: string[]; p_recent_since: string; p_month_since: string };
        Returns: {
          post_id: string;
          reactions: number;
          recent_reactions: number;
          month_reactions: number;
          boosts: number;
          recent_boosts: number;
          month_boosts: number;
          comments: number;
          recent_comments: number;
          month_comments: number;
        }[];
      };
      /** 0083 — "ik ben hier"; schuift alleen vooruit. */
      touch_reading_state: {
        Args: { p_at: string };
        Returns: string;
      };
      /** 0082 — een vriendcode inwisselen; zie lib/api/friend-codes.ts. */
      /** 0088 — wie van deze e-mailhashes al op Lincin zit. */
      match_contacts: {
        Args: { p_hashes: string[] };
        Returns: { hash: string; id: string; username: string; display_name: string | null; avatar_url: string | null; hue: string | null }[];
      };
      redeem_friend_code: {
        Args: { p_code: string };
        Returns: unknown;
      };
      get_or_create_direct_chat: {
        Args: { other_user: string };
        Returns: string;
      };
      create_group_chat: {
        Args: { group_name: string; member_ids: string[] };
        Returns: string;
      };
      mark_chat_read: {
        Args: { p_chat_id: string };
        Returns: void;
      };
      mark_chat_delivered: {
        Args: { p_chat_id: string; p_at: string };
        Returns: void;
      };
      mark_chat_unread: {
        Args: { p_chat_id: string };
        Returns: void;
      };
      my_chat_unread_counts: {
        Args: Record<string, never>;
        Returns: Array<{ chat_id: string; unread_count: number }>;
      };
      /** 0099 — de chatlijst in één vraag: chats, leden, ongelezen, verborgen. */
      my_chat_list: {
        Args: Record<string, never>;
        Returns: Array<{
          id: string;
          type: "direct" | "group";
          name: string | null;
          avatar_url: string | null;
          created_by: string;
          created_at: string;
          last_message_at: string | null;
          hidden_at: string | null;
          unread_count: number;
          members: unknown;
        }>;
      };
      /** 0099 — de laatste n berichten per gesprek, voor de voorbeelden in de lijst. */
      latest_messages_per_chat: {
        Args: { p_chat_ids: string[]; p_n?: number };
        Returns: Array<{
          id: string;
          chat_id: string;
          sender_id: string;
          recipient_payloads: Database["public"]["Tables"]["messages"]["Row"]["recipient_payloads"];
          created_at: string;
          edited_at: string | null;
        }>;
      };
      add_chat_member: {
        Args: { p_chat_id: string; p_user_id: string };
        Returns: void;
      };
      /**
       * 0043_event_join_policy — geeft niet langer een kale event-id terug
       * maar ook wát er gebeurde: bij een gesloten event sta je nog niet
       * binnen, en dan is `status` gelijk aan `"pending"`.
       */
      join_event: {
        Args: { p_join_code: string };
        Returns: {
          event_id: string;
          status: "joined" | "pending" | "member";
        };
      };
      list_event_join_requests: {
        Args: { p_event_id: string };
        Returns: Array<{ user_id: string; created_at: string }>;
      };
      approve_event_join: {
        Args: { p_event_id: string; p_user_id: string };
        Returns: void;
      };
      decline_event_join: {
        Args: { p_event_id: string; p_user_id: string };
        Returns: void;
      };

      /**
       * 0041_event_improvements — de tellingen komen uit een SECURITY
       * DEFINER-functie zodat ze kloppen ook als bijdragen door RLS nog
       * verborgen zijn. `bigint` komt als number binnen over de wire.
       */
      list_my_events: {
        Args: Record<string, never>;
        Returns: EventMetaRow[];
      };
      get_event_meta: {
        Args: { p_event_id: string };
        Returns: EventMetaRow[];
      };

      /** 0027_rekey_rpc — voegt één ontvanger toe aan een bestaand bericht. */
      add_recipient_payload: {
        Args: {
          p_message_id: string;
          p_user_id: string;
          p_payload: Record<string, unknown>;
        };
        Returns: void;
      };

      /** 0095 — jouw berichten waar een huidig lid nog geen kopie van heeft. */
      my_messages_missing_payloads: {
        Args: { p_chat_id?: string | null; p_limit?: number };
        Returns: { message_id: string; chat_id: string; missing: string[] }[];
      };
    };

    Enums: Record<string, never>;
  };
};
