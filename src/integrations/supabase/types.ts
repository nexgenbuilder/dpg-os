export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activities: {
        Row: {
          activity_type: string
          actor_id: string | null
          body: string | null
          created_at: string
          id: string
          metadata: Json
          related_id: string
          related_type: string
          title: string
        }
        Insert: {
          activity_type: string
          actor_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          related_id: string
          related_type: string
          title: string
        }
        Update: {
          activity_type?: string
          actor_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          metadata?: Json
          related_id?: string
          related_type?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_action_requests: {
        Row: {
          args: Json | null
          conversation_id: string | null
          decided_via: string | null
          expires_at: string
          id: string
          outcome: string | null
          requested_at: string
          source: string
          tool: string
          tool_call_id: string
          used_at: string | null
          user_id: string
          voice_phrase: string | null
        }
        Insert: {
          args?: Json | null
          conversation_id?: string | null
          decided_via?: string | null
          expires_at?: string
          id?: string
          outcome?: string | null
          requested_at?: string
          source?: string
          tool: string
          tool_call_id: string
          used_at?: string | null
          user_id: string
          voice_phrase?: string | null
        }
        Update: {
          args?: Json | null
          conversation_id?: string | null
          decided_via?: string | null
          expires_at?: string
          id?: string
          outcome?: string | null
          requested_at?: string
          source?: string
          tool?: string
          tool_call_id?: string
          used_at?: string | null
          user_id?: string
          voice_phrase?: string | null
        }
        Relationships: []
      }
      ai_actions: {
        Row: {
          action_type: string
          created_at: string
          id: string
          payload: Json
          prompt: string
          requested_by: string | null
          result: string | null
          status: string
        }
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          payload?: Json
          prompt: string
          requested_by?: string | null
          result?: string | null
          status?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          payload?: Json
          prompt?: string
          requested_by?: string | null
          result?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_actions_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_summaries: {
        Row: {
          created_at: string
          generated_by: string
          id: string
          related_id: string
          related_type: string
          summary: string
        }
        Insert: {
          created_at?: string
          generated_by?: string
          id?: string
          related_id: string
          related_type: string
          summary: string
        }
        Update: {
          created_at?: string
          generated_by?: string
          id?: string
          related_id?: string
          related_type?: string
          summary?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          conversation_id: string | null
          created_at: string
          duration_ms: number
          error: string | null
          id: string
          input_tokens: number
          model: string
          output_tokens: number
          status: string
          surface: string
          user_id: string
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          error?: string | null
          id?: string
          input_tokens?: number
          model: string
          output_tokens?: number
          status?: string
          surface?: string
          user_id?: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          duration_ms?: number
          error?: string | null
          id?: string
          input_tokens?: number
          model?: string
          output_tokens?: number
          status?: string
          surface?: string
          user_id?: string
        }
        Relationships: []
      }
      assemblies: {
        Row: {
          created_at: string
          description: string | null
          id: string
          measurement_unit: string
          name: string
          project_type: Database["public"]["Enums"]["project_type"] | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          measurement_unit?: string
          name: string
          project_type?: Database["public"]["Enums"]["project_type"] | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          measurement_unit?: string
          name?: string
          project_type?: Database["public"]["Enums"]["project_type"] | null
        }
        Relationships: []
      }
      assembly_materials: {
        Row: {
          assembly_id: string
          id: string
          item_id: string | null
          material_name: string
          quantity_per_unit: number
          sort_order: number
          unit: string
          waste_factor: number
        }
        Insert: {
          assembly_id: string
          id?: string
          item_id?: string | null
          material_name: string
          quantity_per_unit?: number
          sort_order?: number
          unit?: string
          waste_factor?: number
        }
        Update: {
          assembly_id?: string
          id?: string
          item_id?: string | null
          material_name?: string
          quantity_per_unit?: number
          sort_order?: number
          unit?: string
          waste_factor?: number
        }
        Relationships: [
          {
            foreignKeyName: "assembly_materials_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_materials_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_conversations: {
        Row: {
          context_id: string | null
          context_type: string | null
          created_at: string
          id: string
          last_message_at: string
          owner_id: string
          title: string
          updated_at: string
        }
        Insert: {
          context_id?: string | null
          context_type?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          owner_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          context_id?: string | null
          context_type?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          owner_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_conversations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_messages: {
        Row: {
          content: Json
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        Insert: {
          content: Json
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          content?: Json
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          created_at: string
          id: string
          new_value: string | null
          previous_value: string | null
          record_id: string | null
          record_label: string | null
          record_type: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: string
          new_value?: string | null
          previous_value?: string | null
          record_id?: string | null
          record_label?: string | null
          record_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          created_at?: string
          id?: string
          new_value?: string | null
          previous_value?: string | null
          record_id?: string | null
          record_label?: string | null
          record_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          automation_id: string
          created_at: string
          detail: string | null
          id: string
          status: string
          trigger_record_id: string | null
          trigger_record_type: string | null
        }
        Insert: {
          automation_id: string
          created_at?: string
          detail?: string | null
          id?: string
          status?: string
          trigger_record_id?: string | null
          trigger_record_type?: string | null
        }
        Update: {
          automation_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          status?: string
          trigger_record_id?: string | null
          trigger_record_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_settings: {
        Row: {
          id: boolean
          live_voice_enabled: boolean
          n8n_base_url: string | null
          outbound_enabled: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          live_voice_enabled?: boolean
          n8n_base_url?: string | null
          outbound_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          live_voice_enabled?: boolean
          n8n_base_url?: string | null
          outbound_enabled?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      automations: {
        Row: {
          actions: Json
          conditions: Json
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          last_run_at: string | null
          name: string
          run_count: number
          status: string
          trigger_event: string
          updated_at: string
          wait_days: number
        }
        Insert: {
          actions?: Json
          conditions?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          last_run_at?: string | null
          name: string
          run_count?: number
          status?: string
          trigger_event: string
          updated_at?: string
          wait_days?: number
        }
        Update: {
          actions?: Json
          conditions?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          last_run_at?: string | null
          name?: string
          run_count?: number
          status?: string
          trigger_event?: string
          updated_at?: string
          wait_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bid_documents: {
        Row: {
          archived: boolean
          content_text: string | null
          created_at: string
          created_by: string | null
          estimate_id: string
          id: string
          kind: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string | null
          title: string
          updated_at: string
        }
        Insert: {
          archived?: boolean
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id: string
          id?: string
          kind?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          content_text?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id?: string
          id?: string
          kind?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bid_documents_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      bid_sessions: {
        Row: {
          assistant_conversation_id: string
          created_at: string
          created_by: string
          estimate_version_id: string
          id: string
          opportunity_id: string | null
          project_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          assistant_conversation_id: string
          created_at?: string
          created_by: string
          estimate_version_id: string
          id?: string
          opportunity_id?: string | null
          project_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assistant_conversation_id?: string
          created_at?: string
          created_by?: string
          estimate_version_id?: string
          id?: string
          opportunity_id?: string | null
          project_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bid_sessions_assistant_conversation_id_fkey"
            columns: ["assistant_conversation_id"]
            isOneToOne: true
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bid_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bid_sessions_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bid_sessions_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bid_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_authors: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          id: string
          name: string
          profile_id: string | null
          title: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          id?: string
          name: string
          profile_id?: string | null
          title?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          id?: string
          name?: string
          profile_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_authors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_categories: {
        Row: {
          description: string | null
          id: string
          name: string
          slug: string
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      blog_post_tags: {
        Row: {
          post_id: string
          tag_id: string
        }
        Insert: {
          post_id: string
          tag_id: string
        }
        Update: {
          post_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "blog_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: string | null
          body: string
          canonical_url: string | null
          category_id: string | null
          created_at: string
          excerpt: string | null
          featured_image_url: string | null
          id: string
          is_featured: boolean
          meta_description: string | null
          publish_at: string | null
          published_at: string | null
          seo_title: string | null
          slug: string
          social_image_url: string | null
          status: Database["public"]["Enums"]["blog_status"]
          title: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          body?: string
          canonical_url?: string | null
          category_id?: string | null
          created_at?: string
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_featured?: boolean
          meta_description?: string | null
          publish_at?: string | null
          published_at?: string | null
          seo_title?: string | null
          slug: string
          social_image_url?: string | null
          status?: Database["public"]["Enums"]["blog_status"]
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          canonical_url?: string | null
          category_id?: string | null
          created_at?: string
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_featured?: boolean
          meta_description?: string | null
          publish_at?: string | null
          published_at?: string | null
          seo_title?: string | null
          slug?: string
          social_image_url?: string | null
          status?: Database["public"]["Enums"]["blog_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "blog_authors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_revisions: {
        Row: {
          body: string
          created_at: string
          edited_by: string | null
          id: string
          post_id: string
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          edited_by?: string | null
          id?: string
          post_id: string
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          edited_by?: string | null
          id?: string
          post_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_revisions_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_revisions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_tags: {
        Row: {
          id: string
          name: string
          slug: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      change_order_events: {
        Row: {
          action: string
          actor_id: string | null
          change_order_id: string
          created_at: string
          id: string
          previous_record: Json | null
          project_id: string
          record: Json
        }
        Insert: {
          action: string
          actor_id?: string | null
          change_order_id: string
          created_at?: string
          id?: string
          previous_record?: Json | null
          project_id: string
          record: Json
        }
        Update: {
          action?: string
          actor_id?: string | null
          change_order_id?: string
          created_at?: string
          id?: string
          previous_record?: Json | null
          project_id?: string
          record?: Json
        }
        Relationships: [
          {
            foreignKeyName: "change_order_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_order_events_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_order_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      change_orders: {
        Row: {
          adjusts_change_order_id: string | null
          amount: number
          approval_reference: string | null
          approval_review_token: string | null
          approved_at: string | null
          approved_by: string | null
          approved_on: string | null
          code: string
          cost_impact: number | null
          cost_notes: string
          cost_recorded_at: string | null
          cost_recorded_by: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_legacy: boolean
          project_id: string
          revision: number
          status: string
          updated_at: string
        }
        Insert: {
          adjusts_change_order_id?: string | null
          amount?: number
          approval_reference?: string | null
          approval_review_token?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_on?: string | null
          code: string
          cost_impact?: number | null
          cost_notes?: string
          cost_recorded_at?: string | null
          cost_recorded_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_legacy?: boolean
          project_id: string
          revision?: number
          status?: string
          updated_at?: string
        }
        Update: {
          adjusts_change_order_id?: string | null
          amount?: number
          approval_reference?: string | null
          approval_review_token?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_on?: string | null
          code?: string
          cost_impact?: number | null
          cost_notes?: string
          cost_recorded_at?: string | null
          cost_recorded_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_legacy?: boolean
          project_id?: string
          revision?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_adjusts_change_order_id_fkey"
            columns: ["adjusts_change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_cost_recorded_by_fkey"
            columns: ["cost_recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_mentions: {
        Row: {
          communication_id: string
          created_at: string
          id: string
          mentioned_by: string | null
          mentioned_user_id: string
        }
        Insert: {
          communication_id: string
          created_at?: string
          id?: string
          mentioned_by?: string | null
          mentioned_user_id: string
        }
        Update: {
          communication_id?: string
          created_at?: string
          id?: string
          mentioned_by?: string | null
          mentioned_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_mentions_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: false
            referencedRelation: "communications"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_draft_reviews: {
        Row: { communication_id: string; author_id: string; recipient_to: string; recipient_cc: string | null; subject: string; body: string; related_type: string; related_id: string; contact_id: string | null; reviewed_at: string }
        Insert: { communication_id: string; author_id: string; recipient_to: string; recipient_cc?: string | null; subject: string; body: string; related_type: string; related_id: string; contact_id?: string | null; reviewed_at?: string }
        Update: { communication_id?: string; author_id?: string; recipient_to?: string; recipient_cc?: string | null; subject?: string; body?: string; related_type?: string; related_id?: string; contact_id?: string | null; reviewed_at?: string }
        Relationships: [{ foreignKeyName: "communication_draft_reviews_communication_id_fkey"; columns: ["communication_id"]; isOneToOne: true; referencedRelation: "communications"; referencedColumns: ["id"] }]
      }
      communications: {
        Row: {
          actor_id: string | null
          body: string | null
          comm_type: string
          contact_id: string | null
          created_at: string
          direction: string
          id: string
          occurred_at: string
          related_id: string | null
          related_label: string | null
          related_type: string | null
          status: string
          subject: string | null
        }
        Insert: {
          actor_id?: string | null
          body?: string | null
          comm_type?: string
          contact_id?: string | null
          created_at?: string
          direction?: string
          id?: string
          occurred_at?: string
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          status?: string
          subject?: string | null
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          comm_type?: string
          contact_id?: string | null
          created_at?: string
          direction?: string
          id?: string
          occurred_at?: string
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "communications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communications_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          city: string | null
          company_type: Database["public"]["Enums"]["company_type"]
          created_at: string
          email: string | null
          id: string
          last_interaction_at: string | null
          name: string
          next_interaction_at: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          relationship_owner_id: string | null
          relationship_tier: Database["public"]["Enums"]["relationship_tier"]
          state: string | null
          tags: string[]
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          company_type?: Database["public"]["Enums"]["company_type"]
          created_at?: string
          email?: string | null
          id?: string
          last_interaction_at?: string | null
          name: string
          next_interaction_at?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          relationship_owner_id?: string | null
          relationship_tier?: Database["public"]["Enums"]["relationship_tier"]
          state?: string | null
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          company_type?: Database["public"]["Enums"]["company_type"]
          created_at?: string
          email?: string | null
          id?: string
          last_interaction_at?: string | null
          name?: string
          next_interaction_at?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          relationship_owner_id?: string | null
          relationship_tier?: Database["public"]["Enums"]["relationship_tier"]
          state?: string | null
          tags?: string[]
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_relationship_owner_id_fkey"
            columns: ["relationship_owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          address: string | null
          city: string | null
          company_id: string | null
          contact_type: string
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_interaction_at: string | null
          last_name: string
          lead_source: string | null
          next_interaction_at: string | null
          notes: string | null
          owner_id: string | null
          phone: string | null
          postal_code: string | null
          relationship_category: string | null
          role_title: string | null
          state: string | null
          tags: string[]
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          company_id?: string | null
          contact_type?: string
          created_at?: string
          email?: string | null
          first_name: string
          id?: string
          last_interaction_at?: string | null
          last_name: string
          lead_source?: string | null
          next_interaction_at?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          postal_code?: string | null
          relationship_category?: string | null
          role_title?: string | null
          state?: string | null
          tags?: string[]
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          company_id?: string | null
          contact_type?: string
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_interaction_at?: string | null
          last_name?: string
          lead_source?: string | null
          next_interaction_at?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          postal_code?: string | null
          relationship_category?: string | null
          role_title?: string | null
          state?: string | null
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_categories: {
        Row: {
          cost_group: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          cost_group?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          cost_group?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      estimate_cost_lines: {
        Row: {
          allowance_amount: number
          basis: string | null
          basis_source_ref: string | null
          burden_factor: number
          cost_category_id: string | null
          created_at: string
          crew_size: number
          description: string
          duration: number
          id: string
          includes_equipment: boolean
          includes_labor: boolean
          includes_materials: boolean
          labor_class_id: string | null
          line_type: string
          markup_percent: number
          material_id: string | null
          notes: string | null
          quantity: number
          rate_snapshot: Json
          responsibility: string
          scope_id: string
          selected_actual_cost: number | null
          sort_order: number
          subcontractor_id: string | null
          unit_code: string
          unit_cost: number
          updated_at: string
          vendor_id: string | null
          waste_factor: number
        }
        Insert: {
          allowance_amount?: number
          basis?: string | null
          basis_source_ref?: string | null
          burden_factor?: number
          cost_category_id?: string | null
          created_at?: string
          crew_size?: number
          description: string
          duration?: number
          id?: string
          includes_equipment?: boolean
          includes_labor?: boolean
          includes_materials?: boolean
          labor_class_id?: string | null
          line_type: string
          markup_percent?: number
          material_id?: string | null
          notes?: string | null
          quantity?: number
          rate_snapshot?: Json
          responsibility?: string
          scope_id: string
          selected_actual_cost?: number | null
          sort_order?: number
          subcontractor_id?: string | null
          unit_code?: string
          unit_cost?: number
          updated_at?: string
          vendor_id?: string | null
          waste_factor?: number
        }
        Update: {
          allowance_amount?: number
          basis?: string | null
          basis_source_ref?: string | null
          burden_factor?: number
          cost_category_id?: string | null
          created_at?: string
          crew_size?: number
          description?: string
          duration?: number
          id?: string
          includes_equipment?: boolean
          includes_labor?: boolean
          includes_materials?: boolean
          labor_class_id?: string | null
          line_type?: string
          markup_percent?: number
          material_id?: string | null
          notes?: string | null
          quantity?: number
          rate_snapshot?: Json
          responsibility?: string
          scope_id?: string
          selected_actual_cost?: number | null
          sort_order?: number
          subcontractor_id?: string | null
          unit_code?: string
          unit_cost?: number
          updated_at?: string
          vendor_id?: string | null
          waste_factor?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimate_cost_lines_cost_category_id_fkey"
            columns: ["cost_category_id"]
            isOneToOne: false
            referencedRelation: "cost_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_cost_lines_labor_class_id_fkey"
            columns: ["labor_class_id"]
            isOneToOne: false
            referencedRelation: "labor_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_cost_lines_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_cost_lines_scope_id_fkey"
            columns: ["scope_id"]
            isOneToOne: false
            referencedRelation: "estimate_scopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_cost_lines_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "subcontractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_cost_lines_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_factor_applications: {
        Row: {
          applies_to: string
          calculation_mode: string
          cost_line_id: string | null
          created_at: string
          factor_id: string | null
          factor_type: string
          id: string
          name: string
          scope_id: string | null
          sort_order: number
          value: number
          version_id: string
        }
        Insert: {
          applies_to?: string
          calculation_mode?: string
          cost_line_id?: string | null
          created_at?: string
          factor_id?: string | null
          factor_type?: string
          id?: string
          name: string
          scope_id?: string | null
          sort_order?: number
          value?: number
          version_id: string
        }
        Update: {
          applies_to?: string
          calculation_mode?: string
          cost_line_id?: string | null
          created_at?: string
          factor_id?: string | null
          factor_type?: string
          id?: string
          name?: string
          scope_id?: string | null
          sort_order?: number
          value?: number
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_factor_applications_cost_line_id_fkey"
            columns: ["cost_line_id"]
            isOneToOne: false
            referencedRelation: "estimate_cost_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_factor_applications_factor_id_fkey"
            columns: ["factor_id"]
            isOneToOne: false
            referencedRelation: "factors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_factor_applications_scope_id_fkey"
            columns: ["scope_id"]
            isOneToOne: false
            referencedRelation: "estimate_scopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_factor_applications_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_open_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          blocks_pricing: boolean
          created_at: string
          created_by: string | null
          id: string
          question: string
          scope_id: string | null
          source: string
          status: string
          updated_at: string
          version_id: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          blocks_pricing?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          question: string
          scope_id?: string | null
          source?: string
          status?: string
          updated_at?: string
          version_id: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          blocks_pricing?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          question?: string
          scope_id?: string | null
          source?: string
          status?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_open_questions_scope_id_fkey"
            columns: ["scope_id"]
            isOneToOne: false
            referencedRelation: "estimate_scopes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_open_questions_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_scopes: {
        Row: {
          commercial_class: string
          created_at: string
          customer_description: string | null
          description: string | null
          execution_method: string
          id: string
          internal_notes: string | null
          is_selected: boolean
          name: string
          project_type: Database["public"]["Enums"]["project_type"] | null
          quantity: number
          sort_order: number
          unit_code: string
          updated_at: string
          version_id: string
        }
        Insert: {
          commercial_class?: string
          created_at?: string
          customer_description?: string | null
          description?: string | null
          execution_method?: string
          id?: string
          internal_notes?: string | null
          is_selected?: boolean
          name: string
          project_type?: Database["public"]["Enums"]["project_type"] | null
          quantity?: number
          sort_order?: number
          unit_code?: string
          updated_at?: string
          version_id: string
        }
        Update: {
          commercial_class?: string
          created_at?: string
          customer_description?: string | null
          description?: string | null
          execution_method?: string
          id?: string
          internal_notes?: string | null
          is_selected?: boolean
          name?: string
          project_type?: Database["public"]["Enums"]["project_type"] | null
          quantity?: number
          sort_order?: number
          unit_code?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimate_scopes_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      estimate_versions: {
        Row: {
          accepted_at: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          estimate_id: string
          id: string
          locked_at: string | null
          notes: string | null
          optional_selling_price: number
          projected_cost: number
          projected_margin: number
          projected_markup: number
          projected_profit: number
          proposal_branding: Json | null
          revision_reason: string | null
          selling_price: number
          sent_at: string | null
          source_version_id: string | null
          status: string
          updated_at: string
          version_number: number
        }
        Insert: {
          accepted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id: string
          id?: string
          locked_at?: string | null
          notes?: string | null
          optional_selling_price?: number
          projected_cost?: number
          projected_margin?: number
          projected_markup?: number
          projected_profit?: number
          proposal_branding?: Json | null
          revision_reason?: string | null
          selling_price?: number
          sent_at?: string | null
          source_version_id?: string | null
          status?: string
          updated_at?: string
          version_number: number
        }
        Update: {
          accepted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          estimate_id?: string
          id?: string
          locked_at?: string | null
          notes?: string | null
          optional_selling_price?: number
          projected_cost?: number
          projected_margin?: number
          projected_markup?: number
          projected_profit?: number
          proposal_branding?: Json | null
          revision_reason?: string | null
          selling_price?: number
          sent_at?: string | null
          source_version_id?: string | null
          status?: string
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "estimate_versions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_versions_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimate_versions_source_version_id_fkey"
            columns: ["source_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          company_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          estimate_code: string
          id: string
          is_archived: boolean
          name: string
          opportunity_id: string | null
          property_id: string | null
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          estimate_code: string
          id?: string
          is_archived?: boolean
          name: string
          opportunity_id?: string | null
          property_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          estimate_code?: string
          id?: string
          is_archived?: boolean
          name?: string
          opportunity_id?: string | null
          property_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      receipt_pdf_release: {Row:{singleton:boolean;enabled:boolean};Insert:never;Update:never;Relationships:[]}
      receipt_allocation_release: {
        Row:{singleton:boolean;enabled:boolean}
        Insert:never
        Update:never
        Relationships:[]
      }
      expense_allocation_publications: {
        Row:{id:string;expense_id:string;plan_id:string;revision:number;project_totals:Json;created_by:string;created_at:string}
        Insert:{expense_id:string;plan_id:string}
        Update:never
        Relationships:[]
      }
      expense_receipt_allocation_plans: {
        Row:{id:string;expense_id:string;revision:number;expected_project_id:string|null;assignments:Json;note:string;created_by:string;created_at:string}
        Insert:{expense_id:string;revision:number;expected_project_id:string|null;assignments:Json;note:string}
        Update:never
        Relationships:[]
      }
      receipt_batch_recognition_release: {Row:{singleton:boolean;enabled:boolean};Insert:never;Update:never;Relationships:[]}
      receipt_recognition_attempts: {
        Row:{id:string;owner_id:string;draft_id:string;draft_revision:number;reserved_at:string}
        Insert:{draft_id:string;draft_revision:number}
        Update:never
        Relationships:[]
      }
      expense_receipt_drafts: {
        Row:{id:string;owner_id:string;source_sha256:string;source_mime:string;source_size:number;review:Json;project_id:string|null;attribution_chosen:boolean;category:string;revision:number;archived:boolean;created_at:string;updated_at:string;intake_assignments:Json|null}
        Insert:{id:string;source_sha256:string;source_mime:string;source_size:number;review:Json;project_id:string|null;attribution_chosen:boolean;category:string;intake_assignments?:Json|null}
        Update:{review?:Json;project_id?:string|null;attribution_chosen?:boolean;category?:string;revision:number;archived?:boolean;intake_assignments?:Json|null}
        Relationships:[]
      }
      expense_receipts: {
        Row: { expense_id: string; storage_path: string; sha256: string; reviewed: Json; duplicate_acknowledged: boolean; created_by: string; created_at: string }
        Insert: { expense_id: string; storage_path: string; sha256: string; reviewed: Json; duplicate_acknowledged?: boolean; created_by: string; created_at?: string }
        Update: { expense_id?: string; storage_path?: string; sha256?: string; reviewed?: Json; duplicate_acknowledged?: boolean; created_by?: string; created_at?: string }
        Relationships: [{ foreignKeyName: "expense_receipts_expense_id_fkey"; columns: ["expense_id"]; isOneToOne: true; referencedRelation: "expenses"; referencedColumns: ["id"] }]
      }
      workforce_employees: {
        Row: { id:string; full_name:string; hourly_rate_cents:number; burden_bps:number; is_active:boolean; created_by:string; created_at:string }
        Insert: { id?:string; full_name:string; hourly_rate_cents:number; burden_bps?:number; is_active?:boolean; created_by?:string; created_at?:string }
        Update: { full_name?:string; hourly_rate_cents?:number; burden_bps?:number; is_active?:boolean }
        Relationships: []
      }
      workforce_period_closes: {
        Row:{id:string;period_start:string;period_end:string;reviewed_days:Json;review_note:string;closed_by:string;closed_at:string}
        Insert:{period_start:string;period_end:string;reviewed_days:Json;review_note:string}
        Update:never
        Relationships:[]
      }
      workforce_period_expense_links: {
        Row:{id:string;period_id:string;expense_id:string;reviewed_expense:Json;note:string;linked_by:string;linked_at:string}
        Insert:{period_id:string;expense_id:string;reviewed_expense:Json;note:string}
        Update:never
        Relationships:[]
      }
      workforce_day_revisions: {
        Row: {id:string;day_id:string;revision:number;expected_original_actual_minutes:number|null;allocations:Json;reason:string;created_by:string;created_at:string}
        Insert: {day_id:string;revision:number;expected_original_actual_minutes:number|null;allocations:Json;reason:string}
        Update: never
        Relationships: []
      }
      workforce_days: {
        Row: { id:string; employee_id:string; work_date:string; project_id:string|null; scheduled_minutes:number; hourly_rate_cents:number; burden_bps:number; actual_minutes:number|null; created_by:string; created_at:string; confirmed_by:string|null; confirmed_at:string|null }
        Insert: { employee_id:string; work_date:string; project_id?:string|null; scheduled_minutes:number }
        Update: { actual_minutes?:number|null }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string | null
          entered_by: string | null
          expense_date: string
          id: string
          payment_method: string | null
          project_id: string | null
          receipt_url: string | null
          vendor: string
        }
        Insert: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          entered_by?: string | null
          expense_date?: string
          id?: string
          payment_method?: string | null
          project_id?: string | null
          receipt_url?: string | null
          vendor: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string | null
          entered_by?: string | null
          expense_date?: string
          id?: string
          payment_method?: string | null
          project_id?: string | null
          receipt_url?: string | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      factors: {
        Row: {
          applies_to: string[]
          calculation_mode: string
          created_at: string
          default_enabled: boolean
          default_value: number
          description: string | null
          factor_type: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          applies_to?: string[]
          calculation_mode?: string
          created_at?: string
          default_enabled?: boolean
          default_value?: number
          description?: string | null
          factor_type?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          applies_to?: string[]
          calculation_mode?: string
          created_at?: string
          default_enabled?: boolean
          default_value?: number
          description?: string | null
          factor_type?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      files: {
        Row: {
          category: string
          created_at: string
          external_url: string | null
          filename: string
          id: string
          mime_type: string | null
          related_id: string | null
          related_label: string | null
          related_type: string | null
          size_bytes: number | null
          storage_path: string | null
          uploaded_by: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          external_url?: string | null
          filename: string
          id?: string
          mime_type?: string | null
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          external_url?: string | null
          filename?: string
          id?: string
          mime_type?: string | null
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "files_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          average_unit_cost: number
          category: string
          created_at: string
          description: string | null
          id: string
          location_id: string | null
          name: string
          quantity_allocated: number
          quantity_on_hand: number
          quantity_on_order: number
          reorder_threshold: number
          sku: string
          status: string
          supplier_id: string | null
          unit: string
          updated_at: string
        }
        Insert: {
          average_unit_cost?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          location_id?: string | null
          name: string
          quantity_allocated?: number
          quantity_on_hand?: number
          quantity_on_order?: number
          reorder_threshold?: number
          sku: string
          status?: string
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          average_unit_cost?: number
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          location_id?: string | null
          name?: string
          quantity_allocated?: number
          quantity_on_hand?: number
          quantity_on_order?: number
          reorder_threshold?: number
          sku?: string
          status?: string
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      inventory_transactions: {
        Row: {
          created_at: string
          id: string
          item_id: string
          location_id: string | null
          notes: string | null
          performed_by: string | null
          project_id: string | null
          quantity: number
          reason: string | null
          txn_type: Database["public"]["Enums"]["inventory_txn_type"]
          unit_cost: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          location_id?: string | null
          notes?: string | null
          performed_by?: string | null
          project_id?: string | null
          quantity: number
          reason?: string | null
          txn_type: Database["public"]["Enums"]["inventory_txn_type"]
          unit_cost?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          location_id?: string | null
          notes?: string | null
          performed_by?: string | null
          project_id?: string | null
          quantity?: number
          reason?: string | null
          txn_type?: Database["public"]["Enums"]["inventory_txn_type"]
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          amount: number
          description: string
          id: string
          invoice_id: string
          quantity: number
          sort_order: number
          unit_price: number
        }
        Insert: {
          amount?: number
          description: string
          id?: string
          invoice_id: string
          quantity?: number
          sort_order?: number
          unit_price?: number
        }
        Update: {
          amount?: number
          description?: string
          id?: string
          invoice_id?: string
          quantity?: number
          sort_order?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          contact_id: string | null
          created_at: string
          due_date: string | null
          id: string
          invoice_number: string
          issue_date: string
          milestone: string | null
          notes: string | null
          project_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          tax: number
          total: number
          updated_at: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_number: string
          issue_date?: string
          milestone?: string | null
          notes?: string | null
          project_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax?: number
          total?: number
          updated_at?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string
          milestone?: string | null
          notes?: string | null
          project_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_classes: {
        Row: {
          cost_method: string
          created_at: string
          default_burden_factor: number
          default_rate: number
          default_unit_code: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          cost_method?: string
          created_at?: string
          default_burden_factor?: number
          default_rate?: number
          default_unit_code?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          cost_method?: string
          created_at?: string
          default_burden_factor?: number
          default_rate?: number
          default_unit_code?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      labor_rates: {
        Row: {
          burden_factor: number
          cost_method: string
          created_at: string
          created_by: string | null
          effective_date: string
          expiration_date: string | null
          id: string
          is_current: boolean
          labor_class_id: string
          notes: string | null
          rate: number
          unit_code: string
        }
        Insert: {
          burden_factor?: number
          cost_method?: string
          created_at?: string
          created_by?: string | null
          effective_date?: string
          expiration_date?: string | null
          id?: string
          is_current?: boolean
          labor_class_id: string
          notes?: string | null
          rate: number
          unit_code?: string
        }
        Update: {
          burden_factor?: number
          cost_method?: string
          created_at?: string
          created_by?: string | null
          effective_date?: string
          expiration_date?: string | null
          id?: string
          is_current?: boolean
          labor_class_id?: string
          notes?: string | null
          rate?: number
          unit_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "labor_rates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_rates_labor_class_id_fkey"
            columns: ["labor_class_id"]
            isOneToOne: false
            referencedRelation: "labor_classes"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_assignment_rules: {
        Row: {
          assign_to: string | null
          created_at: string
          id: string
          is_active: boolean
          match_city: string | null
          match_project_type: Database["public"]["Enums"]["project_type"] | null
          match_source: string | null
          min_budget: number | null
          name: string
          round_robin: boolean
          sort_order: number
        }
        Insert: {
          assign_to?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          match_city?: string | null
          match_project_type?:
            | Database["public"]["Enums"]["project_type"]
            | null
          match_source?: string | null
          min_budget?: number | null
          name: string
          round_robin?: boolean
          sort_order?: number
        }
        Update: {
          assign_to?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          match_city?: string | null
          match_project_type?:
            | Database["public"]["Enums"]["project_type"]
            | null
          match_source?: string | null
          min_budget?: number | null
          name?: string
          round_robin?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "lead_assignment_rules_assign_to_fkey"
            columns: ["assign_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          ai_summary: string | null
          archived: boolean
          assigned_to: string | null
          campaign: string | null
          city: string | null
          converted_opportunity_id: string | null
          created_at: string
          desired_completion_date: string | null
          desired_start_date: string | null
          email: string | null
          estimated_budget: number | null
          first_name: string
          id: string
          landing_page: string | null
          last_contact_at: string | null
          last_name: string
          lead_code: string
          next_action: string | null
          next_action_at: string | null
          notes: string | null
          original_inquiry: string | null
          phone: string | null
          postal_code: string | null
          priority: Database["public"]["Enums"]["priority_level"]
          project_description: string | null
          project_types: Database["public"]["Enums"]["project_type"][]
          property_address: string | null
          relationship_company_id: string | null
          relationship_contact_id: string | null
          source: string | null
          state: string | null
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          ai_summary?: string | null
          archived?: boolean
          assigned_to?: string | null
          campaign?: string | null
          city?: string | null
          converted_opportunity_id?: string | null
          created_at?: string
          desired_completion_date?: string | null
          desired_start_date?: string | null
          email?: string | null
          estimated_budget?: number | null
          first_name: string
          id?: string
          landing_page?: string | null
          last_contact_at?: string | null
          last_name: string
          lead_code: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          original_inquiry?: string | null
          phone?: string | null
          postal_code?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          project_description?: string | null
          project_types?: Database["public"]["Enums"]["project_type"][]
          property_address?: string | null
          relationship_company_id?: string | null
          relationship_contact_id?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          ai_summary?: string | null
          archived?: boolean
          assigned_to?: string | null
          campaign?: string | null
          city?: string | null
          converted_opportunity_id?: string | null
          created_at?: string
          desired_completion_date?: string | null
          desired_start_date?: string | null
          email?: string | null
          estimated_budget?: number | null
          first_name?: string
          id?: string
          landing_page?: string | null
          last_contact_at?: string | null
          last_name?: string
          lead_code?: string
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          original_inquiry?: string | null
          phone?: string | null
          postal_code?: string | null
          priority?: Database["public"]["Enums"]["priority_level"]
          project_description?: string | null
          project_types?: Database["public"]["Enums"]["project_type"][]
          property_address?: string | null
          relationship_company_id?: string | null
          relationship_contact_id?: string | null
          source?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_relationship_company_id_fkey"
            columns: ["relationship_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_relationship_contact_id_fkey"
            columns: ["relationship_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      material_classes: {
        Row: {
          created_at: string
          default_unit_code: string | null
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          default_unit_code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          default_unit_code?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      materials: {
        Row: {
          created_at: string
          default_unit_code: string
          default_unit_cost: number
          default_waste_factor: number
          description: string | null
          id: string
          is_active: boolean
          legacy_inventory_item_id: string | null
          manufacturer: string | null
          material_class_id: string | null
          name: string
          notes: string | null
          preferred_vendor_id: string | null
          quantity_on_hand: number
          sku: string | null
          stock_location_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          default_unit_code?: string
          default_unit_cost?: number
          default_waste_factor?: number
          description?: string | null
          id?: string
          is_active?: boolean
          legacy_inventory_item_id?: string | null
          manufacturer?: string | null
          material_class_id?: string | null
          name: string
          notes?: string | null
          preferred_vendor_id?: string | null
          quantity_on_hand?: number
          sku?: string | null
          stock_location_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_unit_code?: string
          default_unit_cost?: number
          default_waste_factor?: number
          description?: string | null
          id?: string
          is_active?: boolean
          legacy_inventory_item_id?: string | null
          manufacturer?: string | null
          material_class_id?: string | null
          name?: string
          notes?: string | null
          preferred_vendor_id?: string | null
          quantity_on_hand?: number
          sku?: string | null
          stock_location_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_legacy_inventory_item_id_fkey"
            columns: ["legacy_inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_material_class_id_fkey"
            columns: ["material_class_id"]
            isOneToOne: false
            referencedRelation: "material_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_preferred_vendor_id_fkey"
            columns: ["preferred_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "materials_stock_location_id_fkey"
            columns: ["stock_location_id"]
            isOneToOne: false
            referencedRelation: "inventory_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      measurement_units: {
        Row: {
          abbreviation: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          unit_family: string
        }
        Insert: {
          abbreviation: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          unit_family?: string
        }
        Update: {
          abbreviation?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          unit_family?: string
        }
        Relationships: []
      }
      media: {
        Row: {
          alt_text: string | null
          category: string
          created_at: string
          description: string | null
          filename: string
          id: string
          is_archived: boolean
          media_kind: string
          mime_type: string | null
          poster_url: string | null
          size_bytes: number | null
          storage_bucket: string
          storage_path: string | null
          tags: string[]
          uploaded_by: string | null
          url: string
          visibility: string
        }
        Insert: {
          alt_text?: string | null
          category?: string
          created_at?: string
          description?: string | null
          filename: string
          id?: string
          is_archived?: boolean
          media_kind?: string
          mime_type?: string | null
          poster_url?: string | null
          size_bytes?: number | null
          storage_bucket?: string
          storage_path?: string | null
          tags?: string[]
          uploaded_by?: string | null
          url: string
          visibility?: string
        }
        Update: {
          alt_text?: string | null
          category?: string
          created_at?: string
          description?: string | null
          filename?: string
          id?: string
          is_archived?: boolean
          media_kind?: string
          mime_type?: string | null
          poster_url?: string | null
          size_bytes?: number | null
          storage_bucket?: string
          storage_path?: string | null
          tags?: string[]
          uploaded_by?: string | null
          url?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      media_ai_suggestions: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          error: string | null
          id: string
          media_id: string
          model: string | null
          quality: string | null
          status: string
          tags: string[]
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          error?: string | null
          id?: string
          media_id: string
          model?: string | null
          quality?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          error?: string | null
          id?: string
          media_id?: string
          model?: string | null
          quality?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_ai_suggestions_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: true
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      media_project_links: {
        Row: {
          album: string
          created_at: string
          id: string
          linked_by: string | null
          media_id: string
          project_id: string
        }
        Insert: {
          album?: string
          created_at?: string
          id?: string
          linked_by?: string | null
          media_id: string
          project_id: string
        }
        Update: {
          album?: string
          created_at?: string
          id?: string
          linked_by?: string | null
          media_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_project_links_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_project_links_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      media_proposal_links: {
        Row: {
          created_at: string
          estimate_version_id: string
          id: string
          linked_by: string | null
          media_id: string
        }
        Insert: {
          created_at?: string
          estimate_version_id: string
          id?: string
          linked_by?: string | null
          media_id: string
        }
        Update: {
          created_at?: string
          estimate_version_id?: string
          id?: string
          linked_by?: string | null
          media_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_proposal_links_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_proposal_links_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          event_type: string
          id: string
          is_read: boolean
          link_path: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          event_type: string
          id?: string
          is_read?: boolean
          link_path?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          event_type?: string
          id?: string
          is_read?: boolean
          link_path?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunities: {
        Row: {
          ai_summary: string | null
          assigned_to: string | null
          city: string | null
          company_id: string | null
          contact_id: string | null
          created_at: string
          description: string | null
          estimated_value: number
          expected_close_date: string | null
          id: string
          last_activity_at: string | null
          lead_id: string | null
          lead_source: string | null
          lost_reason: string | null
          name: string
          next_action: string | null
          next_action_at: string | null
          opportunity_code: string
          probability: number
          project_types: Database["public"]["Enums"]["project_type"][]
          property_address: string | null
          property_id: string | null
          proposal_sent_at: string | null
          relationship_id: string | null
          stage: Database["public"]["Enums"]["opportunity_stage"]
          updated_at: string
          won_at: string | null
        }
        Insert: {
          ai_summary?: string | null
          assigned_to?: string | null
          city?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          estimated_value?: number
          expected_close_date?: string | null
          id?: string
          last_activity_at?: string | null
          lead_id?: string | null
          lead_source?: string | null
          lost_reason?: string | null
          name: string
          next_action?: string | null
          next_action_at?: string | null
          opportunity_code: string
          probability?: number
          project_types?: Database["public"]["Enums"]["project_type"][]
          property_address?: string | null
          property_id?: string | null
          proposal_sent_at?: string | null
          relationship_id?: string | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          updated_at?: string
          won_at?: string | null
        }
        Update: {
          ai_summary?: string | null
          assigned_to?: string | null
          city?: string | null
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          estimated_value?: number
          expected_close_date?: string | null
          id?: string
          last_activity_at?: string | null
          lead_id?: string | null
          lead_source?: string | null
          lost_reason?: string | null
          name?: string
          next_action?: string | null
          next_action_at?: string | null
          opportunity_code?: string
          probability?: number
          project_types?: Database["public"]["Enums"]["project_type"][]
          property_address?: string | null
          property_id?: string | null
          proposal_sent_at?: string | null
          relationship_id?: string | null
          stage?: Database["public"]["Enums"]["opportunity_stage"]
          updated_at?: string
          won_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_scopes: {
        Row: {
          created_at: string
          id: string
          label: string | null
          notes: string | null
          opportunity_id: string
          project_type: Database["public"]["Enums"]["project_type"]
          sort_order: number
          value: number
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          notes?: string | null
          opportunity_id: string
          project_type: Database["public"]["Enums"]["project_type"]
          sort_order?: number
          value?: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          notes?: string | null
          opportunity_id?: string
          project_type?: Database["public"]["Enums"]["project_type"]
          sort_order?: number
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_scopes_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          contact_id: string | null
          created_at: string
          id: string
          invoice_id: string | null
          method: string | null
          notes: string | null
          payment_code: string
          payment_date: string
          project_id: string | null
          recorded_by: string | null
          reference: string | null
        }
        Insert: {
          amount?: number
          contact_id?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          method?: string | null
          notes?: string | null
          payment_code: string
          payment_date?: string
          project_id?: string | null
          recorded_by?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          contact_id?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          method?: string | null
          notes?: string | null
          payment_code?: string
          payment_date?: string
          project_id?: string | null
          recorded_by?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          phone: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          last_login_at?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          phone?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_inventory_allocations: {
        Row: {
          allocated_by: string | null
          created_at: string
          id: string
          item_id: string
          project_id: string
          quantity_allocated: number
          quantity_consumed: number
          updated_at: string
        }
        Insert: {
          allocated_by?: string | null
          created_at?: string
          id?: string
          item_id: string
          project_id: string
          quantity_allocated?: number
          quantity_consumed?: number
          updated_at?: string
        }
        Update: {
          allocated_by?: string | null
          created_at?: string
          id?: string
          item_id?: string
          project_id?: string
          quantity_allocated?: number
          quantity_consumed?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_inventory_allocations_allocated_by_fkey"
            columns: ["allocated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_inventory_allocations_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_inventory_allocations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_material_reconciliations: {
        Row: {
          budget_id: string
          created_at: string
          created_by: string | null
          decisions: Json
          id: string
          notes: string
          previous_materials: Json
          project_id: string
          review_token: string
          version_id: string
        }
        Insert: {
          budget_id: string
          created_at?: string
          created_by?: string | null
          decisions: Json
          id?: string
          notes?: string
          previous_materials: Json
          project_id: string
          review_token: string
          version_id: string
        }
        Update: {
          budget_id?: string
          created_at?: string
          created_by?: string | null
          decisions?: Json
          id?: string
          notes?: string
          previous_materials?: Json
          project_id?: string
          review_token?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_material_reconciliations_budget_id_fkey"
            columns: ["budget_id"]
            isOneToOne: true
            referencedRelation: "project_original_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_material_reconciliations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_material_reconciliations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_material_reconciliations_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      project_material_requirements: {
        Row: {
          assembly_id: string | null
          created_at: string
          id: string
          item_id: string | null
          material_name: string
          notes: string | null
          project_id: string
          quantity_required: number
          unit: string
        }
        Insert: {
          assembly_id?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          material_name: string
          notes?: string | null
          project_id: string
          quantity_required?: number
          unit?: string
        }
        Update: {
          assembly_id?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          material_name?: string
          notes?: string | null
          project_id?: string
          quantity_required?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_material_requirements_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_material_requirements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_material_requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_materials: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_archived: boolean
          material_id: string | null
          name: string
          notes: string | null
          project_id: string
          quantity_allocated: number
          quantity_consumed: number
          quantity_required: number
          reconciled_to_id: string | null
          responsibility: string
          revision: number
          scope_name: string | null
          source_kind: string
          source_line_id: string | null
          source_snapshot: Json
          unit_code: string
          unit_cost: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          material_id?: string | null
          name: string
          notes?: string | null
          project_id: string
          quantity_allocated?: number
          quantity_consumed?: number
          quantity_required?: number
          reconciled_to_id?: string | null
          responsibility?: string
          revision?: number
          scope_name?: string | null
          source_kind?: string
          source_line_id?: string | null
          source_snapshot?: Json
          unit_code: string
          unit_cost?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          material_id?: string | null
          name?: string
          notes?: string | null
          project_id?: string
          quantity_allocated?: number
          quantity_consumed?: number
          quantity_required?: number
          reconciled_to_id?: string | null
          responsibility?: string
          revision?: number
          scope_name?: string | null
          source_kind?: string
          source_line_id?: string | null
          source_snapshot?: Json
          unit_code?: string
          unit_cost?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_materials_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_materials_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_materials_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_materials_reconciled_to_id_fkey"
            columns: ["reconciled_to_id"]
            isOneToOne: false
            referencedRelation: "project_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_materials_source_line_id_fkey"
            columns: ["source_line_id"]
            isOneToOne: true
            referencedRelation: "estimate_cost_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          completed_at: string | null
          due_date: string | null
          id: string
          name: string
          project_id: string
          sort_order: number
        }
        Insert: {
          completed_at?: string | null
          due_date?: string | null
          id?: string
          name: string
          project_id: string
          sort_order?: number
        }
        Update: {
          completed_at?: string | null
          due_date?: string | null
          id?: string
          name?: string
          project_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_original_budgets: {
        Row: {
          created_at: string
          created_by: string | null
          estimate_id: string
          id: string
          project_id: string
          projected_cost: number
          selling_price: number
          snapshot: Json
          version_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          estimate_id: string
          id?: string
          project_id: string
          projected_cost: number
          selling_price: number
          snapshot: Json
          version_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimate_id?: string
          id?: string
          project_id?: string
          projected_cost?: number
          selling_price?: number
          snapshot?: Json
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_original_budgets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_original_budgets_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: true
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_original_budgets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_original_budgets_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: true
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      project_scopes: {
        Row: {
          created_at: string
          fields: Json
          id: string
          label: string
          notes: string | null
          project_id: string
          project_type: Database["public"]["Enums"]["project_type"]
          sort_order: number
          updated_at: string
          value: number
        }
        Insert: {
          created_at?: string
          fields?: Json
          id?: string
          label: string
          notes?: string | null
          project_id: string
          project_type: Database["public"]["Enums"]["project_type"]
          sort_order?: number
          updated_at?: string
          value?: number
        }
        Update: {
          created_at?: string
          fields?: Json
          id?: string
          label?: string
          notes?: string | null
          project_id?: string
          project_type?: Database["public"]["Enums"]["project_type"]
          sort_order?: number
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_scopes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          actual_completion: string | null
          ai_summary: string | null
          city: string | null
          company_id: string | null
          contact_id: string | null
          contract_value: number
          created_at: string
          current_phase: string | null
          description: string | null
          estimated_cost: number
          id: string
          lead_source: string | null
          name: string
          opportunity_id: string | null
          progress: number
          project_code: string
          project_manager_id: string | null
          property_address: string | null
          property_id: string | null
          relationship_id: string | null
          sales_rep_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          target_completion: string | null
          updated_at: string
        }
        Insert: {
          actual_completion?: string | null
          ai_summary?: string | null
          city?: string | null
          company_id?: string | null
          contact_id?: string | null
          contract_value?: number
          created_at?: string
          current_phase?: string | null
          description?: string | null
          estimated_cost?: number
          id?: string
          lead_source?: string | null
          name: string
          opportunity_id?: string | null
          progress?: number
          project_code: string
          project_manager_id?: string | null
          property_address?: string | null
          property_id?: string | null
          relationship_id?: string | null
          sales_rep_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          target_completion?: string | null
          updated_at?: string
        }
        Update: {
          actual_completion?: string | null
          ai_summary?: string | null
          city?: string | null
          company_id?: string | null
          contact_id?: string | null
          contract_value?: number
          created_at?: string
          current_phase?: string | null
          description?: string | null
          estimated_cost?: number
          id?: string
          lead_source?: string | null
          name?: string
          opportunity_id?: string | null
          progress?: number
          project_code?: string
          project_manager_id?: string | null
          property_address?: string | null
          property_id?: string | null
          relationship_id?: string | null
          sales_rep_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          target_completion?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_project_manager_id_fkey"
            columns: ["project_manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "relationships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_sales_rep_id_fkey"
            columns: ["sales_rep_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          access_notes: string | null
          address: string
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          is_archived: boolean
          lot_size_sqft: number | null
          name: string | null
          notes: string | null
          owner_company_id: string | null
          owner_contact_id: string | null
          postal_code: string | null
          primary_contact_id: string | null
          property_type: string
          state: string | null
          updated_at: string
        }
        Insert: {
          access_notes?: string | null
          address: string
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          lot_size_sqft?: number | null
          name?: string | null
          notes?: string | null
          owner_company_id?: string | null
          owner_contact_id?: string | null
          postal_code?: string | null
          primary_contact_id?: string | null
          property_type?: string
          state?: string | null
          updated_at?: string
        }
        Update: {
          access_notes?: string | null
          address?: string
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_archived?: boolean
          lot_size_sqft?: number | null
          name?: string | null
          notes?: string | null
          owner_company_id?: string | null
          owner_contact_id?: string | null
          postal_code?: string | null
          primary_contact_id?: string | null
          property_type?: string
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_owner_company_id_fkey"
            columns: ["owner_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_owner_contact_id_fkey"
            columns: ["owner_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_primary_contact_id_fkey"
            columns: ["primary_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_documents: {
        Row: {
          byte_size: number
          created_at: string
          created_by: string
          estimate_id: string
          id: string
          organization_id: string | null
          page_count: number
          sha256: string
          status: string
          storage_path: string
          template: string
          version_id: string
        }
        Insert: {
          byte_size?: number
          created_at?: string
          created_by?: string
          estimate_id: string
          id?: string
          organization_id?: string | null
          page_count?: number
          sha256: string
          status?: string
          storage_path: string
          template?: string
          version_id: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          created_by?: string
          estimate_id?: string
          id?: string
          organization_id?: string | null
          page_count?: number
          sha256?: string
          status?: string
          storage_path?: string
          template?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_documents_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_documents_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      relationships: {
        Row: {
          company_id: string | null
          contact_id: string | null
          created_at: string
          id: string
          introductions: number
          last_interaction_at: string | null
          next_interaction_at: string | null
          notes: string | null
          owner_id: string | null
          relationship_type: string
          tier: Database["public"]["Enums"]["relationship_tier"]
          updated_at: string
        }
        Insert: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          introductions?: number
          last_interaction_at?: string | null
          next_interaction_at?: string | null
          notes?: string | null
          owner_id?: string | null
          relationship_type?: string
          tier?: Database["public"]["Enums"]["relationship_tier"]
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          contact_id?: string | null
          created_at?: string
          id?: string
          introductions?: number
          last_interaction_at?: string | null
          next_interaction_at?: string | null
          notes?: string | null
          owner_id?: string | null
          relationship_type?: string
          tier?: Database["public"]["Enums"]["relationship_tier"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "relationships_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationships_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relationships_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      settings_options: {
        Row: {
          group_key: string
          id: string
          is_active: boolean
          label: string
          sort_order: number
          value: string
        }
        Insert: {
          group_key: string
          id?: string
          is_active?: boolean
          label: string
          sort_order?: number
          value: string
        }
        Update: {
          group_key?: string
          id?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          value?: string
        }
        Relationships: []
      }
      site_media_placements: {
        Row: {
          created_at: string
          default_alt_text: string
          default_url: string
          id: string
          media_id: string | null
          page_label: string
          placement_key: string
          placement_label: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          default_alt_text?: string
          default_url: string
          id?: string
          media_id?: string | null
          page_label: string
          placement_key: string
          placement_label: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          default_alt_text?: string
          default_url?: string
          id?: string
          media_id?: string | null
          page_label?: string
          placement_key?: string
          placement_label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_media_placements_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "site_media_placements_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "site_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subcontractor_rates: {
        Row: {
          created_at: string
          effective_date: string
          id: string
          is_current: boolean
          notes: string | null
          rate: number
          subcontractor_id: string
          trade: string
          unit_code: string
        }
        Insert: {
          created_at?: string
          effective_date?: string
          id?: string
          is_current?: boolean
          notes?: string | null
          rate: number
          subcontractor_id: string
          trade: string
          unit_code?: string
        }
        Update: {
          created_at?: string
          effective_date?: string
          id?: string
          is_current?: boolean
          notes?: string | null
          rate?: number
          subcontractor_id?: string
          trade?: string
          unit_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "subcontractor_rates_subcontractor_id_fkey"
            columns: ["subcontractor_id"]
            isOneToOne: false
            referencedRelation: "subcontractors"
            referencedColumns: ["id"]
          },
        ]
      }
      subcontractors: {
        Row: {
          address: string | null
          city: string | null
          coi_expires: string | null
          coi_on_file: boolean
          company_id: string | null
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          insurance_carrier: string | null
          insurance_expires: string | null
          license_expires: string | null
          license_number: string | null
          name: string
          notes: string | null
          phone: string | null
          postal_code: string | null
          service_area: string | null
          state: string | null
          status: string
          trades: string[]
          updated_at: string
          workers_comp_expires: string | null
          workers_comp_policy: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          coi_expires?: string | null
          coi_on_file?: boolean
          company_id?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          insurance_carrier?: string | null
          insurance_expires?: string | null
          license_expires?: string | null
          license_number?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          service_area?: string | null
          state?: string | null
          status?: string
          trades?: string[]
          updated_at?: string
          workers_comp_expires?: string | null
          workers_comp_policy?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          coi_expires?: string | null
          coi_on_file?: boolean
          company_id?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          insurance_carrier?: string | null
          insurance_expires?: string | null
          license_expires?: string | null
          license_number?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          service_area?: string | null
          state?: string | null
          status?: string
          trades?: string[]
          updated_at?: string
          workers_comp_expires?: string | null
          workers_comp_policy?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subcontractors_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          website: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          website?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          website?: string | null
        }
        Relationships: []
      }
      agent_task_requests: {
        Row: { id: string; employee_id: string; connection_id: string; connection_revision: number; title: string; description: string; priority: Database["public"]["Enums"]["priority_level"]; due_at: string; status: string; created_at: string; expires_at: string; decided_at: string | null }
        Insert: { id: string; employee_id: string; connection_id: string; connection_revision: number; title: string; description: string; priority: Database["public"]["Enums"]["priority_level"]; due_at: string; status?: string; created_at?: string; expires_at?: string; decided_at?: string | null }
        Update: { status?: string }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: string
          priority: Database["public"]["Enums"]["priority_level"]
          related_id: string | null
          related_label: string | null
          related_type: string | null
          status: Database["public"]["Enums"]["task_status"]
          task_type: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["priority_level"]
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          task_type?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          priority?: Database["public"]["Enums"]["priority_level"]
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          status?: Database["public"]["Enums"]["task_status"]
          task_type?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendor_material_rates: {
        Row: {
          cost_per_unit: number
          created_at: string
          created_by: string | null
          effective_date: string
          expiration_date: string | null
          id: string
          is_current: boolean
          material_id: string
          notes: string | null
          unit_code: string
          vendor_id: string
        }
        Insert: {
          cost_per_unit: number
          created_at?: string
          created_by?: string | null
          effective_date?: string
          expiration_date?: string | null
          id?: string
          is_current?: boolean
          material_id: string
          notes?: string | null
          unit_code: string
          vendor_id: string
        }
        Update: {
          cost_per_unit?: number
          created_at?: string
          created_by?: string | null
          effective_date?: string
          expiration_date?: string | null
          id?: string
          is_current?: boolean
          material_id?: string
          notes?: string | null
          unit_code?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_material_rates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_material_rates_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_material_rates_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          address: string | null
          city: string | null
          company_id: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          is_preferred: boolean
          lead_time_days: number | null
          legacy_supplier_id: string | null
          material_categories: string[]
          name: string
          notes: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          state: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          company_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          is_preferred?: boolean
          lead_time_days?: number | null
          legacy_supplier_id?: string | null
          material_categories?: string[]
          name: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          company_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          is_preferred?: boolean
          lead_time_days?: number | null
          legacy_supplier_id?: string | null
          material_categories?: string[]
          name?: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendors_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendors_legacy_supplier_id_fkey"
            columns: ["legacy_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      visualizations: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          opportunity_id: string | null
          project_id: string | null
          status: string
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          project_id?: string | null
          status?: string
          title: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          project_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "visualizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visualizations_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visualizations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      expense_receipt_draft_queue: {Row:{id:string;owner_id:string;source_sha256:string;source_mime:string;source_size:number;review:Json;project_id:string|null;attribution_chosen:boolean;category:string;revision:number;archived:boolean;created_at:string;updated_at:string;status:string;original_retained:boolean;intake_assignments:Json|null};Relationships:[]}
      expense_project_cost_rows: {Row:{id:string;expense_id:string;project_id:string|null;amount:number;vendor:string;category:string;expense_date:string;receipt_url:string|null;allocation_revision:number};Relationships:[]}
      workforce_current_days: { Row:{id:string;employee_id:string;work_date:string;hourly_rate_cents:number;burden_bps:number;original_actual_minutes:number|null;revision:number;allocations:Json}; Relationships: [] }
      workforce_current_allocations: { Row:{id:string;day_id:string;employee_id:string;work_date:string;project_id:string|null;scheduled_minutes:number;actual_minutes:number|null;hourly_rate_cents:number;burden_bps:number}; Relationships: [] }
    }
    Functions: {
      post_reviewed_split_expense:{Args:{_id:string;_path:string;_sha256:string;_review:Json;_category:string;_duplicate_ack:boolean;_assignments:Json;_draft_revision:number};Returns:string}
      read_company_receipt_command:{Args:{_start:string;_end:string};Returns:Json}
      calculate_receipt_project_totals:{Args:{_receipt:Json;_assignments:Json};Returns:Json}
      read_workforce_period_snapshot:{Args:{_start:string;_end:string};Returns:Json}
      schedule_workforce_week: { Args:{_employees:string[];_dates:string[];_project_id:string|null;_minutes:number}; Returns:number }
      schedule_workforce_day: { Args:{_employees:string[];_date:string;_project_id:string|null;_minutes:number}; Returns:number }
      confirm_workforce_days: { Args:{_ids:string[];_minutes:number|null}; Returns:number }
      save_reviewed_communication_draft: {
        Args: { _id: string; _type: string; _record_id: string; _contact_id: string | null; _to: string; _cc: string | null; _subject: string; _body: string }
        Returns: string
      }
      post_reviewed_expense: {
        Args: { _id: string; _path: string; _sha256: string; _review: Json; _project_id: string | null; _category: string; _duplicate_ack: boolean }
        Returns: string
      }
      add_communication_mentions: {
        Args: { _communication_id: string; _user_ids: string[] }
        Returns: number
      }
      apply_reviewed_catalog_rate: {
        Args: { _version_id: string; _scope_id: string; _line_id: string; _version_revision: string; _scope_revision: string; _line_revision: string; _quote: Json; _review_state: Json }
        Returns: string
      }
      assert_estimate_editable: {
        Args: { _version_id: string }
        Returns: undefined
      }
      award_estimate_project: {
        Args: { _project_id?: string; _version_id: string }
        Returns: string
      }
      can_manage_change_orders: { Args: never; Returns: boolean }
      can_write: { Args: { _module: string }; Returns: boolean }
      clone_estimate_revision: {
        Args: { _revision_reason?: string; _source_version_id: string }
        Returns: string
      }
      estimate_version_is_locked: {
        Args: { _version_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
      my_roles: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      owns_assistant_conversation: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      preview_change_order_approval: { Args: { _id: string }; Returns: Json }
      preview_project_reconciliation: {
        Args: { _project_id: string; _version_id: string }
        Returns: Json
      }
      project_material_unit_key: { Args: { _unit: string }; Returns: string }
      reconcile_estimate_project: {
        Args: {
          _decisions: Json
          _notes?: string
          _project_id: string
          _review_token: string
          _version_id: string
        }
        Returns: string
      }
      record_earlier_change_order_cost: {
        Args: {
          _cost_impact: number
          _cost_notes: string
          _expected_revision: number
          _id: string
        }
        Returns: string
      }
      save_project_change_order: {
        Args: {
          _adjusts_id?: string
          _amount: number
          _cost_impact: number
          _cost_notes?: string
          _description: string
          _expected_revision: number
          _id: string
          _project_id: string
        }
        Returns: string
      }
      start_bid_session: {
        Args: {
          _name?: string
          _opportunity_id?: string
          _project_id?: string
          _version_id?: string
        }
        Returns: {
          conversation_id: string
          estimate_id: string
          session_id: string
          version_id: string
        }[]
      }
      transition_project_change_order: {
        Args: {
          _approval_reference?: string
          _approved_on?: string
          _expected_revision: number
          _id: string
          _review_token?: string
          _status: string
        }
        Returns: string
      }
      validate_change_order_amounts: {
        Args: { _amount: number; _cost: number }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "owner_admin"
        | "business_development"
        | "sales_rep"
        | "project_manager"
        | "accounting"
        | "field"
        | "estimator"
      blog_status:
        | "DRAFT"
        | "IN_REVIEW"
        | "SCHEDULED"
        | "PUBLISHED"
        | "ARCHIVED"
      company_type:
        | "GENERAL_CONTRACTOR"
        | "BUILDER"
        | "ARCHITECT"
        | "DESIGNER"
        | "DEVELOPER"
        | "ENGINEER"
        | "REALTOR"
        | "PROPERTY_MANAGER"
        | "SUPPLIER"
        | "SUBCONTRACTOR"
        | "VENDOR"
        | "OTHER"
      inventory_txn_type:
        | "PURCHASE"
        | "RECEIVE"
        | "ALLOCATE"
        | "RELEASE"
        | "TRANSFER"
        | "CONSUME"
        | "RETURN"
        | "ADJUSTMENT"
      invoice_status:
        | "DRAFT"
        | "SENT"
        | "VIEWED"
        | "PARTIAL"
        | "PAID"
        | "OVERDUE"
        | "VOID"
      lead_status:
        | "NEW"
        | "CONTACTED"
        | "QUALIFYING"
        | "QUALIFIED"
        | "UNQUALIFIED"
        | "CONVERTED"
        | "LOST"
      opportunity_stage:
        | "QUALIFIED"
        | "SITE_VISIT"
        | "DESIGN_SCOPE"
        | "ESTIMATE"
        | "PROPOSAL"
        | "NEGOTIATION"
        | "WON"
        | "LOST"
      priority_level: "LOW" | "MEDIUM" | "HIGH" | "URGENT"
      project_status:
        | "PRECONSTRUCTION"
        | "SCHEDULED"
        | "ACTIVE"
        | "ON_HOLD"
        | "PUNCH_LIST"
        | "COMPLETE"
        | "CANCELLED"
      project_type:
        | "POOL"
        | "DRIVEWAY"
        | "LANDSCAPE"
        | "PATIO_POOL_DECK"
        | "OUTDOOR_KITCHEN"
        | "PERGOLA_STRUCTURE"
        | "COMPLETE_OUTDOOR_LIVING"
        | "OTHER"
      relationship_tier:
        | "STRATEGIC"
        | "ACTIVE"
        | "DEVELOPING"
        | "NEW"
        | "DORMANT"
      task_status: "OPEN" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "owner_admin",
        "business_development",
        "sales_rep",
        "project_manager",
        "accounting",
        "field",
        "estimator",
      ],
      blog_status: ["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED"],
      company_type: [
        "GENERAL_CONTRACTOR",
        "BUILDER",
        "ARCHITECT",
        "DESIGNER",
        "DEVELOPER",
        "ENGINEER",
        "REALTOR",
        "PROPERTY_MANAGER",
        "SUPPLIER",
        "SUBCONTRACTOR",
        "VENDOR",
        "OTHER",
      ],
      inventory_txn_type: [
        "PURCHASE",
        "RECEIVE",
        "ALLOCATE",
        "RELEASE",
        "TRANSFER",
        "CONSUME",
        "RETURN",
        "ADJUSTMENT",
      ],
      invoice_status: [
        "DRAFT",
        "SENT",
        "VIEWED",
        "PARTIAL",
        "PAID",
        "OVERDUE",
        "VOID",
      ],
      lead_status: [
        "NEW",
        "CONTACTED",
        "QUALIFYING",
        "QUALIFIED",
        "UNQUALIFIED",
        "CONVERTED",
        "LOST",
      ],
      opportunity_stage: [
        "QUALIFIED",
        "SITE_VISIT",
        "DESIGN_SCOPE",
        "ESTIMATE",
        "PROPOSAL",
        "NEGOTIATION",
        "WON",
        "LOST",
      ],
      priority_level: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      project_status: [
        "PRECONSTRUCTION",
        "SCHEDULED",
        "ACTIVE",
        "ON_HOLD",
        "PUNCH_LIST",
        "COMPLETE",
        "CANCELLED",
      ],
      project_type: [
        "POOL",
        "DRIVEWAY",
        "LANDSCAPE",
        "PATIO_POOL_DECK",
        "OUTDOOR_KITCHEN",
        "PERGOLA_STRUCTURE",
        "COMPLETE_OUTDOOR_LIVING",
        "OTHER",
      ],
      relationship_tier: [
        "STRATEGIC",
        "ACTIVE",
        "DEVELOPING",
        "NEW",
        "DORMANT",
      ],
      task_status: ["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"],
    },
  },
} as const
