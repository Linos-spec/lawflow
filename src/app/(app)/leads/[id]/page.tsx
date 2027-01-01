"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, ArrowLeft, Mail, Phone, UserCheck, Sparkles, DollarSign, FileText } from "lucide-react";
import { toast } from "sonner";
import { CASE_TYPE_LABELS, PRIORITY_LABELS, BILLING_TYPE_LABELS } from "@/lib/constants";
import { ContactNotice } from "@/components/contact-safety";
import { subtypeOf } from "@/lib/family-plan";
import type { ContactInfo } from "@/lib/contact-safety";
import { conflictBadge, STAGES, STAGE_LABELS } from "@/lib/lead-badges";

interface ConflictMatch {
  type: string; id: string; name: string; matchedOn: string; role: string; score: number; reason: string;
}
interface ConflictCheck {
  id: string; status: string; searchedNames: string[]; matches: ConflictMatch[]; matchCount: number; createdAt: string;
}
interface LeadDetail {
  id: string; name: string; email: string | null; phone: string | null; source: string; stage: string;
  caseType: string; description: string | null; adverseParties: string[];
  qualified: boolean | null; qualificationScore: number | null; aiPriority: string | null;
  aiSummary: string | null; aiRiskFlags: string[]; aiNextSteps: string[];
  retainerStructure: string | null; retainerAmountLow: number | null; retainerAmountHigh: number | null; retainerRationale: string | null;
  conflictStatus: string; convertedClientId: string | null; createdAt: string;
  conflictChecks: ConflictCheck[];
  screening: (ConflictCheck & {blocked:boolean;approved:boolean;version:string;last?:{reviewedBy:string;reviewNote:string;createdAt:string;status:string}})|null;
  confirmMatter:boolean; review?:{actorLabel:string;createdAt:string;note:string};
  canReview:boolean; importantDates:string|null; answers:unknown; contactSafety:ContactInfo|null;preferredContactMethod:string|null;convertedCaseId:string|null;
}

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmedLead,setConfirmedLead]=useState("");
  const [reason,setReason]=useState("");
  const [decision,setDecision]=useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/leads/${id}`);
      const json = await res.json();
      if (json.success) setLead(json.data);
      else toast.error("Lead not found");
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const patch = async (body: Record<string, unknown>, msg: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/leads/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error || "Update failed"); return; }
      toast.success(msg);
      await load();
    } finally { setBusy(false); }
  };

  const convert = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/leads/${id}/convert`, { method: "POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({openFamilyMatter:confirmedLead===id}) });
      const json = await res.json();
      if (!res.ok) { toast.error(json.error || "Conversion failed"); await load();return; }
      toast.success("Converted to client");
      router.push(json.data?.matter?.id ? "/cases/"+json.data.matter.id : "/clients/"+json.data.client.id);
    } finally { setBusy(false); }
  };

  const draftEngagementLetter = async () => {
    setBusy(true);
    const t = toast.loading("Drafting engagement letter…");
    try {
      const res = await fetch(`/api/v1/leads/${id}/engagement-letter`, { method: "POST" });
      const json = await res.json();
      toast.dismiss(t);
      if (!res.ok) { toast.error(json.error || "Failed to draft"); return; }
      toast.success("Engagement letter drafted");
      router.push(`/documents/${json.data.documentId}`);
    } finally { setBusy(false); }
  };

  if (loading) return <div style={{ padding: "3rem", textAlign: "center" }}><Loader2 style={{ width: 24, height: 24, animation: "spin 1s linear infinite", color: "var(--gold)" }} /></div>;
  if (!lead) return <div style={{ padding: "2rem" }}>Lead not found. <Link href="/leads" style={{ color: "var(--gold)" }}>Back to leads</Link></div>;

  const screen=lead.screening;
  const cb = conflictBadge(screen?.blocked&&screen.status!=="CLEAR"?screen.status:lead.conflictStatus);
  const latestCheck = screen??lead.conflictChecks?.[0];
  async function review(){
    setBusy(true)
    try{
      const r=await fetch("/api/v1/leads/"+id+"/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision,note:reason,version:screen?.version})})
      if(!r.ok){toast.error((await r.json()).error);await load();return}
      setReason("");setDecision("");await load();toast.success("Conflict decision recorded")
    }finally{setBusy(false)}
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      <Link href="/leads" style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem", color: "var(--text-secondary)", fontSize: "0.875rem", marginBottom: "1rem", textDecoration: "none" }}>
        <ArrowLeft style={{ width: 16, height: 16 }} /> Back to leads
      </Link>

      {/* Header */}
      <div className="record-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem", gap: "1rem", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: "1.75rem", fontWeight: 700, color: "var(--navy)" }}>{lead.name}</h1>
          <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem", flexWrap: "wrap", color: "var(--text-secondary)", fontSize: "0.875rem" }}>
            {lead.email && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Mail style={{ width: 14, height: 14 }} /> {lead.email}</span>}
            {lead.phone && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Phone style={{ width: 14, height: 14 }} /> {lead.phone}</span>}
            <span>{CASE_TYPE_LABELS[lead.caseType] || lead.caseType}</span>
          </div>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.375rem", background: cb.bg, color: cb.text, borderRadius: 999, padding: "0.375rem 0.875rem", fontSize: "0.8125rem", fontWeight: 600 }}>
          <cb.Icon style={{ width: 15, height: 15 }} /> Conflict: {cb.label}
        </span>
      </div>

      {/* Actions */}
      <div className="lf-card" style={{ padding: "1.25rem", marginBottom: "1.5rem", display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <label style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>Stage</label>
          <select className="lf-input" value={lead.stage} disabled={busy || !!lead.convertedClientId} onChange={(e) => patch({ stage: e.target.value }, "Stage updated")} style={{ width: "auto", padding: "0.5rem 0.75rem" }}>
            {STAGES.filter(s=>s!=="CONVERTED"||lead.convertedClientId).map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
          </select>
        </div>
        <div style={{ flex: 1 }} />
        {lead.convertedClientId ? (
          <Link href={"/clients/"+lead.convertedClientId} className="lf-btn" style={{ padding: "0.625rem 1rem", background: "var(--bg-base)", color: "var(--navy)" }}>
            <UserCheck style={{ width: 16, height: 16 }} /> View client
          </Link>
        ) : (
          <button onClick={convert} disabled={busy || screen?.blocked || (lead.confirmMatter && confirmedLead!==id)} className="lf-btn lf-btn-gold" style={{ padding: "0.625rem 1.25rem", opacity: screen?.blocked ? 0.5 : 1 }}
            title={screen?.blocked ? "Resolve the conflict before converting" : ""}>
            <UserCheck style={{ width: 16, height: 16 }} /> Convert to client
          </button>
        )}
      </div>

      <section className="lf-card p-4 mb-4 space-y-2 text-sm">
        <h2 className="font-semibold">{lead.convertedClientId?"Intake summary":"Review before conversion"}</h2>
        <p>{subtypeOf(lead.answers)||CASE_TYPE_LABELS[lead.caseType]} · Opposing parties · {lead.adverseParties.join(", ")||"None listed"}</p>
        <p>Reported dates · {lead.importantDates||"None supplied"}</p>
        <ContactNotice client={{...lead.contactSafety,preferredContactMethod:lead.preferredContactMethod}}/>
        {lead.convertedCaseId&&<Link className="lf-btn lf-btn-outline" href={"/cases/"+lead.convertedCaseId}>View case</Link>}
        {!lead.convertedClientId && lead.caseType==="FAMILY" && (lead.confirmMatter
          ? <label className="block"><input type="checkbox" checked={confirmedLead===id} onChange={e=>setConfirmedLead(e.target.checked?id:"")}/> Open a family matter with starter tasks and queue reported dates for review when converting this lead.</label>
          : <p>Conversion opens a family matter with starter tasks. Reported dates require confirmation before scheduling.</p>)}
        {lead.review&&<p>Last review · {lead.review.actorLabel} · {new Date(lead.review.createdAt).toLocaleString()} · {lead.review.note}</p>}
        {screen?.blocked&&<>
          <strong>Conversion on hold. An administrator or partner must review this lead.</strong>
          {screen.matches.map((m,i)=><p key={i}>{m.type} · {m.name} · {m.role} · {m.reason}</p>)}
          {lead.canReview&&<>
          <label className="block">Review decision<select className="lf-input" value={decision} onChange={e=>setDecision(e.target.value)}><option value="">Select a decision</option>{screen.status!=="CONFLICT"&&<option value="CLEAR">Clear after review</option>}<option value="CONFLICT">Keep on hold</option><option value="WAIVED">Document approved waiver</option></select></label>
          <label className="block">Reason for decision<textarea className="lf-input" maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
          <button className="lf-btn lf-btn-primary" onClick={review} disabled={busy||!decision||reason.trim().length<8}>Record decision</button></>}
        </>}
      </section>
      <div className="module-split">
        {/* AI Qualification */}
        <div className="lf-card" style={{ padding: "1.5rem" }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontFamily: "var(--font-heading)", fontSize: "1.05rem", fontWeight: 700, color: "var(--navy)", marginBottom: "1rem" }}>
            <Sparkles style={{ width: 18, height: 18, color: "var(--gold)" }} /> AI Qualification
          </h3>
          {lead.qualificationScore == null ? (
            <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
              Not yet qualified. (AI qualification runs automatically when an OpenAI key is configured.)
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
              <div style={{ display: "flex", gap: "1.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Score</div>
                  <div style={{ fontSize: "1.75rem", fontWeight: 800, color: lead.qualificationScore >= 70 ? "var(--success, #2e7d5b)" : lead.qualificationScore >= 40 ? "var(--warning, #b7791f)" : "var(--text-secondary)" }}>{lead.qualificationScore}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Priority</div>
                  <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--navy)", marginTop: "0.5rem" }}>{lead.aiPriority ? PRIORITY_LABELS[lead.aiPriority] : "—"}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Qualified</div>
                  <div style={{ fontSize: "1rem", fontWeight: 700, color: lead.qualified ? "var(--success, #2e7d5b)" : "var(--text-secondary)", marginTop: "0.5rem" }}>{lead.qualified ? "Yes" : "No"}</div>
                </div>
              </div>
              {lead.aiSummary && <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>{lead.aiSummary}</p>}
              {lead.aiRiskFlags?.length > 0 && (
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 4 }}>Risk flags</div>
                  <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "0.8125rem", color: "var(--text-secondary)" }}>{lead.aiRiskFlags.map((f, i) => <li key={i}>{f}</li>)}</ul>
                </div>
              )}
              {lead.aiNextSteps?.length > 0 && (
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: 4 }}>Recommended next steps</div>
                  <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "0.8125rem", color: "var(--text-secondary)" }}>{lead.aiNextSteps.map((f, i) => <li key={i}>{f}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Retainer recommendation + engagement letter */}
        <div className="lf-card" style={{ padding: "1.5rem" }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontFamily: "var(--font-heading)", fontSize: "1.05rem", fontWeight: 700, color: "var(--navy)", marginBottom: "1rem" }}>
            <DollarSign style={{ width: 18, height: 18, color: "var(--gold)" }} /> Retainer &amp; Engagement
          </h3>
          {lead.retainerStructure == null ? (
            <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>
              No retainer recommendation yet. (Generated with AI qualification when an OpenAI key is configured.)
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
              <div style={{ display: "flex", gap: "1.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Structure</div>
                  <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--navy)", marginTop: "0.4rem" }}>{BILLING_TYPE_LABELS[lead.retainerStructure] || lead.retainerStructure}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.7rem", textTransform: "uppercase", color: "var(--text-muted)" }}>Suggested retainer</div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--navy)", marginTop: "0.25rem" }}>
                    {lead.retainerAmountLow != null ? `$${lead.retainerAmountLow.toLocaleString()}` : "—"}
                    {lead.retainerAmountHigh != null && lead.retainerAmountHigh !== lead.retainerAmountLow ? `–$${lead.retainerAmountHigh.toLocaleString()}` : ""}
                  </div>
                </div>
              </div>
              {lead.retainerRationale && <p style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>{lead.retainerRationale}</p>}
              <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontStyle: "italic" }}>Advisory only — the attorney sets final fee terms. Confirm the fee structure is permitted for this matter in your jurisdiction (e.g., contingency fees are prohibited in some matter types) before sending.</p>
              <button onClick={draftEngagementLetter} disabled={busy} className="lf-btn lf-btn-outline" style={{ padding: "0.55rem 1rem", alignSelf: "flex-start" }}>
                <FileText style={{ width: 16, height: 16 }} /> Draft engagement letter
              </button>
            </div>
          )}
        </div>

        {/* Conflict check */}
        <div className="lf-card" style={{ padding: "1.5rem" }}>
          <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontFamily: "var(--font-heading)", fontSize: "1.05rem", fontWeight: 700, color: "var(--navy)", marginBottom: "1rem" }}>
            <cb.Icon style={{ width: 18, height: 18, color: cb.text }} /> Conflict Check
          </h3>
          <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.75rem", lineHeight: 1.5 }}>
            Automated screening aid — not a legal conclusion. You remain responsible for clearing conflicts under your professional-responsibility rules (e.g., Rules 1.7/1.9).
          </p>
          {!latestCheck || latestCheck.matchCount === 0 ? (
            <p style={{ color: "var(--success, #2e7d5b)", fontSize: "0.875rem" }}>
              No name matches found. Searched: {latestCheck?.searchedNames.join(", ") || lead.name}.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <p style={{ fontSize: "0.8125rem", color: "var(--text-muted)" }}>
                {latestCheck.matchCount} potential match{latestCheck.matchCount > 1 ? "es" : ""} · {screen?.approved?"Reviewed":"Review matches"}.
              </p>
              {latestCheck.matches.map((m, i) => (
                <div key={i} style={{ border: "1px solid var(--border, #e5e0d5)", borderRadius: "var(--radius-sm, 8px)", padding: "0.75rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span style={{ fontWeight: 600, color: "var(--navy)", fontSize: "0.875rem" }}>{m.name}</span>
                    <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase" }}>{m.type} · {Math.round(m.score * 100)}%</span>
                  </div>
                  <p style={{ fontSize: "0.8125rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>{m.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Original inquiry */}
      {lead.description && (
        <div className="lf-card" style={{ padding: "1.5rem", marginTop: "1.5rem" }}>
          <h3 style={{ fontFamily: "var(--font-heading)", fontSize: "1.05rem", fontWeight: 700, color: "var(--navy)", marginBottom: "0.75rem" }}>Their inquiry</h3>
          <p style={{ fontSize: "0.9375rem", color: "var(--text-secondary)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{lead.description}</p>
          {lead.adverseParties?.length > 0 && (
            <p style={{ fontSize: "0.8125rem", color: "var(--text-muted)", marginTop: "0.75rem" }}>Opposing parties: {lead.adverseParties.join(", ")}</p>
          )}
        </div>
      )}
    </div>
  );
}
