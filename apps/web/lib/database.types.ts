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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      agent_tokens: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          label: string | null
          last_used_at: string | null
          org_id: string
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          org_id: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          org_id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      alerts: {
        Row: {
          control_id: string | null
          created_at: string
          id: string
          message: string
          org_id: string
          resolved_at: string | null
          severity: string
        }
        Insert: {
          control_id?: string | null
          created_at?: string
          id?: string
          message: string
          org_id: string
          resolved_at?: string | null
          severity: string
        }
        Update: {
          control_id?: string | null
          created_at?: string
          id?: string
          message?: string
          org_id?: string
          resolved_at?: string | null
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_control_id_fkey"
            columns: ["control_id"]
            isOneToOne: false
            referencedRelation: "controls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      answers: {
        Row: {
          answered_at: string
          answered_by: string
          assessment_id: string
          question_id: string
          value: string
        }
        Insert: {
          answered_at?: string
          answered_by?: string
          assessment_id: string
          question_id: string
          value: string
        }
        Update: {
          answered_at?: string
          answered_by?: string
          assessment_id?: string
          question_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "answers_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          catalog_version: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          external_score: number | null
          id: string
          kind: string
          org_id: string
          score: number | null
          seal: string
          status: string
        }
        Insert: {
          catalog_version?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          external_score?: number | null
          id?: string
          kind: string
          org_id: string
          score?: number | null
          seal?: string
          status?: string
        }
        Update: {
          catalog_version?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          external_score?: number | null
          id?: string
          kind?: string
          org_id?: string
          score?: number | null
          seal?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          id: number
          ip: unknown
          meta: Json
          org_id: string | null
          target: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          id?: never
          ip?: unknown
          meta?: Json
          org_id?: string | null
          target?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          id?: never
          ip?: unknown
          meta?: Json
          org_id?: string | null
          target?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      authorizations: {
        Row: {
          accepted_at: string
          accepted_by: string
          doc_version: string
          id: string
          ip: unknown
          kind: string
          org_id: string
        }
        Insert: {
          accepted_at?: string
          accepted_by: string
          doc_version: string
          id?: string
          ip?: unknown
          kind: string
          org_id: string
        }
        Update: {
          accepted_at?: string
          accepted_by?: string
          doc_version?: string
          id?: string
          ip?: unknown
          kind?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "authorizations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      control_results: {
        Row: {
          assessment_id: string
          control_id: string
          divergence: boolean
          evidence_sha256: string | null
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source: string
          status: string
        }
        Insert: {
          assessment_id: string
          control_id: string
          divergence?: boolean
          evidence_sha256?: string | null
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source: string
          status: string
        }
        Update: {
          assessment_id?: string
          control_id?: string
          divergence?: boolean
          evidence_sha256?: string | null
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "control_results_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "control_results_control_id_fkey"
            columns: ["control_id"]
            isOneToOne: false
            referencedRelation: "controls"
            referencedColumns: ["id"]
          },
        ]
      }
      controls: {
        Row: {
          area: string
          catalog_version: string
          id: string
          name: string
          weight: number
        }
        Insert: {
          area: string
          catalog_version: string
          id: string
          name: string
          weight: number
        }
        Update: {
          area?: string
          catalog_version?: string
          id?: string
          name?: string
          weight?: number
        }
        Relationships: []
      }
      documents: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          kind: string
          org_id: string
          sha256: string
          storage_path: string
          version: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          kind: string
          org_id: string
          sha256: string
          storage_path: string
          version?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          sha256?: string
          storage_path?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence: {
        Row: {
          control_id: string
          created_at: string
          file_name: string
          id: string
          mime: string
          org_id: string
          sha256: string
          size_bytes: number
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          control_id: string
          created_at?: string
          file_name: string
          id?: string
          mime: string
          org_id: string
          sha256: string
          size_bytes: number
          storage_path: string
          uploaded_by?: string
        }
        Update: {
          control_id?: string
          created_at?: string
          file_name?: string
          id?: string
          mime?: string
          org_id?: string
          sha256?: string
          size_bytes?: number
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_control_id_fkey"
            columns: ["control_id"]
            isOneToOne: false
            referencedRelation: "controls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidence_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence_vault: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          file_hash_sha256: string
          file_path: string
          id: string
          metadata: Json
          organization_id: string
          title: string
        }
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          file_hash_sha256: string
          file_path: string
          id?: string
          metadata?: Json
          organization_id: string
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          file_hash_sha256?: string
          file_path?: string
          id?: string
          metadata?: Json
          organization_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_vault_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      incidents: {
        Row: {
          created_at: string
          description: string
          id: string
          opened_by: string
          org_id: string
          status: string
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          opened_by?: string
          org_id: string
          status?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          opened_by?: string
          org_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "incidents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          assessment_id: string | null
          attempts: number
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          kind: string
          org_id: string
          payload: Json
          started_at: string | null
          status: string
        }
        Insert: {
          assessment_id?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          kind: string
          org_id: string
          payload?: Json
          started_at?: string | null
          status?: string
        }
        Update: {
          assessment_id?: string | null
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          kind?: string
          org_id?: string
          payload?: Json
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          org_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          org_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_notification_targets: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          org_id: string
          value: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          org_id: string
          value: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          org_id?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_notification_targets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          cnpj: string | null
          cnpj_root: string | null
          configured_at: string | null
          created_at: string
          created_by: string
          domain: string | null
          legal_name: string | null
          employees_range: string | null
          id: string
          name: string
          partner_id: string | null
          plan: string
          profile: string | null
          sector: string | null
        }
        Insert: {
          cnpj?: string | null
          cnpj_root?: string | null
          configured_at?: string | null
          created_at?: string
          created_by: string
          domain?: string | null
          legal_name?: string | null
          employees_range?: string | null
          id?: string
          name: string
          partner_id?: string | null
          plan?: string
          profile?: string | null
          sector?: string | null
        }
        Update: {
          cnpj?: string | null
          cnpj_root?: string | null
          configured_at?: string | null
          created_at?: string
          created_by?: string
          domain?: string | null
          legal_name?: string | null
          employees_range?: string | null
          id?: string
          name?: string
          partner_id?: string | null
          plan?: string
          profile?: string | null
          sector?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_members: {
        Row: {
          created_at: string
          partner_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          partner_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          partner_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_members_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_shares: {
        Row: {
          granted_at: string
          granted_by: string
          org_id: string
          partner_id: string
          revoked_at: string | null
        }
        Insert: {
          granted_at?: string
          granted_by: string
          org_id: string
          partner_id: string
          revoked_at?: string | null
        }
        Update: {
          granted_at?: string
          granted_by?: string
          org_id?: string
          partner_id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_shares_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_shares_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          active: boolean
          brand_authorized_at: string | null
          brand_authorized_by: string | null
          brand_name: string | null
          code: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          susep: string | null
        }
        Insert: {
          active?: boolean
          brand_authorized_at?: string | null
          brand_authorized_by?: string | null
          brand_name?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          name: string
          susep?: string | null
        }
        Update: {
          active?: boolean
          brand_authorized_at?: string | null
          brand_authorized_by?: string | null
          brand_name?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          susep?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          is_staff: boolean
        }
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          is_staff?: boolean
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          is_staff?: boolean
        }
        Relationships: []
      }
      reports: {
        Row: {
          assessment_id: string | null
          created_at: string
          id: string
          kind: string
          org_id: string
          sha256: string
          storage_path: string
        }
        Insert: {
          assessment_id?: string | null
          created_at?: string
          id?: string
          kind: string
          org_id: string
          sha256: string
          storage_path: string
        }
        Update: {
          assessment_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          org_id?: string
          sha256?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      scan_results: {
        Row: {
          assessment_id: string | null
          collected_at: string
          collector_version: string
          device_ref: string | null
          id: string
          module: string
          org_id: string
          received_at: string
          sha256: string
          summary: Json
        }
        Insert: {
          assessment_id?: string | null
          collected_at: string
          collector_version: string
          device_ref?: string | null
          id?: string
          module: string
          org_id: string
          received_at?: string
          sha256: string
          summary: Json
        }
        Update: {
          assessment_id?: string | null
          collected_at?: string
          collector_version?: string
          device_ref?: string | null
          id?: string
          module?: string
          org_id?: string
          received_at?: string
          sha256?: string
          summary?: Json
        }
        Relationships: [
          {
            foreignKeyName: "scan_results_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scan_results_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_assessments: {
        Row: {
          answers: Json
          answers_score: number | null
          created_at: string
          created_by: string | null
          external_score: number | null
          id: string
          organization_id: string
          revoked_at: string | null
          status: string
          submitted_at: string | null
          token_expires_at: string
          token_hash: string
          tprm_score: number | null
          vendor_id: string
        }
        Insert: {
          answers?: Json
          answers_score?: number | null
          created_at?: string
          created_by?: string | null
          external_score?: number | null
          id?: string
          organization_id: string
          revoked_at?: string | null
          status?: string
          submitted_at?: string | null
          token_expires_at?: string
          token_hash: string
          tprm_score?: number | null
          vendor_id: string
        }
        Update: {
          answers?: Json
          answers_score?: number | null
          created_at?: string
          created_by?: string | null
          external_score?: number | null
          id?: string
          organization_id?: string
          revoked_at?: string | null
          status?: string
          submitted_at?: string | null
          token_expires_at?: string
          token_hash?: string
          tprm_score?: number | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_assessments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_assessments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendor_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_evidence_links: {
        Row: {
          assessment_id: string
          control_id: string
          created_at: string
          file_hash_sha256: string
          file_name: string
          file_path: string
          id: string
          organization_id: string
          vault_id: string | null
        }
        Insert: {
          assessment_id: string
          control_id: string
          created_at?: string
          file_hash_sha256: string
          file_name: string
          file_path: string
          id?: string
          organization_id: string
          vault_id?: string | null
        }
        Update: {
          assessment_id?: string
          control_id?: string
          created_at?: string
          file_hash_sha256?: string
          file_name?: string
          file_path?: string
          id?: string
          organization_id?: string
          vault_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_evidence_links_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "vendor_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_evidence_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_evidence_links_vault_id_fkey"
            columns: ["vault_id"]
            isOneToOne: false
            referencedRelation: "evidence_vault"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_organizations: {
        Row: {
          cnpj: string | null
          contact_email: string | null
          created_at: string
          created_by: string | null
          criticality: string
          domain: string
          id: string
          last_assessed_at: string | null
          name: string
          organization_id: string
          status: string
          tprm_score: number | null
        }
        Insert: {
          cnpj?: string | null
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          criticality?: string
          domain: string
          id?: string
          last_assessed_at?: string | null
          name: string
          organization_id: string
          status?: string
          tprm_score?: number | null
        }
        Update: {
          cnpj?: string | null
          contact_email?: string | null
          created_at?: string
          created_by?: string | null
          criticality?: string
          domain?: string
          id?: string
          last_assessed_at?: string | null
          name?: string
          organization_id?: string
          status?: string
          tprm_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_organizations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_notification_target: {
        Args: { p_kind: string; p_org: string; p_value: string }
        Returns: string
      }
      add_vendor: {
        Args: {
          p_cnpj?: string
          p_criticality: string
          p_domain: string
          p_email?: string
          p_name: string
          p_org: string
        }
        Returns: string
      }
      approve_document: { Args: { p_document: string }; Returns: undefined }
      create_agent_token: {
        Args: { p_label: string; p_org: string }
        Returns: string
      }
      create_organization: {
        Args: {
          p_cnpj: string
          p_domain: string
          p_employees_range: string
          p_name: string
          p_partner_code: string
          p_sector: string
          p_terms_version: string
        }
        Returns: string
      }
      create_vendor_assessment: { Args: { p_vendor: string }; Returns: string }
      grant_partner_share: { Args: { p_org: string }; Returns: undefined }
      has_role: { Args: { p_org: string; p_roles: string[] }; Returns: boolean }
      is_member: { Args: { p_org: string }; Returns: boolean }
      is_partner_member: { Args: { p_partner: string }; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      log_event: {
        Args: {
          p_action: string
          p_meta: Json
          p_org: string
          p_target: string
        }
        Returns: undefined
      }
      my_partner_id: { Args: never; Returns: string }
      open_incident: {
        Args: { p_description: string; p_org: string }
        Returns: string
      }
      org_can_collect_evidence: { Args: { p_org: string }; Returns: boolean }
      org_can_use_tprm: { Args: { p_org: string }; Returns: boolean }
      org_can_use_vault: { Args: { p_org: string }; Returns: boolean }
      org_is_paid: { Args: { p_org: string }; Returns: boolean }
      org_is_pro: { Args: { p_org: string }; Returns: boolean }
      org_partner_status: { Args: { p_org: string }; Returns: Json }
      partner_client_detail: { Args: { p_org: string }; Returns: Json }
      partner_client_snapshot: { Args: { p_org: string }; Returns: Json }
      analysis_link_state: { Args: { p_token: string }; Returns: string }
      analysis_quota: { Args: { p_owner: string }; Returns: Json }
      configure_organization: {
        Args: { p_cnpj: string; p_employees_range: string; p_legal_name: string; p_org: string; p_sector: string }
        Returns: undefined
      }
      create_analysis_link: { Args: { p_analysis: string; p_days?: number }; Returns: string }
      generate_client_analysis: {
        Args: { p_auth_version: string; p_client: string; p_client_authorized: boolean; p_mode: string; p_owner: string }
        Returns: Json
      }
      disable_monitoring: { Args: { p_client: string; p_owner: string }; Returns: undefined }
      enable_monitoring: {
        Args: { p_auth_version: string; p_authorized: boolean; p_client: string; p_email: string; p_owner: string; p_report_mode?: string }
        Returns: Json
      }
      stop_monitoring_by_link: { Args: { p_client: string; p_sig: string }; Returns: string }
      is_valid_cnpj: { Args: { p: string }; Returns: boolean }
      register_client: { Args: { p_client: string; p_owner: string }; Returns: undefined }
      register_single_analysis: { Args: { p_client: string; p_owner: string }; Returns: string }
      request_client_report: { Args: { p_analysis: string }; Returns: undefined }
      revoke_analysis_link: { Args: { p_link: string }; Returns: undefined }
      save_internal_sheet: {
        Args: { p_analysis: string; p_est_monthly_cents: number; p_notes: string; p_opportunities: Json }
        Returns: undefined
      }
      staff_reset_trial: { Args: { p_cnpj_root: string; p_reason: string }; Returns: undefined }
      partner_brand_by_code: { Args: { p_code: string }; Returns: string }
      partner_referral_statement: { Args: { p_month: string }; Returns: Json }
      submit_manual_snapshot: {
        Args: { p_collected_at: string; p_collector_version: string; p_device_ref: string; p_org: string; p_summary_text: string }
        Returns: undefined
      }
      staff_cancel_service_order: { Args: { p_id: string }; Returns: undefined }
      staff_referral_statement: { Args: { p_month: string; p_partner: string }; Returns: Json }
      staff_funnel: { Args: { p_from: string; p_to: string }; Returns: Json }
      staff_register_service_order: {
        Args: { p_amount_cents: number; p_note?: string; p_org: string; p_service: string }
        Returns: string
      }
      partner_name_by_code: { Args: { p_code: string }; Returns: string }
      partner_overview: { Args: never; Returns: Json }
      register_partner: {
        Args: { p_kind: string; p_name: string; p_susep: string }
        Returns: string
      }
      remove_notification_target: { Args: { p_id: string }; Returns: undefined }
      request_document: {
        Args: { p_kind: string; p_org: string; p_params: Json }
        Returns: undefined
      }
      request_dossier: { Args: { p_org: string }; Returns: undefined }
      request_evidence_registration: {
        Args: {
          p_control: string
          p_file_name: string
          p_org: string
          p_path: string
        }
        Returns: undefined
      }
      request_ip: { Args: never; Returns: unknown }
      request_plan: {
        Args: { p_org: string; p_plan: string }
        Returns: undefined
      }
      retry_assessment: { Args: { p_assessment: string }; Returns: undefined }
      revoke_agent_token: { Args: { p_token_id: string }; Returns: undefined }
      revoke_partner_share: { Args: { p_org: string }; Returns: undefined }
      revoke_vendor_assessment: {
        Args: { p_assessment: string }
        Returns: undefined
      }
      sign_active_scan: { Args: { p_org: string }; Returns: undefined }
      staff_resolve_alert: { Args: { p_alert: string }; Returns: undefined }
      staff_review_control: {
        Args: {
          p_assessment: string
          p_control: string
          p_note: string
          p_status: string
        }
        Returns: undefined
      }
      staff_set_partner_active: {
        Args: { p_active: boolean; p_partner: string }
        Returns: undefined
      }
      set_org_frameworks: {
        Args: { p_frameworks: string[]; p_org: string }
        Returns: undefined
      }
      set_org_profile: {
        Args: { p_org: string; p_profile: string }
        Returns: undefined
      }
      staff_set_partner_brand: {
        Args: { p_authorized: boolean; p_brand: string; p_partner: string }
        Returns: undefined
      }
      staff_set_plan: {
        Args: { p_org: string; p_plan: string }
        Returns: undefined
      }
      submit_assessment: { Args: { p_assessment: string }; Returns: undefined }
      update_organization_profile: {
        Args: {
          p_cnpj: string
          p_employees_range: string
          p_name: string
          p_org: string
          p_sector: string
        }
        Returns: undefined
      }
      vault_register: {
        Args: {
          p_category: string
          p_file_path: string
          p_hash: string
          p_metadata: Json
          p_org: string
          p_title: string
        }
        Returns: string
      }
      vendor_get_assessment: { Args: { p_token: string }; Returns: Json }
      vendor_submit_assessment: {
        Args: { p_answers: Json; p_token: string }
        Returns: undefined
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
