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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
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
      change_orders: {
        Row: {
          amount: number
          approved_at: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          project_id: string
          status: string
        }
        Insert: {
          amount?: number
          approved_at?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          project_id: string
          status?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          project_id?: string
          status?: string
        }
        Relationships: [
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
      [_ in never]: never
    }
    Functions: {
      can_write: { Args: { _module: string }; Returns: boolean }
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
    }
    Enums: {
      app_role:
        | "owner_admin"
        | "business_development"
        | "sales_rep"
        | "project_manager"
        | "accounting"
        | "field"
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
      ],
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
    },
  },
} as const
