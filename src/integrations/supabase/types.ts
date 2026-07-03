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
      anchor_events: {
        Row: {
          actor: string
          created_at: string
          event: string
          id: string
          payload: Json | null
          reality_check_id: string
        }
        Insert: {
          actor: string
          created_at?: string
          event: string
          id?: string
          payload?: Json | null
          reality_check_id: string
        }
        Update: {
          actor?: string
          created_at?: string
          event?: string
          id?: string
          payload?: Json | null
          reality_check_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "anchor_events_reality_check_id_fkey"
            columns: ["reality_check_id"]
            isOneToOne: false
            referencedRelation: "reality_checks"
            referencedColumns: ["id"]
          },
        ]
      }
      anchor_responses: {
        Row: {
          active: boolean
          category: Database["public"]["Enums"]["trigger_category"] | null
          created_at: string
          id: string
          message: string
          persona: string
          verdict: Database["public"]["Enums"]["anchor_verdict"]
        }
        Insert: {
          active?: boolean
          category?: Database["public"]["Enums"]["trigger_category"] | null
          created_at?: string
          id?: string
          message: string
          persona: string
          verdict: Database["public"]["Enums"]["anchor_verdict"]
        }
        Update: {
          active?: boolean
          category?: Database["public"]["Enums"]["trigger_category"] | null
          created_at?: string
          id?: string
          message?: string
          persona?: string
          verdict?: Database["public"]["Enums"]["anchor_verdict"]
        }
        Relationships: []
      }
      anchor_triggers: {
        Row: {
          active: boolean
          category: Database["public"]["Enums"]["trigger_category"]
          created_at: string
          id: string
          term: string
          version: number
          weight: number
        }
        Insert: {
          active?: boolean
          category: Database["public"]["Enums"]["trigger_category"]
          created_at?: string
          id?: string
          term: string
          version?: number
          weight?: number
        }
        Update: {
          active?: boolean
          category?: Database["public"]["Enums"]["trigger_category"]
          created_at?: string
          id?: string
          term?: string
          version?: number
          weight?: number
        }
        Relationships: []
      }
      chat_memories: {
        Row: {
          child_id: string
          content: string
          created_at: string
          id: string
          resonance: number | null
          sentiment_vector: number[] | null
          themes: string[] | null
          valence: Database["public"]["Enums"]["valence"]
          worry_score: number | null
        }
        Insert: {
          child_id: string
          content: string
          created_at?: string
          id?: string
          resonance?: number | null
          sentiment_vector?: number[] | null
          themes?: string[] | null
          valence?: Database["public"]["Enums"]["valence"]
          worry_score?: number | null
        }
        Update: {
          child_id?: string
          content?: string
          created_at?: string
          id?: string
          resonance?: number | null
          sentiment_vector?: number[] | null
          themes?: string[] | null
          valence?: Database["public"]["Enums"]["valence"]
          worry_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_memories_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      child_insights: {
        Row: {
          child_id: string
          created_at: string
          dominant_themes: string[] | null
          dominant_valence: Database["public"]["Enums"]["valence"] | null
          id: string
          sentiment_trend: number | null
          storm_probability: number | null
          window_end: string
          window_start: string
          worry_trend: number | null
        }
        Insert: {
          child_id: string
          created_at?: string
          dominant_themes?: string[] | null
          dominant_valence?: Database["public"]["Enums"]["valence"] | null
          id?: string
          sentiment_trend?: number | null
          storm_probability?: number | null
          window_end: string
          window_start: string
          worry_trend?: number | null
        }
        Update: {
          child_id?: string
          created_at?: string
          dominant_themes?: string[] | null
          dominant_valence?: Database["public"]["Enums"]["valence"] | null
          id?: string
          sentiment_trend?: number | null
          storm_probability?: number | null
          window_end?: string
          window_start?: string
          worry_trend?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "child_insights_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      child_profiles: {
        Row: {
          age_band: Database["public"]["Enums"]["age_band"]
          created_at: string
          display_name: string
          guardian_id: string | null
          id: string
          user_id: string
        }
        Insert: {
          age_band: Database["public"]["Enums"]["age_band"]
          created_at?: string
          display_name: string
          guardian_id?: string | null
          id?: string
          user_id: string
        }
        Update: {
          age_band?: Database["public"]["Enums"]["age_band"]
          created_at?: string
          display_name?: string
          guardian_id?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      context_depth: {
        Row: {
          checkin_id: string
          child_id: string
          created_at: string
          id: string
          lag_hours: number
          link_strength: number | null
          memory_id: string
          reasoning: string | null
        }
        Insert: {
          checkin_id: string
          child_id: string
          created_at?: string
          id?: string
          lag_hours: number
          link_strength?: number | null
          memory_id: string
          reasoning?: string | null
        }
        Update: {
          checkin_id?: string
          child_id?: string
          created_at?: string
          id?: string
          lag_hours?: number
          link_strength?: number | null
          memory_id?: string
          reasoning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "context_depth_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "mood_checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "context_depth_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "context_depth_memory_id_fkey"
            columns: ["memory_id"]
            isOneToOne: false
            referencedRelation: "chat_memories"
            referencedColumns: ["id"]
          },
        ]
      }
      mood_checkins: {
        Row: {
          child_id: string
          created_at: string
          energy_score: number | null
          id: string
          mood_score: number
          note: string | null
        }
        Insert: {
          child_id: string
          created_at?: string
          energy_score?: number | null
          id?: string
          mood_score: number
          note?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string
          energy_score?: number | null
          id?: string
          mood_score?: number
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mood_checkins_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reality_checks: {
        Row: {
          child_id: string | null
          confidence: number
          created_at: string
          guardian_visible: boolean
          id: string
          input_hash: string
          is_realistic: boolean
          matched_categories:
            | Database["public"]["Enums"]["trigger_category"][]
            | null
          matched_triggers: string[] | null
          persona_target: string
          reasoning: string | null
          user_id: string
          verdict: Database["public"]["Enums"]["anchor_verdict"]
        }
        Insert: {
          child_id?: string | null
          confidence: number
          created_at?: string
          guardian_visible?: boolean
          id?: string
          input_hash: string
          is_realistic: boolean
          matched_categories?:
            | Database["public"]["Enums"]["trigger_category"][]
            | null
          matched_triggers?: string[] | null
          persona_target: string
          reasoning?: string | null
          user_id: string
          verdict: Database["public"]["Enums"]["anchor_verdict"]
        }
        Update: {
          child_id?: string | null
          confidence?: number
          created_at?: string
          guardian_visible?: boolean
          id?: string
          input_hash?: string
          is_realistic?: boolean
          matched_categories?:
            | Database["public"]["Enums"]["trigger_category"][]
            | null
          matched_triggers?: string[] | null
          persona_target?: string
          reasoning?: string | null
          user_id?: string
          verdict?: Database["public"]["Enums"]["anchor_verdict"]
        }
        Relationships: [
          {
            foreignKeyName: "reality_checks_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sos_events: {
        Row: {
          child_id: string
          id: string
          resolved_at: string | null
          triggered_at: string
        }
        Insert: {
          child_id: string
          id?: string
          resolved_at?: string | null
          triggered_at?: string
        }
        Update: {
          child_id?: string
          id?: string
          resolved_at?: string | null
          triggered_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sos_events_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_reports: {
        Row: {
          acknowledged: boolean
          child_id: string
          created_at: string
          guardian_id: string
          guidance: string | null
          headline: string
          id: string
          level: Database["public"]["Enums"]["weather_level"]
        }
        Insert: {
          acknowledged?: boolean
          child_id: string
          created_at?: string
          guardian_id: string
          guidance?: string | null
          headline: string
          id?: string
          level: Database["public"]["Enums"]["weather_level"]
        }
        Update: {
          acknowledged?: boolean
          child_id?: string
          created_at?: string
          guardian_id?: string
          guidance?: string | null
          headline?: string
          id?: string
          level?: Database["public"]["Enums"]["weather_level"]
        }
        Relationships: [
          {
            foreignKeyName: "weather_reports_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "child_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      age_band: "under_10" | "tween" | "teen" | "parent_bridge"
      anchor_verdict: "realistic" | "suspect" | "impossible" | "off_mission"
      guardian_role: "parent" | "co_parent" | "trusted_adult"
      trigger_category:
        | "economic_claim"
        | "identity_claim"
        | "authority_claim"
        | "safety_claim"
        | "mission_drift"
      valence: "safe" | "tender" | "tense" | "fog" | "red"
      weather_level:
        | "clear"
        | "partly_cloudy"
        | "overcast"
        | "storm_warning"
        | "red_zone"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      age_band: ["under_10", "tween", "teen", "parent_bridge"],
      anchor_verdict: ["realistic", "suspect", "impossible", "off_mission"],
      guardian_role: ["parent", "co_parent", "trusted_adult"],
      trigger_category: [
        "economic_claim",
        "identity_claim",
        "authority_claim",
        "safety_claim",
        "mission_drift",
      ],
      valence: ["safe", "tender", "tense", "fog", "red"],
      weather_level: [
        "clear",
        "partly_cloudy",
        "overcast",
        "storm_warning",
        "red_zone",
      ],
    },
  },
} as const
