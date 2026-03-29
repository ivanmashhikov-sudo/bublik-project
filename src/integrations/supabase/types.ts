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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      courier_assignments: {
        Row: {
          assigned_at: string
          courier_id: string
          delivered_at: string | null
          id: string
          order_id: string
          picked_up_at: string | null
          status: string
        }
        Insert: {
          assigned_at?: string
          courier_id: string
          delivered_at?: string | null
          id?: string
          order_id: string
          picked_up_at?: string | null
          status?: string
        }
        Update: {
          assigned_at?: string
          courier_id?: string
          delivered_at?: string | null
          id?: string
          order_id?: string
          picked_up_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "courier_assignments_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courier_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      couriers: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          location_id: string | null
          name: string
          phone: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          name: string
          phone: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          name?: string
          phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "couriers_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_zones: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          keywords: string[]
          location_id: string
          polygon: Json | null
          sort_order: number
          zone_name: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          keywords?: string[]
          location_id: string
          polygon?: Json | null
          sort_order?: number
          zone_name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          keywords?: string[]
          location_id?: string
          polygon?: Json | null
          sort_order?: number
          zone_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_zones_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      idempotency_keys: {
        Row: {
          created_at: string
          key: string
          order_id: string | null
          status: string
        }
        Insert: {
          created_at?: string
          key: string
          order_id?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          key?: string
          order_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "idempotency_keys_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          accepts_pizza: boolean | null
          address: string
          created_at: string
          id: string
          is_open: boolean
          min_order_amount: number
          name: string
          short_name: string
          sort_order: number
        }
        Insert: {
          accepts_pizza?: boolean | null
          address: string
          created_at?: string
          id?: string
          is_open?: boolean
          min_order_amount?: number
          name: string
          short_name: string
          sort_order?: number
        }
        Update: {
          accepts_pizza?: boolean | null
          address?: string
          created_at?: string
          id?: string
          is_open?: boolean
          min_order_amount?: number
          name?: string
          short_name?: string
          sort_order?: number
        }
        Relationships: []
      }
      menu_item_availability: {
        Row: {
          id: string
          is_available: boolean
          location_id: string
          menu_item_id: string
        }
        Insert: {
          id?: string
          is_available?: boolean
          location_id: string
          menu_item_id: string
        }
        Update: {
          id?: string
          is_available?: boolean
          location_id?: string
          menu_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_availability_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_availability_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          badges: string[]
          category_id: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_stopped: boolean
          is_visible: boolean
          name: string
          price: number
          sort_order: number
          tags: string[] | null
          weight: string | null
        }
        Insert: {
          badges?: string[]
          category_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_stopped?: boolean
          is_visible?: boolean
          name: string
          price: number
          sort_order?: number
          tags?: string[] | null
          weight?: string | null
        }
        Update: {
          badges?: string[]
          category_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_stopped?: boolean
          is_visible?: boolean
          name?: string
          price?: number
          sort_order?: number
          tags?: string[] | null
          weight?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      modifier_groups: {
        Row: {
          id: string
          is_required: boolean
          menu_item_id: string
          name: string
          sort_order: number
          type: string
        }
        Insert: {
          id?: string
          is_required?: boolean
          menu_item_id: string
          name: string
          sort_order?: number
          type?: string
        }
        Update: {
          id?: string
          is_required?: boolean
          menu_item_id?: string
          name?: string
          sort_order?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "modifier_groups_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      modifier_options: {
        Row: {
          group_id: string
          id: string
          is_default: boolean
          name: string
          price_adjustment: number
          sort_order: number
        }
        Insert: {
          group_id: string
          id?: string
          is_default?: boolean
          name: string
          price_adjustment?: number
          sort_order?: number
        }
        Update: {
          group_id?: string
          id?: string
          is_default?: boolean
          name?: string
          price_adjustment?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "modifier_options_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "modifier_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          item_name: string
          item_price: number
          menu_item_id: string
          modifiers: Json | null
          order_id: string
          quantity: number
        }
        Insert: {
          id?: string
          item_name: string
          item_price: number
          menu_item_id: string
          modifiers?: Json | null
          order_id: string
          quantity?: number
        }
        Update: {
          id?: string
          item_name?: string
          item_price?: number
          menu_item_id?: string
          modifiers?: Json | null
          order_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_apartment: string | null
          address_floor: string | null
          address_house: string | null
          address_intercom: string | null
          address_street: string | null
          assigned_location_id: string | null
          comment: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_fee: number
          delivery_time: string | null
          delivery_type: string
          discount_amount: number
          id: string
          order_number: number
          payment_id: string | null
          payment_method: string
          payment_status: string | null
          pickup_location_id: string | null
          pickup_point: string | null
          promo_code: string | null
          status: string
          total_amount: number
        }
        Insert: {
          address_apartment?: string | null
          address_floor?: string | null
          address_house?: string | null
          address_intercom?: string | null
          address_street?: string | null
          assigned_location_id?: string | null
          comment?: string | null
          created_at?: string
          customer_name: string
          customer_phone: string
          delivery_fee?: number
          delivery_time?: string | null
          delivery_type?: string
          discount_amount?: number
          id?: string
          order_number?: number
          payment_id?: string | null
          payment_method?: string
          payment_status?: string | null
          pickup_location_id?: string | null
          pickup_point?: string | null
          promo_code?: string | null
          status?: string
          total_amount?: number
        }
        Update: {
          address_apartment?: string | null
          address_floor?: string | null
          address_house?: string | null
          address_intercom?: string | null
          address_street?: string | null
          assigned_location_id?: string | null
          comment?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          delivery_fee?: number
          delivery_time?: string | null
          delivery_type?: string
          discount_amount?: number
          id?: string
          order_number?: number
          payment_id?: string | null
          payment_method?: string
          payment_status?: string | null
          pickup_location_id?: string | null
          pickup_point?: string | null
          promo_code?: string | null
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_assigned_location_id_fkey"
            columns: ["assigned_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      otp_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          phone: string
        }
        Insert: {
          code: string
          created_at?: string
          expires_at?: string
          phone: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          phone?: string
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_uses: number | null
          min_order_amount: number
          used_count: number
        }
        Insert: {
          code: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_amount?: number
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_amount?: number
          used_count?: number
        }
        Relationships: []
      }
      settings: {
        Row: {
          city_delivery_fee: number
          free_delivery_threshold: number
          id: string
          min_order_amount: number
          suburb_delivery_fee: number
          updated_at: string
        }
        Insert: {
          city_delivery_fee?: number
          free_delivery_threshold?: number
          id?: string
          min_order_amount?: number
          suburb_delivery_fee?: number
          updated_at?: string
        }
        Update: {
          city_delivery_fee?: number
          free_delivery_threshold?: number
          id?: string
          min_order_amount?: number
          suburb_delivery_fee?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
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
      is_admin: { Args: never; Returns: boolean }
      lookup_orders_by_phone: {
        Args: { _phone: string }
        Returns: {
          address_apartment: string | null
          address_floor: string | null
          address_house: string | null
          address_intercom: string | null
          address_street: string | null
          assigned_location_id: string | null
          comment: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          delivery_fee: number
          delivery_time: string | null
          delivery_type: string
          discount_amount: number
          id: string
          order_number: number
          payment_id: string | null
          payment_method: string
          payment_status: string | null
          pickup_location_id: string | null
          pickup_point: string | null
          promo_code: string | null
          status: string
          total_amount: number
        }[]
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      use_promo_code: { Args: { _code: string }; Returns: undefined }
      validate_promo_code: {
        Args: { _code: string; _order_amount: number }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin"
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
      app_role: ["admin"],
    },
  },
} as const
