import type {
  AdaptionDatasetJob,
  AdaptionOverview,
  AuthResponse,
  DashboardStats,
  DocumentItem,
  ReportItem,
  User,
  VerificationJob,
} from "@/src/types/api";

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authToken) {
    headers.set("Authorization", `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (typeof err?.detail === "string") {
        message = err.detail;
      } else if (err?.detail?.message) {
        message = err.detail.message;
      } else if (err?.message) {
        message = err.message;
      }
    } catch {
      const text = await res.text().catch(() => "");
      if (text) message = text;
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  // Auth
  register: (payload: { email: string; full_name: string; password: string; role?: string }) =>
    apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  demoLogin: () =>
    apiRequest<AuthResponse>("/api/auth/demo", {
      method: "POST",
    }),

  me: () => apiRequest<User>("/api/auth/me"),

  // Dashboard
  getDashboardStats: () => apiRequest<DashboardStats>("/api/dashboard/stats"),

  // Documents
  listDocuments: () => apiRequest<DocumentItem[]>("/api/documents"),

  getDocument: (id: number) => apiRequest<DocumentItem>(`/api/documents/${id}`),

  uploadDocument: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<DocumentItem>("/api/documents/upload", {
      method: "POST",
      body: formData,
    });
  },

  extractDocument: (id: number) =>
    apiRequest<DocumentItem>(`/api/documents/${id}/extract`, {
      method: "POST",
    }),

  deleteDocument: (id: number) =>
    apiRequest<{ deleted: boolean }>(`/api/documents/${id}`, {
      method: "DELETE",
    }),

  loadDemoDocuments: () =>
    apiRequest<{ documents: DocumentItem[]; job: VerificationJob }>("/api/demo/run", {
      method: "POST",
    }),

  // Verification & Comparison
  listVerificationJobs: () => apiRequest<VerificationJob[]>("/api/verifications"),

  getVerificationJob: (id: number) => apiRequest<VerificationJob>(`/api/verifications/${id}`),

  runVerification: (payload: {
    title: string;
    document_ids: number[];
    mode: "single_document" | "cross_document";
  }) =>
    apiRequest<VerificationJob>("/api/verifications/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateReview: (
    jobId: number,
    payload: {
      review_status: "pending_review" | "approved" | "rejected" | "escalated";
      review_notes: string;
    }
  ) =>
    apiRequest<VerificationJob>(`/api/verifications/${jobId}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Reports
  listReports: () => apiRequest<ReportItem[]>("/api/reports"),

  downloadReport: async (reportId: number, filename: string) => {
    const headers = new Headers();
    if (authToken) {
      headers.set("Authorization", `Bearer ${authToken}`);
    }
    const res = await fetch(`/api/reports/${reportId}/download`, { headers });
    if (!res.ok) {
      throw new Error(`Failed to download report (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Adaption AI
  getAdaptionOverview: () => apiRequest<AdaptionOverview>("/api/adaption/overview"),

  optimizeAdaption: (payload?: { max_rows?: number; wait_for_completion?: boolean }) =>
    apiRequest<AdaptionDatasetJob>("/api/adaption/optimize", {
      method: "POST",
      body: JSON.stringify(payload || { max_rows: 20, wait_for_completion: true }),
    }),

  getAdaptionStatus: (datasetId: string) =>
    apiRequest<AdaptionDatasetJob>(`/api/adaption/status/${encodeURIComponent(datasetId)}`),
};
