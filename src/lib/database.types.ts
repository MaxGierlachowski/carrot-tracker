export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1";
  };
  public: {
    Tables: {
      expenses: {
        Row: {
          amount: number;
          category: string;
          category_source: string;
          created_at: string;
          description: string;
          expense_date: string;
          id: number;
          reconciled: boolean;
          recurring_expense_id: number | null;
          updated_at: string;
          user_id: string;
          tracker_id: number;
          account_id: number | null;
          merchant_id: string | null;
        };
        Insert: {
          amount: number;
          category: string;
          category_source?: string;
          created_at?: string;
          description: string;
          expense_date: string;
          id?: never;
          reconciled?: boolean;
          recurring_expense_id?: number | null;
          updated_at?: string;
          user_id: string;
          tracker_id: number;
          account_id?: number | null;
          merchant_id?: string | null;
        };
        Update: {
          amount?: number;
          category?: string;
          category_source?: string;
          created_at?: string;
          description?: string;
          expense_date?: string;
          id?: never;
          reconciled?: boolean;
          recurring_expense_id?: number | null;
          updated_at?: string;
          user_id?: string;
          tracker_id?: number;
          account_id?: number | null;
          merchant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_recurring_expense_id_fkey";
            columns: ["recurring_expense_id"];
            isOneToOne: false;
            referencedRelation: "recurring_expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_merchant_id_fkey";
            columns: ["merchant_id"];
            isOneToOne: false;
            referencedRelation: "merchants";
            referencedColumns: ["id"];
          },
        ];
      };
      incomes: {
        Row: {
          amount: number;
          category: string;
          category_source: string;
          created_at: string;
          description: string;
          id: number;
          income_date: string;
          reconciled: boolean;
          recurring_income_id: number | null;
          updated_at: string;
          user_id: string;
          tracker_id: number;
          account_id: number | null;
          merchant_id: string | null;
        };
        Insert: {
          amount: number;
          category: string;
          category_source?: string;
          created_at?: string;
          description: string;
          id?: never;
          income_date: string;
          reconciled?: boolean;
          recurring_income_id?: number | null;
          updated_at?: string;
          user_id: string;
          tracker_id: number;
          account_id?: number | null;
          merchant_id?: string | null;
        };
        Update: {
          amount?: number;
          category?: string;
          category_source?: string;
          created_at?: string;
          description?: string;
          id?: never;
          income_date?: string;
          reconciled?: boolean;
          recurring_income_id?: number | null;
          updated_at?: string;
          user_id?: string;
          tracker_id?: number;
          account_id?: number | null;
          merchant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "incomes_recurring_income_id_fkey";
            columns: ["recurring_income_id"];
            isOneToOne: false;
            referencedRelation: "recurring_incomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incomes_merchant_id_fkey";
            columns: ["merchant_id"];
            isOneToOne: false;
            referencedRelation: "merchants";
            referencedColumns: ["id"];
          },
        ];
      };
      recurring_expenses: {
        Row: {
          amount: number;
          category: string;
          created_at: string;
          description: string;
          end_date: string | null;
          excluded_dates: Json;
          frequency: string;
          id: number;
          start_date: string;
          updated_at: string;
          user_id: string;
          tracker_id: number;
          account_id: number | null;
        };
        Insert: {
          amount: number;
          category: string;
          created_at?: string;
          description: string;
          end_date?: string | null;
          excluded_dates?: Json;
          frequency: string;
          id?: never;
          start_date: string;
          updated_at?: string;
          user_id: string;
          tracker_id: number;
          account_id?: number | null;
        };
        Update: {
          amount?: number;
          category?: string;
          created_at?: string;
          description?: string;
          end_date?: string | null;
          excluded_dates?: Json;
          frequency?: string;
          id?: never;
          start_date?: string;
          updated_at?: string;
          user_id?: string;
          tracker_id?: number;
          account_id?: number | null;
        };
        Relationships: [];
      };
      recurring_incomes: {
        Row: {
          amount: number;
          category: string;
          created_at: string;
          description: string;
          end_date: string | null;
          excluded_dates: Json;
          frequency: string;
          id: number;
          start_date: string;
          updated_at: string;
          user_id: string;
          tracker_id: number;
          account_id: number | null;
        };
        Insert: {
          amount: number;
          category: string;
          created_at?: string;
          description: string;
          end_date?: string | null;
          excluded_dates?: Json;
          frequency: string;
          id?: never;
          start_date: string;
          updated_at?: string;
          user_id: string;
          tracker_id: number;
          account_id?: number | null;
        };
        Update: {
          amount?: number;
          category?: string;
          created_at?: string;
          description?: string;
          end_date?: string | null;
          excluded_dates?: Json;
          frequency?: string;
          id?: never;
          start_date?: string;
          updated_at?: string;
          user_id?: string;
          tracker_id?: number;
          account_id?: number | null;
        };
        Relationships: [];
      };
      accounts: {
        Row: {
          id: number;
          tracker_id: number;
          name: string;
          iban: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          tracker_id: number;
          name: string;
          iban?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          tracker_id?: number;
          name?: string;
          iban?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "accounts_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      trackers: {
        Row: {
          id: number;
          name: string;
          created_by_user_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          name: string;
          created_by_user_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          name?: string;
          created_by_user_id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tracker_memberships: {
        Row: {
          tracker_id: number;
          user_id: string;
          role: "owner" | "member";
          invited_by_user_id: string | null;
          joined_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          tracker_id: number;
          user_id: string;
          role?: "owner" | "member";
          invited_by_user_id?: string | null;
          joined_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          tracker_id?: number;
          user_id?: string;
          role?: "owner" | "member";
          invited_by_user_id?: string | null;
          joined_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tracker_memberships_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      tracker_invitations: {
        Row: {
          id: number;
          tracker_id: number;
          invited_email: string;
          invited_by_user_id: string;
          token: string;
          expires_at: string;
          status: "pending" | "accepted" | "declined" | "expired";
          created_at: string;
          accepted_at: string | null;
        };
        Insert: {
          id?: never;
          tracker_id: number;
          invited_email: string;
          invited_by_user_id: string;
          token?: string;
          expires_at?: string;
          status?: "pending" | "accepted" | "declined" | "expired";
          created_at?: string;
          accepted_at?: string | null;
        };
        Update: {
          id?: never;
          tracker_id?: number;
          invited_email?: string;
          invited_by_user_id?: string;
          token?: string;
          expires_at?: string;
          status?: "pending" | "accepted" | "declined" | "expired";
          created_at?: string;
          accepted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tracker_invitations_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      transfer_links: {
        Row: {
          id: number;
          tracker_id: number;
          expense_transaction_id: number;
          income_transaction_id: number;
          confidence: number;
          matched_by: string;
          status: "active" | "unlinked";
          user_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          tracker_id: number;
          expense_transaction_id: number;
          income_transaction_id: number;
          confidence?: number;
          matched_by?: string;
          status?: "active" | "unlinked";
          user_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          tracker_id?: number;
          expense_transaction_id?: number;
          income_transaction_id?: number;
          confidence?: number;
          matched_by?: string;
          status?: "active" | "unlinked";
          user_id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transfer_links_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_links_expense_transaction_id_fkey";
            columns: ["expense_transaction_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_links_income_transaction_id_fkey";
            columns: ["income_transaction_id"];
            isOneToOne: false;
            referencedRelation: "incomes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfer_links_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      merchants: {
        Row: {
          id: string;
          name: string;
          domain: string | null;
          logo_url: string | null;
          description: string | null;
          website_url: string | null;
          category: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          domain?: string | null;
          logo_url?: string | null;
          description?: string | null;
          website_url?: string | null;
          category?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          domain?: string | null;
          logo_url?: string | null;
          description?: string | null;
          website_url?: string | null;
          category?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      trips: {
        Row: {
          id: number;
          user_id: string;
          tracker_id: number;
          title: string;
          description: string | null;
          cover_photo_url: string | null;
          start_date: string | null;
          end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          user_id: string;
          tracker_id: number;
          title: string;
          description?: string | null;
          cover_photo_url?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          user_id?: string;
          tracker_id?: number;
          title?: string;
          description?: string | null;
          cover_photo_url?: string | null;
          start_date?: string | null;
          end_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trips_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_transactions: {
        Row: {
          id: number;
          trip_id: number;
          transaction_type: string;
          transaction_id: number;
          created_at: string;
        };
        Insert: {
          id?: never;
          trip_id: number;
          transaction_type: string;
          transaction_id: number;
          created_at?: string;
        };
        Update: {
          id?: never;
          trip_id?: number;
          transaction_type?: string;
          transaction_id?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_transactions_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      categorization_log: {
        Row: {
          id: number;
          tracker_id: number;
          transaction_type: string;
          transaction_id: number;
          ai_category: string;
          ai_confidence: number;
          ai_reason: string | null;
          ai_merchant_suggestion: string | null;
          ai_model: string;
          user_corrected_category: string | null;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: never;
          tracker_id: number;
          transaction_type: string;
          transaction_id: number;
          ai_category: string;
          ai_confidence: number;
          ai_reason?: string | null;
          ai_merchant_suggestion?: string | null;
          ai_model: string;
          user_corrected_category?: string | null;
          user_id: string;
          created_at?: string;
        };
        Update: {
          id?: never;
          tracker_id?: number;
          transaction_type?: string;
          transaction_id?: number;
          ai_category?: string;
          ai_confidence?: number;
          ai_reason?: string | null;
          ai_merchant_suggestion?: string | null;
          ai_model?: string;
          user_corrected_category?: string | null;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categorization_log_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
      tracker_settings: {
        Row: {
          id: number;
          tracker_id: number;
          ai_enabled: boolean;
          ai_model: string | null;
          ai_custom_prompt: string | null;
          ai_base_url: string | null;
          ai_api_key: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: never;
          tracker_id: number;
          ai_enabled?: boolean;
          ai_model?: string | null;
          ai_custom_prompt?: string | null;
          ai_base_url?: string | null;
          ai_api_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: never;
          tracker_id?: number;
          ai_enabled?: boolean;
          ai_model?: string | null;
          ai_custom_prompt?: string | null;
          ai_base_url?: string | null;
          ai_api_key?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tracker_settings_tracker_id_fkey";
            columns: ["tracker_id"];
            isOneToOne: false;
            referencedRelation: "trackers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
