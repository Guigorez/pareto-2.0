import { useMutation } from "@tanstack/react-query"
import api from "@/services/api"

export interface ShippingQuoteRequest {
  product_sku?: string | null
  dest_cep: string
  weight_kg?: number | null
  height_cm?: number | null
  width_cm?: number | null
  length_cm?: number | null
  quantity: number
  declared_value?: number | null
}

export interface ShippingServiceOption {
  service_code: "PAC" | "SEDEX" | string
  service_name: string
  price: number
  delivery_days: number
  is_best_price: boolean
  is_fastest: boolean
  description?: string | null
}

export interface ShippingQuoteResponse {
  origin_cep: string
  origin_city: string
  origin_uf: string
  destination_cep: string
  destination_city?: string | null
  destination_uf: string
  destination_zone: string
  physical_weight_kg: number
  cubic_weight_kg: number
  billed_weight_kg: number
  dimensions_cm: {
    length: number
    width: number
    height: number
  }
  quantity: number
  options: ShippingServiceOption[]
  source: string
}

export function useCalculateShipping() {
  return useMutation<ShippingQuoteResponse, Error, ShippingQuoteRequest>({
    mutationFn: async (payload) => {
      const response = await api.post<ShippingQuoteResponse>("/shipping/calculate", payload)
      return response.data
    },
  })
}
