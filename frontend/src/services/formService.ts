import api, { cachedGet } from "@/lib/api";
import type {
  TenantFormSchema,
  TenantFormSubmission,
  TenantFormTemplate,
} from "@/components/builder/types";

export const formService = {
  listTemplates(params?: {
    module_key?: string;
    process_step_code?: string;
    status_filter?: string;
    q?: string;
    forceRefresh?: boolean;
  }): Promise<TenantFormTemplate[]> {
    const { forceRefresh, ...query } = params || {};
    return cachedGet<TenantFormTemplate[]>("/forms/templates", query, {
      forceRefresh,
    });
  },

  async createTemplate(payload: {
    module_key: string;
    process_step_code?: string | null;
    form_code: string;
    title: string;
    description?: string | null;
    version?: string;
    issue_date?: string | null;
    schema_json: TenantFormSchema;
    bridge_target?: string;
    status?: string;
  }): Promise<TenantFormTemplate> {
    const res = await api.post<TenantFormTemplate>("/forms/templates", payload);
    return res.data;
  },

  async updateTemplate(
    templateId: string,
    payload: Partial<{
      module_key: string;
      process_step_code: string | null;
      form_code: string;
      title: string;
      description: string | null;
      version: string;
      issue_date: string | null;
      schema_json: TenantFormSchema;
      bridge_target: string;
      status: string;
    }>,
  ): Promise<TenantFormTemplate> {
    const res = await api.put<TenantFormTemplate>(
      `/forms/templates/${templateId}`,
      payload,
    );
    return res.data;
  },

  async duplicateTemplate(templateId: string): Promise<TenantFormTemplate> {
    const res = await api.post<TenantFormTemplate>(
      `/forms/templates/${templateId}/duplicate`,
    );
    return res.data;
  },

  async deleteTemplate(templateId: string): Promise<void> {
    await api.delete(`/forms/templates/${templateId}`);
  },

  listSubmissions(params?: {
    template_id?: string;
    module_key?: string;
    status_filter?: string;
    forceRefresh?: boolean;
  }): Promise<TenantFormSubmission[]> {
    const { forceRefresh, ...query } = params || {};
    return cachedGet<TenantFormSubmission[]>("/forms/submissions", query, {
      forceRefresh,
    });
  },

  async submitRecord(payload: {
    template_id: string;
    values_json: Record<string, any>;
    overall_status?: string;
    notes?: string;
  }): Promise<TenantFormSubmission> {
    const res = await api.post<TenantFormSubmission>("/forms/submissions", payload);
    return res.data;
  },

  async deleteSubmission(submissionId: string): Promise<void> {
    await api.delete(`/forms/submissions/${submissionId}`);
  },

  async seedEnterpriseForms(): Promise<{ status: string; imported: Record<string, number> }> {
    const res = await api.post("/forms/seed-enterprise-forms");
    return res.data;
  },
};
