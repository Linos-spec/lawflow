"use client";

import { useEffect, useState } from "react";
import { workspaceDay } from "@/lib/workspace-date";
import { Search } from "lucide-react";

const pageSize = 25;
export function useRecordList<T>(
  collection: "clients" | "billing" | "deadlines",
) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
      search: query.trim(),
      [collection === "billing"
        ? "paymentStatus"
        : collection === "deadlines"
          ? "status"
          : "clientType"]: filter,
    });
    if (collection !== "clients") params.set("day", workspaceDay());
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch("/api/v1/" + collection + "?" + params, {
            signal: controller.signal,
          });
          const json = await res.json();
          if (!res.ok || !json.success) throw Error();
          if (controller.signal.aborted) return;
          setRows(json.data);
          setTotal(json.pagination.total);
          setFailed(false);
        } catch {
          if (!controller.signal.aborted) setFailed(true);
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, filter, query, collection, retry]);
  function tools(
    label: string,
    placeholder: string,
    options: Record<string, string>,
  ) {
    return (
      <>
        <div className="module-tools">
          <div className="lf-search">
            <Search size={16} />
            <input
              aria-label={"Search " + collection}
              placeholder={placeholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div role="group" aria-label={label} className="module-filters">
            {Object.entries({ "": "All", ...options }).map(([key, value]) => (
              <button
                key={key}
                className={
                  "lf-pill " + (filter === key ? "lf-pill-active" : "")
                }
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  setPage(1);
                }}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        {!loading && !failed && (
          <div className="module-pager">
            <span role="status">
              {total > 1 &&
                (page - 1) * pageSize +
                  1 +
                  "–" +
                  Math.min(page * pageSize, total) +
                  " of "}
              {total}{" "}
              {(collection === "billing" ? "invoices" : collection).replace(
                /s$/,
                total === 1 ? "" : "s",
              )}
            </span>
            {total > pageSize && (
              <>
                <button
                  className="lf-btn lf-btn-outline"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <button
                  className="lf-btn lf-btn-outline"
                  disabled={page * pageSize >= total}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </>
            )}
          </div>
        )}
      </>
    );
  }
  const error = failed ? (
    <div role="alert" className="lf-card">
      Records unavailable.{" "}
      <button
        className="lf-btn lf-btn-outline"
        onClick={() => setRetry(retry + 1)}
      >
        Retry
      </button>
    </div>
  ) : null;
  return { rows, loading, query, filter, tools, error };
}
