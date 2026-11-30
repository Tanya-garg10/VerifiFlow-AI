export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ExtractedField {
  id: number;
  document_id: number;
  field_name: string;
  field_value: string;
  normalized_value: string;
  confidence: number;
  source_page: number;
  evidence_snippet: string;
}

export interface DocumentPage {
  page: number;
  text: string;
  method: string;
}

export interface DocumentItem {
  id: number;
  user_id: number;
  filename: string;
  mime_type: string;
  file_size: number;
  doc_type: string;
  is_synthetic: boolean;
  page_count: number;
  extraction_method: string;
  raw_text: string;
  pages: DocumentPage[];
  status: string;
  created_at: string;
  extracted_fields: ExtractedField[];
}

export interface FindingItem {
  id: number;
  job_id: number;
  category: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  source_origin: "deterministic_rule" | "adaption_ai";
  title: string;
  description: string;
  explanation: string;
  recommendation: string;
  document_id: number | null;
  document_name: string;
  page_number: number;
  evidence_quote: string;
  expected_value: string | null;
  actual_value: string | null;
  created_at: string;
}

export interface StageOutputs {
  stage_1_understanding: {
    documents_analyzed: number;
    fields_extracted: number;
    missing_fields: Array<{ document_name: string; missing: string[]; page: number }>;
    adaption_augmentation?: string | null;
  };
  stage_2_consistency: {
    deterministic_checks_run: number;
    discrepancies_found: number;
    amount_variance?: {
      expected: string;
      actual: string;
      difference: string;
      percent_diff: string;
    } | null;
  };
  stage_3_anomaly_analysis: {
    adaption_inference_executed: boolean;
    adaption_model?: string | null;
    adaption_error?: string | null;
    analysis_summary: string;
  };
  stage_4_report_generation: {
    verdict: string;
    risk_level: string;
    recommendations: string[];
    report_id?: number | null;
  };
}

export interface VerificationJob {
  id: number;
  user_id: number;
  title: string;
  mode: "single_document" | "cross_document";
  status: string;
  overall_verdict: "PASS" | "FLAGGED" | "DISCREPANCY" | "CRITICAL" | "PENDING";
  risk_level: "low" | "medium" | "high" | "critical";
  summary: string;
  document_ids: number[];
  documents?: DocumentItem[];
  stage_outputs: StageOutputs;
  adaption_used: boolean;
  adaption_model: string | null;
  review_status: "pending_review" | "approved" | "rejected" | "escalated";
  review_notes: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  completed_at: string | null;
  findings: FindingItem[];
  report_id: number | null;
}

export interface ReportItem {
  id: number;
  job_id: number;
  job_title: string;
  overall_verdict: string;
  filename: string;
  created_at: string;
}

export interface AdaptionDatasetJob {
  id: number;
  dataset_id: string | null;
  dataset_name: string;
  ingestion_status: string;
  processing_status: string;
  row_count: number | null;
  column_mapping: Record<string, string>;
  job_specification: Record<string, unknown>;
  estimated_minutes: number | null;
  estimated_credits: number | null;
  evaluation_summary: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface AdaptionOverview {
  api_key_configured: boolean;
  sdk_installed: boolean;
  sdk_version: string | null;
  inference_model: string;
  training_csv_exists: boolean;
  training_csv_rows: number;
  last_successful_operation: string | null;
  latest_job: AdaptionDatasetJob | null;
  history: AdaptionDatasetJob[];
}

export interface DashboardStats {
  total_documents: number;
  total_verifications: number;
  discrepancies_detected: number;
  pending_reviews: number;
  pass_rate_percent: number;
  adaption_connected: boolean;
  adaption_dataset_status: string;
  recent_jobs: VerificationJob[];
  findings_by_category: Array<{ category: string; count: number }>;
  verdicts_breakdown: Array<{ verdict: string; count: number }>;
}
