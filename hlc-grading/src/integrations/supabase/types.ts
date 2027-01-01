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
      classwork_sets: {
        Row: { class_id: string; created_at: string; id: string; title: string };
        Insert: { class_id: string; created_at?: string; id?: string; title: string };
        Update: { class_id?: string; created_at?: string; id?: string; title?: string };
        Relationships: [{ foreignKeyName: "classwork_sets_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] }];
      };
      classwork_questions: {
        Row: { choices: Json | null; id: string; image: string | null; kind: string; position: number; prompt: string; set_id: string };
        Insert: { choices?: Json | null; id?: string; image?: string | null; kind: string; position: number; prompt: string; set_id: string };
        Update: { choices?: Json | null; id?: string; image?: string | null; kind?: string; position?: number; prompt?: string; set_id?: string };
        Relationships: [{ foreignKeyName: "classwork_questions_set_id_fkey"; columns: ["set_id"]; isOneToOne: false; referencedRelation: "classwork_sets"; referencedColumns: ["id"] }];
      };
      classwork_keys: {
        Row: { answer: string; question_id: string };
        Insert: { answer: string; question_id: string };
        Update: { answer?: string; question_id?: string };
        Relationships: [{ foreignKeyName: "classwork_keys_question_id_fkey"; columns: ["question_id"]; isOneToOne: true; referencedRelation: "classwork_questions"; referencedColumns: ["id"] }];
      };
      classwork_attempts: {
        Row: { id: string; last_activity_at: string; opened_at: string; set_id: string; student_id: string; submitted_at: string | null };
        Insert: { id?: string; last_activity_at?: string; opened_at?: string; set_id: string; student_id: string; submitted_at?: string | null };
        Update: { id?: string; last_activity_at?: string; opened_at?: string; set_id?: string; student_id?: string; submitted_at?: string | null };
        Relationships: [
          { foreignKeyName: "classwork_attempts_set_id_fkey"; columns: ["set_id"]; isOneToOne: false; referencedRelation: "classwork_sets"; referencedColumns: ["id"] },
          { foreignKeyName: "classwork_attempts_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "students"; referencedColumns: ["id"] },
        ];
      };
      classwork_answers: {
        Row: { attempt_id: string; id: string; ink: string | null; mark: string | null; mark_note: string | null; marked_at: string | null; marked_by: string | null; question_id: string; response: string };
        Insert: { attempt_id: string; id?: string; ink?: string | null; mark?: string | null; mark_note?: string | null; marked_at?: string | null; marked_by?: string | null; question_id: string; response?: string };
        Update: { attempt_id?: string; id?: string; ink?: string | null; mark?: string | null; mark_note?: string | null; marked_at?: string | null; marked_by?: string | null; question_id?: string; response?: string };
        Relationships: [
          { foreignKeyName: "classwork_answers_attempt_id_fkey"; columns: ["attempt_id"]; isOneToOne: false; referencedRelation: "classwork_attempts"; referencedColumns: ["id"] },
          { foreignKeyName: "classwork_answers_question_id_fkey"; columns: ["question_id"]; isOneToOne: false; referencedRelation: "classwork_questions"; referencedColumns: ["id"] },
        ];
      };
      grade_notices: {
        Row: { assessment_id: string; body: string; class_id: string; created_at: string; id: string; notice_kind: string; paper_title: string; recipient: string; sent_at: string | null; status: string; student_id: string; student_name: string; subject: string };
        Insert: { assessment_id: string; body: string; class_id: string; created_at?: string; id?: string; notice_kind: string; paper_title: string; recipient: string; sent_at?: string | null; status?: string; student_id: string; student_name: string; subject: string };
        Update: { assessment_id?: string; body?: string; class_id?: string; created_at?: string; id?: string; notice_kind?: string; paper_title?: string; recipient?: string; sent_at?: string | null; status?: string; student_id?: string; student_name?: string; subject?: string };
        Relationships: [
          { foreignKeyName: "grade_notices_assessment_id_fkey"; columns: ["assessment_id"]; isOneToOne: false; referencedRelation: "assessments"; referencedColumns: ["id"] },
          { foreignKeyName: "grade_notices_class_id_fkey"; columns: ["class_id"]; isOneToOne: false; referencedRelation: "classes"; referencedColumns: ["id"] },
          { foreignKeyName: "grade_notices_student_id_fkey"; columns: ["student_id"]; isOneToOne: false; referencedRelation: "students"; referencedColumns: ["id"] },
        ];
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
      apply_classwork_ai_mark: { Args: { p_answer_id: string; p_mark: string; p_note: string }; Returns: undefined };
      record_classwork_mark_failure: { Args: { p_answer_id: string; p_note: string }; Returns: undefined };
      record_classwork_attempt_mark_failure: { Args: { p_attempt_id: string; p_note: string }; Returns: undefined };
      classwork_marking_rows: { Args: { p_attempt_id: string }; Returns: { answer: string; answer_id: string | null; choices: Json | null; image: string | null; ink: string | null; kind: string; marked_by: string | null; prompt: string; question_id: string; response: string | null }[] };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
