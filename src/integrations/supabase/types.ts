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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          last_sync_at: string | null
          reconnect_required: boolean
          sync_paused_reason: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          last_sync_at?: string | null
          reconnect_required?: boolean
          sync_paused_reason?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          last_sync_at?: string | null
          reconnect_required?: boolean
          sync_paused_reason?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      children: {
        Row: {
          class_name: string | null
          color: string
          created_at: string
          id: string
          name: string
          school: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class_name?: string | null
          color?: string
          created_at?: string
          id?: string
          name: string
          school?: string | null
          user_id: string
        }
        Update: {
          class_name?: string | null
          color?: string
          created_at?: string
          id?: string
          name?: string
          school?: string | null
          user_id?: string
        }
        Relationships: []
      }
      email_leases: {
        Row: {
          expires_at: string
          lease_key: string
          token: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          lease_key: string
          token: string
        }
        Update: {
          expires_at?: string
          lease_key?: string
          token?: string
        }
        Relationships: []
      }
      items: {
        Row: {
          child_id: string | null
          created_at: string
          details: string | null
          done: boolean
          due_date: string | null
          ends_at: string | null
          id: string
          kind: string
          source_from: string | null
          source_message_id: string | null
          source_subject: string | null
          starts_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          child_id?: string | null
          created_at?: string
          details?: string | null
          done?: boolean
          due_date?: string | null
          ends_at?: string | null
          id?: string
          kind: string
          source_from?: string | null
          source_message_id?: string | null
          source_subject?: string | null
          starts_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          child_id?: string | null
          created_at?: string
          details?: string | null
          done?: boolean
          due_date?: string | null
          ends_at?: string | null
          id?: string
          kind?: string
          source_from?: string | null
          source_message_id?: string | null
          source_subject?: string | null
          starts_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
        ]
      }
      processed_emails: {
        Row: {
          message_id: string
          processed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          message_id: string
          processed_at?: string
          user_id: string
        }
        Update: {
          message_id?: string
          processed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rules: {
        Row: {
          child_id: string | null
          created_at: string
          enabled: boolean
          id: string
          instructions: string | null
          match_from: string | null
          match_keywords: string | null
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          child_id?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          instructions?: string | null
          match_from?: string | null
          match_keywords?: string | null
          name: string
          user_id: string
        }
        Update: {
          child_id?: string | null
          created_at?: string
          enabled?: boolean
          id?: string
          instructions?: string | null
          match_from?: string | null
          match_keywords?: string | null
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rules_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_email_lease: {
        Args: { p_key: string; p_token: string }
        Returns: boolean
      }
      finish_school_email: {
        Args: { p_items: Json; p_message: string; p_user: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
