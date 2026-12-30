export type FormFieldType =
  | "TEXT"
  | "NUMBER"
  | "TEXTAREA"
  | "DATE"
  | "TIME"
  | "YESNO"
  | "SELECT"
  | "RATING"
  | "SIGNATURE"
  | "PHOTO"
  | "TABLE"
  | "DAILY_MATRIX";

export interface FormTableColumn {
  id: string;
  name: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "TIME" | "YESNO" | "SELECT" | string;
  unit?: string | null;
  min_val?: number;
  max_val?: number;
  options?: string[];
}

export interface FormField {
  id: string;
  name: string;
  label: string;
  type: FormFieldType | string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
  min_val?: number;
  max_val?: number;
  unit?: string | null;
  default_value?: any;
  help_text?: string;
  columns?: FormTableColumn[];
}

export interface FormSection {
  id: string;
  title: string;
  record_code?: string | null;
  fields: FormField[];
}

export interface TenantFormSchema {
  sections?: FormSection[];
  fields?: FormField[];
}

export interface TenantFormTemplate {
  template_id: string;
  tenant_id?: string | null;
  module_key: string;
  process_step_code?: string | null;
  form_code: string;
  title: string;
  description?: string | null;
  version: string;
  issue_date?: string | null;
  schema_json: TenantFormSchema;
  bridge_target: string;
  status: string;
  created_by_name?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  submission_count?: number;
}

export interface TenantFormSubmission {
  submission_id: string;
  tenant_id?: string | null;
  template_id: string;
  form_code: string;
  template_title: string;
  template_version: string;
  schema_snapshot_json: TenantFormSchema;
  values_json: Record<string, any>;
  overall_status: string;
  notes?: string | null;
  bridged_record_id?: string | null;
  submitted_by_name?: string | null;
  submitted_at?: string | null;
}

export interface FormTemplateData {
  template_id?: string;
  module: string;
  code: string;
  title: string;
  description?: string;
  version: string;
  fields?: FormField[];
  sections?: FormSection[];
  status: string;
  is_approved?: boolean;
  approved_by_name?: string | null;
  approved_at?: string | null;
  submission_count?: number;
}

export interface WorkflowNodeData {
  id: string;
  type: string;
  label: string;
  role?: string;
  description?: string;
  is_ccp?: boolean;
  step_number?: number;
}

export interface WorkflowEdgeData {
  id: string;
  source: string;
  target: string;
  label?: string;
  condition?: string;
}

export interface WorkflowTemplateData {
  workflow_id?: string;
  module: string;
  code: string;
  title: string;
  description?: string;
  version: string;
  nodes: WorkflowNodeData[];
  edges: WorkflowEdgeData[];
  status: string;
  is_approved?: boolean;
  approved_by_name?: string | null;
  approved_at?: string | null;
  instance_count?: number;
}
