// In-memory session token storage (never persisted in localStorage/sessionStorage)
let sessionBearerToken: string | null = null;

export function setAuthToken(token: string | null): void {
  sessionBearerToken = token;
}

export function getAuthToken(): string | null {
  return sessionBearerToken;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (sessionBearerToken) {
    headers['Authorization'] = `Bearer ${sessionBearerToken}`;
  }

  const res = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportPrintableHtml(title: string, bodyText: string): void {
  const container = document.getElementById('print-export-area');
  if (container) {
    container.textContent = `${title}\n\n${bodyText}`;
  }
  window.print();
}
