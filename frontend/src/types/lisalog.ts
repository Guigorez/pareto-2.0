export type LisaClass = "fixed" | "variable" | "ignore";

export interface LisaLogLine {
  id: number;
  service_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  suggested_class: LisaClass;
  final_class: LisaClass;
}

export interface LisaLogUploadResponse {
  upload_id: number;
  original_filename: string;
  reference_start?: string | null;
  reference_end?: string | null;
  total_services: number;
  fixed_suggested_total: number;
  variable_suggested_total: number;
  lines: LisaLogLine[];
  created_at: string;
  applied_at?: string | null;
}

export interface LisaLogUploadListItem {
  upload_id: number;
  original_filename: string;
  reference_start?: string | null;
  reference_end?: string | null;
  total_services: number;
  fixed_suggested_total: number;
  variable_suggested_total: number;
  total_lines: number;
  created_at: string;
  applied_at?: string | null;
  status: "parsed" | "applied";
}

export interface LisaLogApplyRequest {
  due_date: string;
  competence_date?: string;
  reference_label?: string;
  beneficiary?: string;
  line_classifications: { line_id: number; final_class: LisaClass }[];
}

export interface LisaLogApplyResponse {
  upload_id: number;
  fixed_total: number;
  variable_total: number;
  postings_created: number[];
  message: string;
}

export interface LisaLogUnitRatesResponse {
  picking_master: number;
  picking_fracionado: number;
  etiqueta: number;
  impressao: number;
  expedicao: number;
}
