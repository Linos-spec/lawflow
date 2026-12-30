"use client";

import { AiChatWrapper } from "@/components/ai/chat-wrapper";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Building2,
  Search,
  X,
  ArrowUpRight,
  CalendarClock,
} from "lucide-react";
import { useFirm } from "@/components/providers/firm-provider";

const sources = [
  ["Cases", "cases", "search"],
  ["Clients", "clients", "search"],
  ["Documents", "documents", "q"],
];
type Result = {
  id: string;
  title?: string;
  name?: string;
  caseNumber?: string;
};

export function WorkspaceBar() {
  const { firm } = useFirm();
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    { label: string; path: string; rows: Result[] }[]
  >([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    dialog.current?.close();
    function open(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        dialog.current?.showModal();
      }
    }
    window.addEventListener("keydown", open);
    return () => window.removeEventListener("keydown", open);
  }, [path]);
  useEffect(() => {
    setResults([]);
    const q = query.trim();
    if (!q) {
      setMessage("");
      return;
    }
    setMessage("Searching…");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const groups = await Promise.all(
        sources.map(async ([label, path, key]) => {
          try {
            const response = await fetch(
              "/api/v1/" +
                path +
                "?" +
                new URLSearchParams({ [key]: q, limit: "5" }),
              { signal: controller.signal },
            );
            const json = await response.json();
            if (!response.ok || !json.success) throw Error();
            return { label, path, rows: (json.data as Result[]).slice(0, 5) };
          } catch {
            return { label, path, rows: [], failed: true };
          }
        }),
      );
      if (!controller.signal.aborted) {
        setResults(groups);
        setMessage(
          groups.some((g) => g.failed)
            ? "Some results are unavailable."
            : groups.some((g) => g.rows.length)
              ? ""
              : "No results found.",
        );
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return (
    <header className="work-bar">
      <div className="firm-name">
        <Building2 size={17} />
        <span className="truncate">{firm?.name || "Workspace"}</span>
      </div>
      <button
        className="search-trigger"
        aria-label="Search workspace"
        onClick={() => dialog.current?.showModal()}
      >
        <Search size={17} />
        <span>Search cases, clients, documents</span>
        <kbd>⌘ K</kbd>
      </button>
      <Link
        href="/deadlines"
        aria-label="View deadlines"
        title="View deadlines"
      >
        <CalendarClock size={19} />
      </Link>
      <AiChatWrapper />
      <dialog
        ref={dialog}
        aria-label="Workspace search"
        onClose={() => setQuery("")}
      >
        <div className="search-line">
          <Search size={19} />
          <input
            autoFocus
            aria-label="Search workspace records"
            placeholder="Search cases, clients, documents"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            aria-label="Close search"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <div className="search-results">
          <p role="status">
            {message ||
              (!query.trim() && "Enter a title, case number or client name.")}
          </p>
          {results
            .filter((g) => g.rows.length)
            .map((g) => (
              <section key={g.path}>
                <h2>{g.label}</h2>
                {g.rows.map((row) => (
                  <Link
                    key={row.id}
                    href={`/${g.path}/${row.id}`}
                    onClick={() => dialog.current?.close()}
                  >
                    <span>
                      {row.title || row.name} {row.caseNumber}
                    </span>
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
              </section>
            ))}
        </div>
      </dialog>
    </header>
  );
}
