"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Users, Edit3, Loader2 } from "lucide-react";
import { useRecordList } from "@/components/layout/record-list";
import { CLIENT_TYPE_LABELS } from "@/lib/constants";

interface ClientRecord {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  clientType: string;
  company: string | null;
  _count: { cases: number; billingRecords: number };
}

const clientTypeBadgeStyles: Record<string, { bg: string; text: string }> = {
  INDIVIDUAL: { bg: "var(--info-bg)", text: "var(--info)" },
  BUSINESS_ENTITY: { bg: "var(--warning-bg)", text: "var(--warning)" },
  GOVERNMENT: { bg: "rgba(15,27,51,0.06)", text: "var(--navy)" },
};

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function ClientsPage() {
  const router = useRouter();
  const {
    rows: filtered,
    loading,
    query,
    filter,
    tools,
    error,
  } = useRecordList<ClientRecord>("clients");
  const search = query || filter;
  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="lf-page-header -mx-6 -mt-6 mb-6 px-6">
        <div className="flex items-end justify-between">
          <div>
            <h1
              className="text-2xl font-bold"
              style={{
                fontFamily: "var(--font-heading)",
                color: "var(--navy)",
              }}
            >
              Clients
            </h1>
            <p
              className="mt-0.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Manage your client directory
            </p>
          </div>
          <Link href="/clients/new" className="lf-btn lf-btn-primary">
            <Plus style={{ width: 16, height: 16 }} />
            New Client
          </Link>
        </div>
      </div>

      {tools(
        "Client type",
        "Search by name, email or company",
        CLIENT_TYPE_LABELS,
      )}
      {/* Loading state */}
      {error ??
        (loading ? (
          <div className="lf-card">
            <div className="lf-empty">
              <Loader2
                className="lf-empty-icon animate-spin"
                style={{ width: 36, height: 36, color: "var(--navy)" }}
              />
              <p className="lf-empty-title">Loading clients...</p>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="lf-card">
            <div className="lf-empty">
              <Users className="lf-empty-icon" />
              <p className="lf-empty-title">No clients found</p>
              <p className="lf-empty-desc">
                {search
                  ? "Try adjusting your search."
                  : "Get started by adding your first client."}
              </p>
              {!search && (
                <Link href="/clients/new" className="lf-btn lf-btn-gold">
                  <Plus style={{ width: 16, height: 16 }} />
                  Add First Client
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="lf-card" style={{ padding: 0, overflowX: "auto" }}>
            <table className="lf-table record-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Type</th>
                  <th>Cases</th>
                  <th style={{ width: 48 }} />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const ts =
                    clientTypeBadgeStyles[c.clientType] ||
                    clientTypeBadgeStyles.INDIVIDUAL;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => router.push(`/clients/${c.id}`)}
                      style={{ cursor: "pointer" }}
                    >
                      <td data-label="Client">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white flex-shrink-0"
                            style={{ background: "var(--navy)" }}
                          >
                            {getInitials(c.name)}
                          </div>
                          <div>
                            <p
                              className="font-semibold text-sm"
                              style={{ color: "var(--navy)" }}
                            >
                              <Link
                                href={`/clients/${c.id}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {c.name}
                              </Link>
                            </p>
                            {c.company && (
                              <p
                                className="text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {c.company}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td data-label="Email">
                        <span
                          className="text-sm"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {c.email || "\u2014"}
                        </span>
                      </td>
                      <td data-label="Phone">
                        <span
                          className="text-sm"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {c.phone || "\u2014"}
                        </span>
                      </td>
                      <td data-label="Type">
                        <span
                          className="lf-badge"
                          style={{ background: ts.bg, color: ts.text }}
                        >
                          {CLIENT_TYPE_LABELS[c.clientType] || c.clientType}
                        </span>
                      </td>
                      <td data-label="Cases">
                        <span
                          className="text-sm"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {c._count.cases}
                        </span>
                      </td>
                      <td data-label="">
                        <Link
                          onClick={(e) => e.stopPropagation()}
                          href={`/clients/${c.id}/edit`}
                          aria-label={`Edit ${c.name}`}
                        >
                          <Edit3 size={16} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  );
}
