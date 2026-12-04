export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          activity_type: string
          actor_id: string | null
          body: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          related_id: string
          related_type: string
          title: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          actor_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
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
          metadata?: NonNullable<Json>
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
      agent_task_requests: {
        Row: {
          connection_id: string
          connection_revision: number
          created_at: string
          decided_at: string | null
          description: string
          due_at: string
          employee_id: string
          expires_at: string
          id: string
          priority: Database["public"]["Enums"]["priority_level"]
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          connection_revision: number
          created_at?: string
          decided_at?: string | null
          description: string
          due_at: string
          employee_id: string
          expires_at?: string
          id: string
          priority: Database["public"]["Enums"]["priority_level"]
          status?: string
          title: string
        }
        Update: {
          connection_id?: string
          connection_revision?: number
          created_at?: string
          decided_at?: string | null
          description?: string
          due_at?: string
          employee_id?: string
          expires_at?: string
          id?: string
          priority?: Database["public"]["Enums"]["priority_level"]
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_task_requests_employee_id_fkey"
            columns: ["employee_id"]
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
        ComputedFields: never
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
          payload: NonNullable<Json>
          prompt: string
          requested_by: string | null
          result: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          prompt: string
          requested_by?: string | null
          result?: string | null
          status?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          content: NonNullable<Json>
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          content?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          actions: NonNullable<Json>
          conditions: NonNullable<Json>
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
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          conditions?: NonNullable<Json>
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
          actions?: NonNullable<Json>
          conditions?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
      blockers: {
        Row: {
          created_at: string
          created_by: string | null
          due_date: string | null
          id: string
          project_id: string | null
          resolved_at: string | null
          responsible_user_id: string | null
          status: string
          title: string
          updated_at: string
          waiting_on: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          project_id?: string | null
          resolved_at?: string | null
          responsible_user_id?: string | null
          status?: string
          title: string
          updated_at?: string
          waiting_on?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          project_id?: string | null
          resolved_at?: string | null
          responsible_user_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          waiting_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "blockers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blockers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blockers_responsible_user_id_fkey"
            columns: ["responsible_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          record: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          change_order_id: string
          created_at?: string
          id?: string
          previous_record?: Json | null
          project_id: string
          record: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          change_order_id?: string
          created_at?: string
          id?: string
          previous_record?: Json | null
          project_id?: string
          record?: NonNullable<Json>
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
        ComputedFields: never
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
      client_share_links: {
        Row: {
          created_at: string
          created_by: string | null
          document_type: string
          estimate_version_id: string | null
          expires_at: string
          first_viewed_at: string | null
          generated_document_id: string | null
          id: string
          invoice_id: string | null
          last_viewed_at: string | null
          material_list_id: string | null
          recipient_email: string | null
          recipient_name: string | null
          status: string
          token: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          document_type: string
          estimate_version_id?: string | null
          expires_at?: string
          first_viewed_at?: string | null
          generated_document_id?: string | null
          id?: string
          invoice_id?: string | null
          last_viewed_at?: string | null
          material_list_id?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          status?: string
          token: string
          view_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_type?: string
          estimate_version_id?: string | null
          expires_at?: string
          first_viewed_at?: string | null
          generated_document_id?: string | null
          id?: string
          invoice_id?: string | null
          last_viewed_at?: string | null
          material_list_id?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          status?: string
          token?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_share_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_share_links_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_share_links_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_draft_reviews: {
        Row: {
          author_id: string
          body: string
          communication_id: string
          contact_id: string | null
          recipient_cc: string | null
          recipient_to: string
          related_id: string
          related_type: string
          reviewed_at: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          communication_id: string
          contact_id?: string | null
          recipient_cc?: string | null
          recipient_to: string
          related_id: string
          related_type: string
          reviewed_at?: string
          subject: string
        }
        Update: {
          author_id?: string
          body?: string
          communication_id?: string
          contact_id?: string | null
          recipient_cc?: string | null
          recipient_to?: string
          related_id?: string
          related_type?: string
          reviewed_at?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_draft_reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_draft_reviews_communication_id_fkey"
            columns: ["communication_id"]
            isOneToOne: true
            referencedRelation: "communications"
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
      document_signatures: {
        Row: {
          action: string
          comment: string | null
          id: string
          resulting_version_id: string | null
          share_link_id: string
          signature_text: string | null
          signed_at: string
          signer_email: string | null
          signer_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          comment?: string | null
          id?: string
          resulting_version_id?: string | null
          share_link_id: string
          signature_text?: string | null
          signed_at?: string
          signer_email?: string | null
          signer_name: string
        }
        Update: {
          action?: string
          comment?: string | null
          id?: string
          resulting_version_id?: string | null
          share_link_id?: string
          signature_text?: string | null
          signed_at?: string
          signer_email?: string | null
          signer_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_signatures_resulting_version_id_fkey"
            columns: ["resulting_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_signatures_share_link_id_fkey"
            columns: ["share_link_id"]
            isOneToOne: false
            referencedRelation: "client_share_links"
            referencedColumns: ["id"]
          },
        ]
      }
      document_templates: {
        Row: {
          body_sections: NonNullable<Json>
          category: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          mime_type: string | null
          notes: string | null
          original_filename: string | null
          source_type: string
          storage_path: string | null
          template_key: string
          title: string
          updated_at: string
          uploaded_by: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          body_sections?: NonNullable<Json>
          category: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          mime_type?: string | null
          notes?: string | null
          original_filename?: string | null
          source_type?: string
          storage_path?: string | null
          template_key: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
          version_number?: number
        }
        Update: {
          body_sections?: NonNullable<Json>
          category?: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          mime_type?: string | null
          notes?: string | null
          original_filename?: string | null
          source_type?: string
          storage_path?: string | null
          template_key?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_templates_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_views: {
        Row: {
          id: string
          share_link_id: string
          user_agent: string | null
          viewed_at: string
          viewer_ip: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          share_link_id: string
          user_agent?: string | null
          viewed_at?: string
          viewer_ip?: string | null
        }
        Update: {
          id?: string
          share_link_id?: string
          user_agent?: string | null
          viewed_at?: string
          viewer_ip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "document_views_share_link_id_fkey"
            columns: ["share_link_id"]
            isOneToOne: false
            referencedRelation: "client_share_links"
            referencedColumns: ["id"]
          },
        ]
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
          rate_snapshot: NonNullable<Json>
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
        ComputedFields: never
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
          rate_snapshot?: NonNullable<Json>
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
          rate_snapshot?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      expense_allocation_publications: {
        Row: {
          created_at: string
          created_by: string
          expense_id: string
          id: string
          plan_id: string
          project_totals: NonNullable<Json>
          revision: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          expense_id: string
          id?: string
          plan_id: string
          project_totals?: NonNullable<Json>
          revision?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          expense_id?: string
          id?: string
          plan_id?: string
          project_totals?: NonNullable<Json>
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_allocation_publications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_allocation_publications_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expense_project_cost_rows"
            referencedColumns: ["expense_id"]
          },
          {
            foreignKeyName: "expense_allocation_publications_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_allocation_publications_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: true
            referencedRelation: "expense_receipt_allocation_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_receipt_allocation_plans: {
        Row: {
          assignments: NonNullable<Json>
          created_at: string
          created_by: string
          expected_project_id: string | null
          expense_id: string
          id: string
          note: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          assignments: NonNullable<Json>
          created_at?: string
          created_by?: string
          expected_project_id?: string | null
          expense_id: string
          id?: string
          note: string
          revision: number
        }
        Update: {
          assignments?: NonNullable<Json>
          created_at?: string
          created_by?: string
          expected_project_id?: string | null
          expense_id?: string
          id?: string
          note?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_receipt_allocation_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_receipt_allocation_plans_expected_project_id_fkey"
            columns: ["expected_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_receipt_allocation_plans_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expense_receipts"
            referencedColumns: ["expense_id"]
          },
        ]
      }
      expense_receipt_drafts: {
        Row: {
          archived: boolean
          attribution_chosen: boolean
          category: string
          created_at: string
          id: string
          intake_assignments: Json | null
          owner_id: string
          project_id: string | null
          review: NonNullable<Json>
          revision: number
          source_mime: string
          source_sha256: string
          source_size: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          attribution_chosen?: boolean
          category?: string
          created_at?: string
          id: string
          intake_assignments?: Json | null
          owner_id?: string
          project_id?: string | null
          review: NonNullable<Json>
          revision?: number
          source_mime: string
          source_sha256: string
          source_size: number
          updated_at?: string
        }
        Update: {
          archived?: boolean
          attribution_chosen?: boolean
          category?: string
          created_at?: string
          id?: string
          intake_assignments?: Json | null
          owner_id?: string
          project_id?: string | null
          review?: NonNullable<Json>
          revision?: number
          source_mime?: string
          source_sha256?: string
          source_size?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_receipt_drafts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_receipt_drafts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_receipts: {
        Row: {
          created_at: string
          created_by: string
          duplicate_acknowledged: boolean
          expense_id: string
          reviewed: NonNullable<Json>
          sha256: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          duplicate_acknowledged?: boolean
          expense_id: string
          reviewed: NonNullable<Json>
          sha256: string
          storage_path: string
        }
        Update: {
          created_at?: string
          created_by?: string
          duplicate_acknowledged?: boolean
          expense_id?: string
          reviewed?: NonNullable<Json>
          sha256?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_receipts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_receipts_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expense_project_cost_rows"
            referencedColumns: ["expense_id"]
          },
          {
            foreignKeyName: "expense_receipts_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          category: string
          created_at: string
          description: string | null
          entered_by: string | null
          expense_date: string
          id: string
          is_recurring: boolean
          ocr_extracted: Json | null
          payment_method: string | null
          project_id: string | null
          purpose: string | null
          receipt_storage_path: string | null
          receipt_url: string | null
          recurrence_interval: string | null
          requested_by: string | null
          vendor: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string
          created_at?: string
          description?: string | null
          entered_by?: string | null
          expense_date?: string
          id?: string
          is_recurring?: boolean
          ocr_extracted?: Json | null
          payment_method?: string | null
          project_id?: string | null
          purpose?: string | null
          receipt_storage_path?: string | null
          receipt_url?: string | null
          recurrence_interval?: string | null
          requested_by?: string | null
          vendor: string
        }
        Update: {
          amount?: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          category?: string
          created_at?: string
          description?: string | null
          entered_by?: string | null
          expense_date?: string
          id?: string
          is_recurring?: boolean
          ocr_extracted?: Json | null
          payment_method?: string | null
          project_id?: string | null
          purpose?: string | null
          receipt_storage_path?: string | null
          receipt_url?: string | null
          recurrence_interval?: string | null
          requested_by?: string | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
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
          {
            foreignKeyName: "expenses_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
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
        ComputedFields: never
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
        ComputedFields: never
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
      generated_documents: {
        Row: {
          body_markdown: string
          created_at: string
          created_by: string | null
          document_type: string
          estimate_version_id: string | null
          id: string
          opportunity_id: string | null
          project_id: string | null
          share_link_id: string | null
          source_notes: string | null
          status: string
          template_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          document_type: string
          estimate_version_id?: string | null
          id?: string
          opportunity_id?: string | null
          project_id?: string | null
          share_link_id?: string | null
          source_notes?: string | null
          status?: string
          template_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          document_type?: string
          estimate_version_id?: string | null
          id?: string
          opportunity_id?: string | null
          project_id?: string | null
          share_link_id?: string | null
          source_notes?: string | null
          status?: string
          template_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_share_link_id_fkey"
            columns: ["share_link_id"]
            isOneToOne: false
            referencedRelation: "client_share_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_documents_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "document_templates"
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          payment_instructions: string | null
          project_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          tax: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          invoice_number: string
          issue_date?: string
          milestone?: string | null
          notes?: string | null
          payment_instructions?: string | null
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
          payment_instructions?: string | null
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      material_list_items: {
        Row: {
          id: string
          material_list_id: string
          name: string
          notes: string | null
          quantity: number
          sort_order: number
          spec: string | null
          unit: string
          vendor_name: string | null
          verified_in_walkthrough: boolean
        }
        ComputedFields: never
        Insert: {
          id?: string
          material_list_id: string
          name: string
          notes?: string | null
          quantity?: number
          sort_order?: number
          spec?: string | null
          unit?: string
          vendor_name?: string | null
          verified_in_walkthrough?: boolean
        }
        Update: {
          id?: string
          material_list_id?: string
          name?: string
          notes?: string | null
          quantity?: number
          sort_order?: number
          spec?: string | null
          unit?: string
          vendor_name?: string | null
          verified_in_walkthrough?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "material_list_items_material_list_id_fkey"
            columns: ["material_list_id"]
            isOneToOne: false
            referencedRelation: "material_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      material_lists: {
        Row: {
          assigned_to: string | null
          client_signed_at: string | null
          client_signed_by: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          estimate_version_id: string | null
          id: string
          notes: string | null
          project_id: string | null
          stage: string
          title: string
          updated_at: string
          vendor_coordinator_id: string | null
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          client_signed_at?: string | null
          client_signed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          estimate_version_id?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          stage?: string
          title: string
          updated_at?: string
          vendor_coordinator_id?: string | null
          work_order_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          client_signed_at?: string | null
          client_signed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          estimate_version_id?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          stage?: string
          title?: string
          updated_at?: string
          vendor_coordinator_id?: string | null
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "material_lists_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lists_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lists_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lists_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lists_vendor_coordinator_id_fkey"
            columns: ["vendor_coordinator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lists_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
        ComputedFields: never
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
          content_sha256: string | null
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
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          category?: string
          content_sha256?: string | null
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
          content_sha256?: string | null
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
        ComputedFields: never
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
      media_comparisons: {
        Row: {
          after_media_id: string
          before_media_id: string
          caption: string | null
          created_at: string
          created_by: string | null
          id: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          after_media_id: string
          before_media_id: string
          caption?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          project_id: string
          updated_at?: string
        }
        Update: {
          after_media_id?: string
          before_media_id?: string
          caption?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_comparisons_after_media_id_fkey"
            columns: ["after_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_comparisons_before_media_id_fkey"
            columns: ["before_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_comparisons_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_comparisons_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      media_edit_history: {
        Row: {
          changed_by: string | null
          created_at: string
          field: string
          id: string
          media_id: string
          new_value: string | null
          previous_value: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          field: string
          id?: string
          media_id: string
          new_value?: string | null
          previous_value?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          field?: string
          id?: string
          media_id?: string
          new_value?: string | null
          previous_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_edit_history_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          must_change_password: boolean
          phone: string | null
          title: string | null
          tour_completed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          is_active?: boolean
          last_login_at?: string | null
          must_change_password?: boolean
          phone?: string | null
          title?: string | null
          tour_completed_at?: string | null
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
          must_change_password?: boolean
          phone?: string | null
          title?: string | null
          tour_completed_at?: string | null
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
        ComputedFields: never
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
          decisions: NonNullable<Json>
          id: string
          notes: string
          previous_materials: NonNullable<Json>
          project_id: string
          review_token: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          budget_id: string
          created_at?: string
          created_by?: string | null
          decisions: NonNullable<Json>
          id?: string
          notes?: string
          previous_materials: NonNullable<Json>
          project_id: string
          review_token: string
          version_id: string
        }
        Update: {
          budget_id?: string
          created_at?: string
          created_by?: string | null
          decisions?: NonNullable<Json>
          id?: string
          notes?: string
          previous_materials?: NonNullable<Json>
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
        ComputedFields: never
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
          source_snapshot: NonNullable<Json>
          unit_code: string
          unit_cost: number | null
          updated_at: string
        }
        ComputedFields: never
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
          source_snapshot?: NonNullable<Json>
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
          source_snapshot?: NonNullable<Json>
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
        ComputedFields: never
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
          snapshot: NonNullable<Json>
          version_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estimate_id: string
          id?: string
          project_id: string
          projected_cost: number
          selling_price: number
          snapshot: NonNullable<Json>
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
          snapshot?: NonNullable<Json>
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
          fields: NonNullable<Json>
          id: string
          label: string
          notes: string | null
          project_id: string
          project_type: Database["public"]["Enums"]["project_type"]
          sort_order: number
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fields?: NonNullable<Json>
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
          fields?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      receipt_allocation_release: {
        Row: {
          enabled: boolean
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          singleton?: boolean
        }
        Update: {
          enabled?: boolean
          singleton?: boolean
        }
        Relationships: []
      }
      receipt_batch_recognition_release: {
        Row: {
          enabled: boolean
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          singleton?: boolean
        }
        Update: {
          enabled?: boolean
          singleton?: boolean
        }
        Relationships: []
      }
      receipt_pdf_release: {
        Row: {
          enabled: boolean
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          singleton?: boolean
        }
        Update: {
          enabled?: boolean
          singleton?: boolean
        }
        Relationships: []
      }
      receipt_recognition_attempts: {
        Row: {
          draft_id: string
          draft_revision: number
          id: string
          owner_id: string
          reserved_at: string
        }
        ComputedFields: never
        Insert: {
          draft_id: string
          draft_revision: number
          id?: string
          owner_id?: string
          reserved_at?: string
        }
        Update: {
          draft_id?: string
          draft_revision?: number
          id?: string
          owner_id?: string
          reserved_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipt_recognition_attempts_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "expense_receipt_draft_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_recognition_attempts_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "expense_receipt_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_recognition_attempts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      record_media: {
        Row: {
          caption: string | null
          created_at: string
          created_by: string | null
          id: string
          media_id: string
          record_id: string
          record_type: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          media_id: string
          record_id: string
          record_type: string
          sort_order?: number
        }
        Update: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          media_id?: string
          record_id?: string
          record_type?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "record_media_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "record_media_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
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
        ComputedFields: never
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
      report_runs: {
        Row: {
          created_at: string
          generated_by: string | null
          id: string
          period_end: string | null
          period_start: string | null
          report_kind: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_kind: string
          summary?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          generated_by?: string | null
          id?: string
          period_end?: string | null
          period_start?: string | null
          report_kind?: string
          summary?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "report_runs_generated_by_fkey"
            columns: ["generated_by"]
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
        ComputedFields: never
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
        ComputedFields: never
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
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      team_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          attachments: NonNullable<Json>
          author_id: string
          body: string
          created_at: string
          decided_by: string | null
          decision_ref: Json | null
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_decision: boolean
          mentions: string[]
          parent_id: string | null
          pinned: boolean
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          author_id?: string
          body?: string
          created_at?: string
          decided_by?: string | null
          decision_ref?: Json | null
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_decision?: boolean
          mentions?: string[]
          parent_id?: string | null
          pinned?: boolean
          thread_id: string
        }
        Update: {
          attachments?: NonNullable<Json>
          author_id?: string
          body?: string
          created_at?: string
          decided_by?: string | null
          decision_ref?: Json | null
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_decision?: boolean
          mentions?: string[]
          parent_id?: string | null
          pinned?: boolean
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "my_team_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "team_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      team_thread_members: {
        Row: {
          joined_at: string
          last_read_at: string
          notify: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          last_read_at?: string
          notify?: string
          thread_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          last_read_at?: string
          notify?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_thread_members_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "my_team_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_thread_members_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "team_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      team_threads: {
        Row: {
          created_at: string
          created_by: string
          dm_key: string | null
          id: string
          kind: string
          last_message_at: string
          related_id: string | null
          related_label: string | null
          related_type: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          dm_key?: string | null
          id?: string
          kind: string
          last_message_at?: string
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          title?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          dm_key?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          related_id?: string | null
          related_label?: string | null
          related_type?: string | null
          title?: string | null
        }
        Relationships: []
      }
      timesheet_entries: {
        Row: {
          confirmed_by: string | null
          corrects_entry_id: string | null
          created_at: string
          entry_kind: string
          id: string
          notes: string | null
          overtime_hours: number
          project_id: string | null
          regular_hours: number
          upload_id: string | null
          work_date: string
          worker_name: string
        }
        ComputedFields: never
        Insert: {
          confirmed_by?: string | null
          corrects_entry_id?: string | null
          created_at?: string
          entry_kind?: string
          id?: string
          notes?: string | null
          overtime_hours?: number
          project_id?: string | null
          regular_hours?: number
          upload_id?: string | null
          work_date: string
          worker_name: string
        }
        Update: {
          confirmed_by?: string | null
          corrects_entry_id?: string | null
          created_at?: string
          entry_kind?: string
          id?: string
          notes?: string | null
          overtime_hours?: number
          project_id?: string | null
          regular_hours?: number
          upload_id?: string | null
          work_date?: string
          worker_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheet_entries_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_entries_corrects_entry_id_fkey"
            columns: ["corrects_entry_id"]
            isOneToOne: false
            referencedRelation: "timesheet_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_entries_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "timesheet_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      timesheet_uploads: {
        Row: {
          created_at: string
          id: string
          ocr_raw: Json | null
          ocr_status: string
          original_filename: string | null
          pay_period_end: string
          pay_period_start: string
          storage_path: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ocr_raw?: Json | null
          ocr_status?: string
          original_filename?: string | null
          pay_period_end: string
          pay_period_start: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          ocr_raw?: Json | null
          ocr_status?: string
          original_filename?: string | null
          pay_period_end?: string
          pay_period_start?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timesheet_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      work_orders: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          estimate_version_id: string | null
          id: string
          project_id: string | null
          scope_summary: string
          status: string
          title: string
          updated_at: string
          work_order_number: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          estimate_version_id?: string | null
          id?: string
          project_id?: string | null
          scope_summary?: string
          status?: string
          title: string
          updated_at?: string
          work_order_number: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          estimate_version_id?: string | null
          id?: string
          project_id?: string | null
          scope_summary?: string
          status?: string
          title?: string
          updated_at?: string
          work_order_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_estimate_version_id_fkey"
            columns: ["estimate_version_id"]
            isOneToOne: false
            referencedRelation: "estimate_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_day_revisions: {
        Row: {
          allocations: NonNullable<Json>
          created_at: string
          created_by: string
          day_id: string
          expected_original_actual_minutes: number | null
          id: string
          reason: string
          revision: number
        }
        ComputedFields: never
        Insert: {
          allocations: NonNullable<Json>
          created_at?: string
          created_by?: string
          day_id: string
          expected_original_actual_minutes?: number | null
          id?: string
          reason: string
          revision: number
        }
        Update: {
          allocations?: NonNullable<Json>
          created_at?: string
          created_by?: string
          day_id?: string
          expected_original_actual_minutes?: number | null
          id?: string
          reason?: string
          revision?: number
        }
        Relationships: [
          {
            foreignKeyName: "workforce_day_revisions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_day_revisions_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "workforce_current_allocations"
            referencedColumns: ["day_id"]
          },
          {
            foreignKeyName: "workforce_day_revisions_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "workforce_current_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_day_revisions_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "workforce_days"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_days: {
        Row: {
          actual_minutes: number | null
          burden_bps: number
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string
          employee_id: string
          hourly_rate_cents: number
          id: string
          project_id: string | null
          scheduled_minutes: number
          work_date: string
        }
        ComputedFields: never
        Insert: {
          actual_minutes?: number | null
          burden_bps: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          employee_id: string
          hourly_rate_cents: number
          id?: string
          project_id?: string | null
          scheduled_minutes: number
          work_date: string
        }
        Update: {
          actual_minutes?: number | null
          burden_bps?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          employee_id?: string
          hourly_rate_cents?: number
          id?: string
          project_id?: string | null
          scheduled_minutes?: number
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "workforce_days_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_days_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_days_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "workforce_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_days_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_employees: {
        Row: {
          burden_bps: number
          created_at: string
          created_by: string
          full_name: string
          hourly_rate_cents: number
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          burden_bps?: number
          created_at?: string
          created_by?: string
          full_name: string
          hourly_rate_cents: number
          id?: string
          is_active?: boolean
        }
        Update: {
          burden_bps?: number
          created_at?: string
          created_by?: string
          full_name?: string
          hourly_rate_cents?: number
          id?: string
          is_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "workforce_employees_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_period_closes: {
        Row: {
          closed_at: string
          closed_by: string
          id: string
          period_end: string
          period_start: string
          review_note: string
          reviewed_days: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by?: string
          id?: string
          period_end: string
          period_start: string
          review_note: string
          reviewed_days: NonNullable<Json>
        }
        Update: {
          closed_at?: string
          closed_by?: string
          id?: string
          period_end?: string
          period_start?: string
          review_note?: string
          reviewed_days?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "workforce_period_closes_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_period_expense_links: {
        Row: {
          expense_id: string
          id: string
          linked_at: string
          linked_by: string
          note: string
          period_id: string
          reviewed_expense: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          expense_id: string
          id?: string
          linked_at?: string
          linked_by?: string
          note: string
          period_id: string
          reviewed_expense: NonNullable<Json>
        }
        Update: {
          expense_id?: string
          id?: string
          linked_at?: string
          linked_by?: string
          note?: string
          period_id?: string
          reviewed_expense?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "workforce_period_expense_links_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expense_project_cost_rows"
            referencedColumns: ["expense_id"]
          },
          {
            foreignKeyName: "workforce_period_expense_links_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_period_expense_links_linked_by_fkey"
            columns: ["linked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workforce_period_expense_links_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "workforce_period_closes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      expense_project_cost_rows: {
        Row: {
          allocation_revision: number
          amount: number
          category: string
          expense_date: string
          expense_id: string
          id: string
          project_id: string | null
          receipt_url: string | null
          vendor: string
        }
        ComputedFields: never
        Relationships: []
      }
      expense_receipt_draft_queue: {
        Row: {
          archived: boolean
          attribution_chosen: boolean
          category: string
          created_at: string
          id: string
          intake_assignments: Json | null
          original_retained: boolean
          owner_id: string
          project_id: string | null
          review: Json
          revision: number
          source_mime: string
          source_sha256: string
          source_size: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean | null
          attribution_chosen?: boolean | null
          category?: string | null
          created_at?: string | null
          id?: string | null
          intake_assignments?: Json | null
          original_retained?: never
          owner_id?: string | null
          project_id?: string | null
          review?: Json | null
          revision?: number | null
          source_mime?: string | null
          source_sha256?: string | null
          source_size?: number | null
          status?: never
          updated_at?: string | null
        }
        Update: {
          archived?: boolean | null
          attribution_chosen?: boolean | null
          category?: string | null
          created_at?: string | null
          id?: string | null
          intake_assignments?: Json | null
          original_retained?: never
          owner_id?: string | null
          project_id?: string | null
          review?: Json | null
          revision?: number | null
          source_mime?: string | null
          source_sha256?: string | null
          source_size?: number | null
          status?: never
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_receipt_drafts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_receipt_drafts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      my_team_threads: {
        Row: {
          dm_key: string | null
          id: string | null
          kind: string | null
          last_message_at: string | null
          last_read_at: string | null
          notify: string | null
          related_id: string | null
          related_label: string | null
          related_type: string | null
          title: string | null
          unread: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      workforce_current_allocations: {
        Row: {
          actual_minutes: number | null
          burden_bps: number
          day_id: string
          employee_id: string
          hourly_rate_cents: number
          id: string
          project_id: string | null
          scheduled_minutes: number
          work_date: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "workforce_days_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "workforce_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      workforce_current_days: {
        Row: {
          allocations: Json
          burden_bps: number
          employee_id: string
          hourly_rate_cents: number
          id: string
          original_actual_minutes: number | null
          revision: number
          work_date: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "workforce_days_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "workforce_employees"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_communication_mentions: {
        Args: { _communication_id: string; _user_ids: string[] }
        Returns: number
      }
      apply_reviewed_catalog_rate: {
        Args: {
          _line_id: string
          _line_revision: string
          _quote: Json
          _review_state: Json
          _scope_id: string
          _scope_revision: string
          _version_id: string
          _version_revision: string
        }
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
      calculate_receipt_project_totals: {
        Args: { _assignments: Json; _receipt: Json }
        Returns: Json
      }
      can_access_thread: { Args: { _thread_id: string }; Returns: boolean }
      can_manage_change_orders: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_write: { Args: { _module: string }; Returns: boolean }
      clone_estimate_revision: {
        Args: { _revision_reason?: string; _source_version_id: string }
        Returns: string
      }
      confirm_workforce_days: {
        Args: { _ids: string[]; _minutes?: number | null }
        Returns: number
      }
      create_group_thread: {
        Args: { _members: string[]; _title: string }
        Returns: string
      }
      estimate_version_is_locked: {
        Args: { _version_id: string }
        Returns: boolean
      }
      get_record_thread: {
        Args: { _id: string; _label: string; _type: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_thread_creator: { Args: { _thread_id: string }; Returns: boolean }
      my_roles: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      owns_assistant_conversation: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      post_reviewed_expense: {
        Args: {
          _category: string
          _duplicate_ack: boolean
          _id: string
          _path: string
          _project_id: string | null
          _review: Json
          _sha256: string
        }
        Returns: string
      }
      post_reviewed_split_expense: {
        Args: {
          _assignments: Json
          _category: string
          _draft_revision: number
          _duplicate_ack: boolean
          _id: string
          _path: string
          _review: Json
          _sha256: string
        }
        Returns: string
      }
      preview_change_order_approval: { Args: { _id: string }; Returns: Json }
      preview_project_reconciliation: {
        Args: { _project_id: string; _version_id: string }
        Returns: Json
      }
      project_material_unit_key: { Args: { _unit: string }; Returns: string }
      read_company_receipt_command: {
        Args: { _end: string; _start: string }
        Returns: Json
      }
      read_workforce_period_snapshot: {
        Args: { _end: string; _start: string }
        Returns: Json
      }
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
      save_reviewed_communication_draft: {
        Args: {
          _body: string
          _cc: string | null
          _contact_id: string | null
          _id: string
          _record_id: string
          _subject: string
          _to: string
          _type: string
        }
        Returns: string
      }
      schedule_workforce_day: {
        Args: {
          _date: string
          _employees: string[]
          _minutes: number
          _project_id: string | null
        }
        Returns: number
      }
      schedule_workforce_week: {
        Args: {
          _dates: string[]
          _employees: string[]
          _minutes: number
          _project_id: string | null
        }
        Returns: number
      }
      set_user_roles: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _target_user_id: string
        }
        Returns: undefined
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
      start_direct_thread: { Args: { _other: string }; Returns: string }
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
        | "admin"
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
        "admin",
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
