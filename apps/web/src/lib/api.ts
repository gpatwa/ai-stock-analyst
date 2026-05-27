import type {
  AuthResponse,
  Company,
  CreateCompanyInput,
  DocumentRecord,
  DocumentType,
  LoginInput,
  Memo,
  RegisterInput,
  UpdateCompanyInput
} from "@ai-stock-analyst/shared";

const API_BASE = import.meta.env.VITE_API_BASE ?? "/api";
const tokenKey = "ai-stock-analyst.accessToken";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export function getAccessToken() {
  return localStorage.getItem(tokenKey);
}

export function setAccessToken(token: string | null) {
  if (token) localStorage.setItem(tokenKey, token);
  else localStorage.removeItem(tokenKey);
}

async function request<T>(path: string, options: RequestInit & { auth?: boolean; retry?: boolean } = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set("content-type", "application/json");

  if (options.auth !== false) {
    const token = getAccessToken();
    if (token) headers.set("authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include"
  });

  if (response.status === 401 && options.auth !== false && options.retry !== false) {
    const refreshed = await refresh();
    if (refreshed) return request<T>(path, { ...options, retry: false });
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, payload?.message ?? "Request failed");
  }

  const contentType = response.headers.get("content-type");
  if (contentType?.includes("application/json")) return response.json() as Promise<T>;
  return response.text() as Promise<T>;
}

async function refresh() {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    credentials: "include"
  });

  if (!response.ok) {
    setAccessToken(null);
    return false;
  }

  const payload = (await response.json()) as AuthResponse;
  setAccessToken(payload.accessToken);
  return true;
}

export const api = {
  async register(input: RegisterInput) {
    const response = await request<AuthResponse>("/auth/register", {
      method: "POST",
      auth: false,
      body: JSON.stringify(input)
    });
    setAccessToken(response.accessToken);
    return response;
  },
  async login(input: LoginInput) {
    const response = await request<AuthResponse>("/auth/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify(input)
    });
    setAccessToken(response.accessToken);
    return response;
  },
  async logout() {
    await request<{ ok: true }>("/auth/logout", { method: "POST" });
    setAccessToken(null);
  },
  me() {
    return request<{ user: { id: string; email: string } }>("/auth/me");
  },
  companies() {
    return request<Company[]>("/companies");
  },
  company(companyId: string) {
    return request<Company>(`/companies/${companyId}`);
  },
  createCompany(input: CreateCompanyInput) {
    return request<Company>("/companies", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },
  updateCompany(companyId: string, input: UpdateCompanyInput) {
    return request<Company>(`/companies/${companyId}`, {
      method: "PUT",
      body: JSON.stringify(input)
    });
  },
  deleteCompany(companyId: string) {
    return request<{ ok: true }>(`/companies/${companyId}`, { method: "DELETE" });
  },
  documents(companyId: string) {
    return request<DocumentRecord[]>(`/companies/${companyId}/documents`);
  },
  uploadDocument(companyId: string, input: { file: File; type: DocumentType }) {
    const form = new FormData();
    form.append("type", input.type);
    form.append("file", input.file);
    return request<DocumentRecord>(`/companies/${companyId}/documents`, {
      method: "POST",
      body: form
    });
  },
  indexDocument(documentId: string) {
    return request<DocumentRecord>(`/documents/${documentId}/index`, { method: "POST" });
  },
  runBull(companyId: string) {
    return request<Memo>("/run/bull", {
      method: "POST",
      body: JSON.stringify({ companyId })
    });
  },
  runBear(companyId: string) {
    return request<Memo>("/run/bear", {
      method: "POST",
      body: JSON.stringify({ companyId })
    });
  },
  runQuarterly(input: { companyId: string; quarter: string; documentId?: string }) {
    return request<Memo>("/run/quarterly", {
      method: "POST",
      body: JSON.stringify(input)
    });
  },
  memos(companyId: string) {
    return request<Memo[]>(`/companies/${companyId}/memos`);
  },
  memoMarkdown(memoId: string) {
    return request<string>(`/memos/${memoId}/markdown`);
  },
  downloadMarkdown(filename: string, markdown: string) {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
};
