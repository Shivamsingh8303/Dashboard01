// WaterConsumption.jsx
import { useEffect, useState, useCallback, useRef } from "react";

// 1) Same /exec URL jo aapke baaki pages use karte hain
const API_URL = "https://script.googleusercontent.com/a/macros/bhaskarsilkmills.in/echo?user_content_key=AUkAhnRV5MguIxbiwYfp44D0HoHdAQJ2X9NNVciTBDmXaeqdezlN-JPRHmDKYnCBWFSh--1z-XsFtGhV1jCXSdgSCU-By_2P7XXknxFvvGNQVgRAd1slwM4YNTmweSnn2m8Aox-12mPJ8pmwwv-SP5xn_RzolpCAzWILZ71XCEVSt7nH86rCwGedCVPCJAPzcvRN_HSV5Bn2utTc1jVSITZBHlFoEpaWs88PkcgwsTVJMZXAm0ryicy3zIzusM6yuO9qpR0LjftV2RcnzHEt7LY6Fblulto72DKZ3McRw2zi2pN0-8WE5lw&lib=MJQumwLF2hYBT-fIKae-LmNagCCj8MHnP";

// 2) Login ke baad jahan token save kiya ho wahan se padho (neeche Step 3 dekho)
const getToken = () => sessionStorage.getItem("token") || "";

async function callApi(payload) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" }, // preflight/CORS se bachne ke liye
    body: JSON.stringify(payload),
  });
  return res.json();
}f

export default function WaterConsumption() {
  const [data, setData] = useState({ headers: [], rows: [], total: 0, page: 1, pages: 1, options: {}, syncedAt: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [qApplied, setQApplied] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortCol, setSortCol] = useState("");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const reqId = useRef(0);

  // search: 400ms ruk kar apply hota hai
  useEffect(() => {
    const t = setTimeout(() => { setQApplied(q.trim()); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      const res = await callApi({
        action: "getWaterData",
        token: getToken(),
        page, pageSize, q: qApplied,
        filterCol: status ? "Final Status" : "",
        filterVal: status,
        dateFrom, dateTo, sortCol, sortDir,
      });
      if (id !== reqId.current) return; // purana response ignore
      if (!res.ok) {
        throw new Error(res.error === "Unauthorized" ? "Session expired. Please log in again." : res.error || "Request failed");
      }
      setData(res);
    } catch (e) {
      if (id === reqId.current) setError(e.message || "Network error");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [page, pageSize, qApplied, status, dateFrom, dateTo, sortCol, sortDir]);

  useEffect(() => { load(); }, [load]);

  const toggleSort = (h) => {
    if (sortCol === h) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(h); setSortDir("asc"); }
    setPage(1);
  };

  const clearFilters = () => {
    setQ(""); setQApplied(""); setStatus(""); setDateFrom(""); setDateTo("");
    setSortCol(""); setSortDir("asc"); setPage(1);
  };

  const statusOptions = data.options?.["Final Status"] || [];

  return (
    <div className="wc-page">
      <style>{css}</style>

      <div className="wc-top">
        <h2>Water Consumption FMS</h2>
        <div className="wc-sync">
          {data.syncedAt && <span>Last updated: {new Date(data.syncedAt).toLocaleString("en-IN")}</span>}
          <button onClick={load} disabled={loading}>{loading ? "Loading..." : "Refresh"}</button>
        </div>
      </div>

      <div className="wc-filters">
        <input placeholder="Search machine, status, remarks..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All Final Status</option>
          {statusOptions.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label>From <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} /></label>
        <label>To <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} /></label>
        <button onClick={clearFilters}>Clear</button>
      </div>

      {error && <div className="wc-error">{error}</div>}

      <div className="wc-wrap">
        <table className="wc-table">
          <thead>
            <tr>
              <th>Row</th>
              {data.headers.map((h) => (
                <th key={h} onClick={() => toggleSort(h)} title="Click to sort">
                  {h}{sortCol === h ? (sortDir === "asc" ? " ▲" : " ▼") : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.row}>
                <td>{r.row}</td>
                {r.cells.map((c, i) => <td key={i}>{c}</td>)}
              </tr>
            ))}
            {!loading && data.rows.length === 0 && !error && (
              <tr><td colSpan={data.headers.length + 1} className="wc-empty">No records found</td></tr>
            )}
          </tbody>
        </table>
        {loading && <div className="wc-loading">Loading...</div>}
      </div>

      <div className="wc-pager">
        <span>{data.total} records</span>
        <button disabled={loading || data.page <= 1} onClick={() => setPage(data.page - 1)}>Prev</button>
        <span>Page {data.page} of {data.pages}</span>
        <button disabled={loading || data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next</button>
        <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
      </div>
    </div>
  );
}

const css = `
.wc-page{padding:16px;font-family:Arial,sans-serif}
.wc-top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px}
.wc-top h2{margin:0}
.wc-sync{display:flex;align-items:center;gap:10px;font-size:13px;color:#555}
.wc-filters{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;align-items:center}
.wc-filters input,.wc-filters select,.wc-pager select{padding:6px 8px;border:1px solid #bbb;border-radius:4px}
.wc-filters input[placeholder]{min-width:220px}
.wc-page button{padding:6px 12px;border:1px solid #888;border-radius:4px;background:#fff;cursor:pointer}
.wc-page button:disabled{opacity:.5;cursor:default}
.wc-error{background:#fdecea;color:#b71c1c;padding:10px;border-radius:4px;margin-bottom:8px}
.wc-wrap{position:relative;overflow:auto;max-height:70vh;border:1px solid #ddd}
.wc-table{border-collapse:collapse;width:max-content;min-width:100%;font-size:13px}
.wc-table th{position:sticky;top:0;background:#e8e0d8;z-index:2;cursor:pointer;white-space:nowrap;padding:8px 10px;border:1px solid #ccc;text-align:center}
.wc-table td{white-space:nowrap;padding:6px 10px;border:1px solid #eee;text-align:center}
.wc-table tbody tr:nth-child(even){background:#fafafa}
.wc-empty{padding:20px !important;color:#777}
.wc-loading{position:absolute;top:8px;left:50%;transform:translateX(-50%);background:#fff;padding:4px 12px;border:1px solid #ccc;border-radius:12px;z-index:3}
.wc-pager{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}
`;