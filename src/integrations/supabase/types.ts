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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      appointment_requests: {
        Row: {
          consultation_type: string | null
          created_at: string
          doctor_id: string
          id: string
          notes: string | null
          preferred_date: string | null
          preferred_time_of_day: string | null
          reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          consultation_type?: string | null
          created_at?: string
          doctor_id: string
          id?: string
          notes?: string | null
          preferred_date?: string | null
          preferred_time_of_day?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consultation_type?: string | null
          created_at?: string
          doctor_id?: string
          id?: string
          notes?: string | null
          preferred_date?: string | null
          preferred_time_of_day?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_requests_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      doctors: {
        Row: {
          about: string | null
          address: string | null
          availability_note: string | null
          city: string | null
          consultation_types: string[]
          created_at: string
          created_by: string | null
          experience_years: number | null
          full_name: string
          gender: string | null
          hospital_name: string | null
          id: string
          is_published: boolean
          is_verified: boolean
          languages: string[]
          photo_url: string | null
          qualification: string | null
          registration_number: string | null
          services: string[]
          specialty: string
          updated_at: string
        }
        Insert: {
          about?: string | null
          address?: string | null
          availability_note?: string | null
          city?: string | null
          consultation_types?: string[]
          created_at?: string
          created_by?: string | null
          experience_years?: number | null
          full_name: string
          gender?: string | null
          hospital_name?: string | null
          id?: string
          is_published?: boolean
          is_verified?: boolean
          languages?: string[]
          photo_url?: string | null
          qualification?: string | null
          registration_number?: string | null
          services?: string[]
          specialty: string
          updated_at?: string
        }
        Update: {
          about?: string | null
          address?: string | null
          availability_note?: string | null
          city?: string | null
          consultation_types?: string[]
          created_at?: string
          created_by?: string | null
          experience_years?: number | null
          full_name?: string
          gender?: string | null
          hospital_name?: string | null
          id?: string
          is_published?: boolean
          is_verified?: boolean
          languages?: string[]
          photo_url?: string | null
          qualification?: string | null
          registration_number?: string | null
          services?: string[]
          specialty?: string
          updated_at?: string
        }
        Relationships: []
      }
      health_profiles: {
        Row: {
          allergies: string | null
          blood_group: string | null
          created_at: string
          current_medications: string | null
          date_of_birth: string | null
          emergency_contact: string | null
          id: string
          medical_history: string | null
          preferred_language: string
          updated_at: string
          user_id: string
        }
        Insert: {
          allergies?: string | null
          blood_group?: string | null
          created_at?: string
          current_medications?: string | null
          date_of_birth?: string | null
          emergency_contact?: string | null
          id?: string
          medical_history?: string | null
          preferred_language?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allergies?: string | null
          blood_group?: string | null
          created_at?: string
          current_medications?: string | null
          date_of_birth?: string | null
          emergency_contact?: string | null
          id?: string
          medical_history?: string | null
          preferred_language?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lab_results: {
        Row: {
          category: string | null
          created_at: string
          flag: string
          id: string
          reference_range: string | null
          report_id: string
          sort_order: number
          test_name: string
          unit: string | null
          user_id: string
          value: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          flag?: string
          id?: string
          reference_range?: string | null
          report_id: string
          sort_order?: number
          test_name: string
          unit?: string | null
          user_id: string
          value?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          flag?: string
          id?: string
          reference_range?: string | null
          report_id?: string
          sort_order?: number
          test_name?: string
          unit?: string | null
          user_id?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          intent: string | null
          role: string
          safety_level: string
          user_id: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          intent?: string | null
          role: string
          safety_level?: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          intent?: string | null
          role?: string
          safety_level?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          doctor_questions: string | null
          error_message: string | null
          extracted_text: string | null
          file_mime: string
          file_path: string
          id: string
          report_date: string | null
          report_type: string | null
          safety_level: string
          status: string
          summary: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          doctor_questions?: string | null
          error_message?: string | null
          extracted_text?: string | null
          file_mime: string
          file_path: string
          id?: string
          report_date?: string | null
          report_type?: string | null
          safety_level?: string
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          doctor_questions?: string | null
          error_message?: string | null
          extracted_text?: string | null
          file_mime?: string
          file_path?: string
          id?: string
          report_date?: string | null
          report_type?: string | null
          safety_level?: string
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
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
      vault_documents: {
        Row: {
          archived: boolean
          category: string
          created_at: string
          document_date: string | null
          error_message: string | null
          extracted_text: string | null
          file_mime: string
          file_path: string
          file_size: number | null
          id: string
          notes: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          category?: string
          created_at?: string
          document_date?: string | null
          error_message?: string | null
          extracted_text?: string | null
          file_mime: string
          file_path: string
          file_size?: number | null
          id?: string
          notes?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          category?: string
          created_at?: string
          document_date?: string | null
          error_message?: string | null
          extracted_text?: string | null
          file_mime?: string
          file_path?: string
          file_size?: number | null
          id?: string
          notes?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vitals: {
        Row: {
          created_at: string
          diastolic: number | null
          id: string
          meal_context: string | null
          metric_type: string
          notes: string | null
          recorded_at: string
          systolic: number | null
          unit: string | null
          user_id: string
          value: number | null
        }
        Insert: {
          created_at?: string
          diastolic?: number | null
          id?: string
          meal_context?: string | null
          metric_type: string
          notes?: string | null
          recorded_at?: string
          systolic?: number | null
          unit?: string | null
          user_id: string
          value?: number | null
        }
        Update: {
          created_at?: string
          diastolic?: number | null
          id?: string
          meal_context?: string | null
          metric_type?: string
          notes?: string | null
          recorded_at?: string
          systolic?: number | null
          unit?: string | null
          user_id?: string
          value?: number | null
        }
        Relationships: []
      }
      medications: {
        Row: {
          created_at: string
          doctor_id: string | null
          dosage: string
          end_date: string | null
          frequency: string
          id: string
          instructions: string | null
          name: string
          notes: string | null
          prescribed_by: string | null
          reminder_times: string[] | null
          route: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          doctor_id?: string | null
          dosage: string
          end_date?: string | null
          frequency: string
          id?: string
          instructions?: string | null
          name: string
          notes?: string | null
          prescribed_by?: string | null
          reminder_times?: string[] | null
          route?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          doctor_id?: string | null
          dosage?: string
          end_date?: string | null
          frequency?: string
          id?: string
          instructions?: string | null
          name?: string
          notes?: string | null
          prescribed_by?: string | null
          reminder_times?: string[] | null
          route?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medications_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      symptoms: {
        Row: {
          body_location: string | null
          created_at: string
          id: string
          notes: string | null
          onset_date: string
          resolved_at: string | null
          severity: string
          status: string
          symptom_name: string
          triggers: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          body_location?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          onset_date?: string
          resolved_at?: string | null
          severity?: string
          status?: string
          symptom_name: string
          triggers?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body_location?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          onset_date?: string
          resolved_at?: string | null
          severity?: string
          status?: string
          symptom_name?: string
          triggers?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          metadata?: Json | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      prescriptions: {
        Row: {
          created_at: string
          diagnosis: string | null
          doctor_id: string | null
          doctor_name: string
          expiry_date: string | null
          file_url: string | null
          id: string
          instructions: string | null
          medications: Json
          patient_id: string
          prescribed_date: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          diagnosis?: string | null
          doctor_id?: string | null
          doctor_name: string
          expiry_date?: string | null
          file_url?: string | null
          id?: string
          instructions?: string | null
          medications?: Json
          patient_id: string
          prescribed_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          diagnosis?: string | null
          doctor_id?: string | null
          doctor_name?: string
          expiry_date?: string | null
          file_url?: string | null
          id?: string
          instructions?: string | null
          medications?: Json
          patient_id?: string
          prescribed_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      caregiver_access: {
        Row: {
          access_level: string
          caregiver_id: string
          created_at: string
          id: string
          patient_id: string
          relationship: string | null
          status: string
          updated_at: string
        }
        Insert: {
          access_level?: string
          caregiver_id: string
          created_at?: string
          id?: string
          patient_id: string
          relationship?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          access_level?: string
          caregiver_id?: string
          created_at?: string
          id?: string
          patient_id?: string
          relationship?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
