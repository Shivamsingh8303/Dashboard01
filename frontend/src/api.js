import axios from "axios";
import { useEffect, useState } from "react";
const api = axios.create({ baseURL: "/api/water" });
api.interceptors.request.use((c) => { const t = localStorage.getItem("token"); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
export default api;

// fetch + auto refresh every 5 min
export function useGet(url, params = {}) {
  const [state, set] = useState({ data: null, loading: true, error: null });
  const key = url + JSON.stringify(params);
  useEffect(() => {
    let alive = true;
    const run = () => api.get(url, { params }).then((r) => alive && set({ data: r.data, loading: false, error: null }))
      .catch((e) => alive && set({ data: null, loading: false, error: e.response?.data?.error || e.message }));
    set((s) => ({ ...s, loading: true })); run();
    const t = setInterval(run, 300000);
    return () => { alive = false; clearInterval(t); };
  }, [key]);
  return state;
}
export function useMedia(q = "(max-width: 767px)") {
  const [m, set] = useState(window.matchMedia(q).matches);
  useEffect(() => { const l = window.matchMedia(q); const f = () => set(l.matches); l.addEventListener("change", f); return () => l.removeEventListener("change", f); }, [q]);
  return m;
}
