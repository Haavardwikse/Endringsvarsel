
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "change_photos": {
                  Row: {
                    "change_id": string,"created_at": string,"id": string,"storage_path": string,"taken_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "change_id": string,"created_at"?: string,"id"?: string,"storage_path": string,"taken_at"?: string | null
                  }
                  Update: {
                    "change_id"?: string,"created_at"?: string,"id"?: string,"storage_path"?: string,"taken_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "change_photos_change_id_fkey"
      columns: ["change_id"]
isOneToOne: false
      referencedRelation: "changes"
      referencedColumns: ["id"]
    }
                  ]
                },"change_recipients": {
                  Row: {
                    "bounced_at": string | null,"change_id": string,"created_at": string,"delivered_at": string | null,"email": string,"mailgun_message_id": string | null,"opened_at": string | null,"role_at_send": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bounced_at"?: string | null,"change_id": string,"created_at"?: string,"delivered_at"?: string | null,"email": string,"mailgun_message_id"?: string | null,"opened_at"?: string | null,"role_at_send": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "bounced_at"?: string | null,"change_id"?: string,"created_at"?: string,"delivered_at"?: string | null,"email"?: string,"mailgun_message_id"?: string | null,"opened_at"?: string | null,"role_at_send"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "change_recipients_change_id_fkey"
      columns: ["change_id"]
isOneToOne: false
      referencedRelation: "changes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "change_recipients_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"changes": {
                  Row: {
                    "ai_fields": NonNullable<Json>,"amount": number | null,"before_sum": number | null,"created_at": string,"created_by": string | null,"days": number | null,"decided_at": string | null,"decided_by": string | null,"decision_comment": string | null,"decision_via": Database["public"]['Enums']["decision_via"] | null,"description": string,"id": string,"nr": number,"pdf_path": string | null,"pdf_sha256": string | null,"project_id": string,"sent_at": string | null,"sent_by": string | null,"status": Database["public"]['Enums']["change_status"],"title": string,"transcript": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_fields"?: NonNullable<Json>,"amount"?: number | null,"before_sum"?: number | null,"created_at"?: string,"created_by"?: string | null,"days"?: number | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_comment"?: string | null,"decision_via"?: Database["public"]['Enums']["decision_via"] | null,"description"?: string,"id"?: string,"nr"?: number,"pdf_path"?: string | null,"pdf_sha256"?: string | null,"project_id": string,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["change_status"],"title"?: string,"transcript"?: string | null
                  }
                  Update: {
                    "ai_fields"?: NonNullable<Json>,"amount"?: number | null,"before_sum"?: number | null,"created_at"?: string,"created_by"?: string | null,"days"?: number | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_comment"?: string | null,"decision_via"?: Database["public"]['Enums']["decision_via"] | null,"description"?: string,"id"?: string,"nr"?: number,"pdf_path"?: string | null,"pdf_sha256"?: string | null,"project_id"?: string,"sent_at"?: string | null,"sent_by"?: string | null,"status"?: Database["public"]['Enums']["change_status"],"title"?: string,"transcript"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "changes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "changes_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "changes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "changes_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "address": string | null,"billing": Database["public"]['Enums']["company_billing"],"cancelled_at": string | null,"created_at": string,"id": string,"name": string,"orgnr": string | null,"plan": Database["public"]['Enums']["company_plan"],"status": Database["public"]['Enums']["company_status"],"stripe_customer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"billing"?: Database["public"]['Enums']["company_billing"],"cancelled_at"?: string | null,"created_at"?: string,"id"?: string,"name": string,"orgnr"?: string | null,"plan"?: Database["public"]['Enums']["company_plan"],"status"?: Database["public"]['Enums']["company_status"],"stripe_customer_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"billing"?: Database["public"]['Enums']["company_billing"],"cancelled_at"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"orgnr"?: string | null,"plan"?: Database["public"]['Enums']["company_plan"],"status"?: Database["public"]['Enums']["company_status"],"stripe_customer_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"documents": {
                  Row: {
                    "created_at": string,"filename": string,"from_user_id": string | null,"id": string,"mime": string,"project_id": string,"received_at": string,"size": number,"source": Database["public"]['Enums']["document_source"],"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filename": string,"from_user_id"?: string | null,"id"?: string,"mime": string,"project_id": string,"received_at"?: string,"size": number,"source": Database["public"]['Enums']["document_source"],"storage_path": string
                  }
                  Update: {
                    "created_at"?: string,"filename"?: string,"from_user_id"?: string | null,"id"?: string,"mime"?: string,"project_id"?: string,"received_at"?: string,"size"?: number,"source"?: Database["public"]['Enums']["document_source"],"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "actor_user_id": string | null,"at": string,"change_id": string | null,"company_id": string | null,"data": NonNullable<Json>,"id": number,"ip": unknown,"project_id": string | null,"type": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"at"?: string,"change_id"?: string | null,"company_id"?: string | null,"data"?: NonNullable<Json>,"id"?: never,"ip"?: unknown,"project_id"?: string | null,"type": string,"user_agent"?: string | null
                  }
                  Update: {
                    "actor_user_id"?: string | null,"at"?: string,"change_id"?: string | null,"company_id"?: string | null,"data"?: NonNullable<Json>,"id"?: never,"ip"?: unknown,"project_id"?: string | null,"type"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_actor_user_id_fkey"
      columns: ["actor_user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"invite_tokens": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"invited_by": string | null,"project_id": string,"token_hash": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"invited_by"?: string | null,"project_id": string,"token_hash": string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"project_id"?: string,"token_hash"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invite_tokens_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invite_tokens_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invite_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"offline_uploads": {
                  Row: {
                    "change_id": string | null,"client_id": string,"created_at": string,"id": string,"project_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_id"?: string | null,"client_id": string,"created_at"?: string,"id"?: string,"project_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "change_id"?: string | null,"client_id"?: string,"created_at"?: string,"id"?: string,"project_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "offline_uploads_change_id_fkey"
      columns: ["change_id"]
isOneToOne: false
      referencedRelation: "changes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "offline_uploads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "offline_uploads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"project_members": {
                  Row: {
                    "added_at": string,"added_by": string | null,"project_id": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"added_by"?: string | null,"project_id": string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"added_by"?: string | null,"project_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_members_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"project_words": {
                  Row: {
                    "created_at": string,"project_id": string,"word": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"project_id": string,"word": string
                  }
                  Update: {
                    "created_at"?: string,"project_id"?: string,"word"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_words_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "ai_extraction": Json | null,"byggherre": string | null,"code": string,"company_id": string,"contract_sum": number | null,"created_at": string,"created_by": string | null,"id": string,"kontrakt": Database["public"]['Enums']["contract_type"] | null,"name": string,"needs_check": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_extraction"?: Json | null,"byggherre"?: string | null,"code": string,"company_id": string,"contract_sum"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kontrakt"?: Database["public"]['Enums']["contract_type"] | null,"name": string,"needs_check"?: boolean
                  }
                  Update: {
                    "ai_extraction"?: Json | null,"byggherre"?: string | null,"code"?: string,"company_id"?: string,"contract_sum"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kontrakt"?: Database["public"]['Enums']["contract_type"] | null,"name"?: string,"needs_check"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"reply_tokens": {
                  Row: {
                    "change_id": string,"created_at": string,"expires_at": string,"id": string,"token_hash": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_id": string,"created_at"?: string,"expires_at": string,"id"?: string,"token_hash": string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "change_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"token_hash"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reply_tokens_change_id_fkey"
      columns: ["change_id"]
isOneToOne: false
      referencedRelation: "changes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reply_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "active": boolean,"company_id": string | null,"created_at": string,"email": string,"id": string,"is_admin": boolean,"name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"company_id"?: string | null,"created_at"?: string,"email": string,"id": string,"is_admin"?: boolean,"name"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"company_id"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"is_admin"?: boolean,"name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "users_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "can_see_user":
{ Args: { "p_user": string }; Returns: boolean
                           },
"change_is_draft":
{ Args: { "p_change": string }; Returns: boolean
                           },
"change_project":
{ Args: { "p_change": string }; Returns: string
                           },
"create_project":
{ Args: { "p_byggherre"?: string,"p_contract_sum"?: number,"p_kontrakt"?: Database["public"]['Enums']["contract_type"],"p_name": string }; Returns: {
              "ai_extraction": Json | null,
"byggherre": string | null,
"code": string,
"company_id": string,
"contract_sum": number | null,
"created_at": string,
"created_by": string | null,
"id": string,
"kontrakt": Database["public"]['Enums']["contract_type"] | null,
"name": string,
"needs_check": boolean
            }
                          SetofOptions: {
        from: "*"
        to: "projects"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_contract_sum":
{ Args: { "p_project": string }; Returns: number
                           },
"decide_change":
{ Args: { "p_change": string,"p_comment": string,"p_decided_by": string,"p_ip"?: unknown,"p_status": Database["public"]['Enums']["change_status"],"p_user_agent"?: string,"p_via": Database["public"]['Enums']["decision_via"] }; Returns: {
              "ai_fields": NonNullable<Json>,
"amount": number | null,
"before_sum": number | null,
"created_at": string,
"created_by": string | null,
"days": number | null,
"decided_at": string | null,
"decided_by": string | null,
"decision_comment": string | null,
"decision_via": Database["public"]['Enums']["decision_via"] | null,
"description": string,
"id": string,
"nr": number,
"pdf_path": string | null,
"pdf_sha256": string | null,
"project_id": string,
"sent_at": string | null,
"sent_by": string | null,
"status": Database["public"]['Enums']["change_status"],
"title": string,
"transcript": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "changes"
        isOneToOne: true
        isSetofReturn: false
      } },
"is_internal_member":
{ Args: { "p_project": string }; Returns: boolean
                           },
"is_member":
{ Args: { "p_project": string }; Returns: boolean
                           },
"my_company_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"next_project_code":
{ Args: { "p_name": string }; Returns: string
                           },
"project_code_base":
{ Args: { "p_name": string }; Returns: string
                           },
"send_change":
{ Args: { "p_change": string }; Returns: {
              "ai_fields": NonNullable<Json>,
"amount": number | null,
"before_sum": number | null,
"created_at": string,
"created_by": string | null,
"days": number | null,
"decided_at": string | null,
"decided_by": string | null,
"decision_comment": string | null,
"decision_via": Database["public"]['Enums']["decision_via"] | null,
"description": string,
"id": string,
"nr": number,
"pdf_path": string | null,
"pdf_sha256": string | null,
"project_id": string,
"sent_at": string | null,
"sent_by": string | null,
"status": Database["public"]['Enums']["change_status"],
"title": string,
"transcript": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "changes"
        isOneToOne: true
        isSetofReturn: false
      } },
"storage_project_id":
{ Args: { "p_name": string }; Returns: string
                           }
          }
          Enums: {
            "change_status": "utkast"|"sendt"|"godkjent"|"avvist","company_billing": "stripe"|"faktura","company_plan": "standard"|"aar"|"pilot","company_status": "trial"|"active"|"cancelled","contract_type": "NS 8405"|"NS 8406"|"NS 8407"|"NS 8415"|"NS 8416"|"NS 8417"|"Annen","decision_via": "confirm_page"|"email_reply"|"manual","document_source": "email"|"upload","member_role": "approver"|"copy"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "change_status": ["utkast", "sendt", "godkjent", "avvist"],"company_billing": ["stripe", "faktura"],"company_plan": ["standard", "aar", "pilot"],"company_status": ["trial", "active", "cancelled"],"contract_type": ["NS 8405", "NS 8406", "NS 8407", "NS 8415", "NS 8416", "NS 8417", "Annen"],"decision_via": ["confirm_page", "email_reply", "manual"],"document_source": ["email", "upload"],"member_role": ["approver", "copy"]
          }
        }
} as const
