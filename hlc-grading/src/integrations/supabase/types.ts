export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      assessments: {
        Row: { class_id: string; correction_due: string | null; created_at: string; given_on: string | null; id: string; kind: string; position: number; title: string; total: number | null };
        Insert: { class_id: string; correction_due?: string | null; created_at?: string; given_on?: string | null; id?: string; kind: string; position?: number; title: string; total?: number | null };
        Update: { class_id?: string; correction_due?: string | null; created_at?: string; given_on?: string | null; id?: string; kind?: string; position?: number; title?: string; total?: number | null };
        Relationships: [{ foreignKeyName: "assessments_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] }];
      };
      classes: {
        Row: { created_at: string; id: string; name: string; paper2: boolean; term: string };
        Insert: { created_at?: string; id?: string; name: string; paper2?: boolean; term: string };
        Update: { created_at?: string; id?: string; name?: string; paper2?: boolean; term?: string };
        Relationships: [];
      };
      scores: {
        Row: { absent: boolean; assessment_id: string; grade: string | null; id: string; requiz_done: boolean; score: number | null; student_id: string; updated_at: string };
        Insert: { absent?: boolean; assessment_id: string; grade?: string | null; id?: string; requiz_done?: boolean; score?: number | null; student_id: string; updated_at?: string };
        Update: { absent?: boolean; assessment_id?: string; grade?: string | null; id?: string; requiz_done?: boolean; score?: number | null; student_id?: string; updated_at?: string };
        Relationships: [
          { foreignKeyName: "scores_assessment_id_fkey"; columns: ["assessment_id"]; isOneToOne: false; referencedRelation: "assessments"; referencedColumns: ["id"] },
          { foreignKeyName: "scores_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "students"; referencedColumns: ["id"] },
        ];
      };
      correction_excuses: {
        Row: { assessment_id: string; created_at: string; student_id: string };
        Insert: { assessment_id: string; created_at?: string; student_id: string };
        Update: { assessment_id?: string; created_at?: string; student_id?: string };
        Relationships: [
          { foreignKeyName: "correction_excuses_assessment_id_fkey"; columns: ["assessment_id"]; isOneToOne: false; referencedRelation: "assessments"; referencedColumns: ["id"] },
          { foreignKeyName: "correction_excuses_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "students"; referencedColumns: ["id"] },
        ];
      };
      corrections: {
        Row: { approved: boolean; assessment_id: string; blank: boolean; has_green: boolean; mark: string | null; page: number; storage_path: string; student_id: string; uploaded_at: string; verdict: string | null };
        Insert: { approved?: boolean; assessment_id: string; blank: boolean; has_green: boolean; mark?: string | null; page?: number; storage_path: string; student_id: string; uploaded_at?: string; verdict?: string | null };
        Update: { approved?: boolean; assessment_id?: string; blank?: boolean; has_green?: boolean; mark?: string | null; page?: number; storage_path?: string; student_id?: string; uploaded_at?: string; verdict?: string | null };
        Relationships: [
          { foreignKeyName: "corrections_assessment_id_fkey"; columns: ["assessment_id"]; isOneToOne: false; referencedRelation: "assessments"; referencedColumns: ["id"] },
          { foreignKeyName: "corrections_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "students"; referencedColumns: ["id"] },
        ];
      };
      portraits: {
        Row: { status: string; storage_path: string; student_number: string; updated_at: string };
        Insert: { status?: string; storage_path: string; student_number: string; updated_at?: string };
        Update: { status?: string; storage_path?: string; student_number?: string; updated_at?: string };
        Relationships: [];
      };
      students: {
        Row: { class_id: string; class_label: string | null; class_number: number | null; id: string; last_seen_at: string | null; name: string; practice: boolean; student_number: string };
        Insert: { class_id: string; class_label?: string | null; class_number?: number | null; id?: string; last_seen_at?: string | null; name: string; practice?: boolean; student_number: string };
        Update: { class_id?: string; class_label?: string | null; class_number?: number | null; id?: string; last_seen_at?: string | null; name?: string; practice?: boolean; student_number?: string };
        Relationships: [{ foreignKeyName: "students_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] }];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      quiz_highlights: { Args: { p_class_id: string }; Returns: Json };
      paper_stats: { Args: { p_class_id: string }; Returns: Json };
      touch_last_seen: { Args: Record<PropertyKey, never>; Returns: string | null };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
