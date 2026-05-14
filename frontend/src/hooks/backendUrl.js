// Resolution order: explicit config > Vite env var > localhost default.
// SDK consumers pass apiBase directly; no global window mutation is needed.

export function backendUrl(apiBase) {
  if (apiBase) return apiBase.replace(/\/$/, "");
  if (typeof import.meta !== "undefined" && import.meta.env?.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL.replace(/\/$/, "");
  }
  return "http://localhost:8000";
}

export function websocketUrl(apiBase, path) {
  const base = backendUrl(apiBase);
  const url = new URL(path, `${base}/`);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
