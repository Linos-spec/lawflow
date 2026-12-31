"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useFirm } from "@/components/providers/firm-provider";
import { DeliveryConnectionCard } from "@/components/delivery/delivery-connection-card";
import { InvoiceCopyFields } from "@/components/invoice-copy-fields";
import { InvoicePreview } from "@/components/settings/invoice-preview";
import { AuditLogViewer } from "@/components/settings/audit-log-viewer";
import { TeamRoles } from "@/components/settings/team-roles";
import { BillingPanel } from "@/components/settings/billing-panel";
import { TwoFactorCard } from "@/components/settings/two-factor";
import { DataAccountCard } from "@/components/settings/data-account";
import {
  User,
  Users,
  Building2,
  Bell,
  Shield,
  CreditCard,
  Upload,
  Check,
  Bot,
  ScrollText,
  CalendarClock,
  ExternalLink,
  MonitorSmartphone,
  Copy,
  Power,
  Loader2,
} from "lucide-react";

const tabs = [
  { id: "profile", label: "Profile", icon: User },
  { id: "firm", label: "Firm Details", icon: Building2 },
  { id: "portal", label: "Client Portal", icon: MonitorSmartphone },
  { id: "ai", label: "AI Employee", icon: Bot },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: Shield },
  { id: "team", label: "Team & Roles", icon: Users },
  { id: "audit", label: "Audit Log", icon: ScrollText },
  { id: "billing", label: "Plan & Billing", icon: CreditCard },
] as const;

const ADMIN_TABS = ["audit", "team"];

type TabId = (typeof tabs)[number]["id"];

function Toggle({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`lf-toggle ${active ? "active" : ""}`}
      onClick={onToggle}
      aria-pressed={active}
    />
  );
}

export default function SettingsPage() {
  const { data: session } = useSession();
  const { firm, refresh } = useFirm();
  const isAdmin = session?.user?.role === "ADMIN";
  const [savingAi, setSavingAi] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("profile");

  async function patchFirm(body: Record<string, boolean>, msg: string) {
    if (!isAdmin || savingAi) return;
    setSavingAi(true);
    try {
      const res = await fetch("/api/v1/firm", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) { toast.error("Couldn't save AI settings"); return; }
      await refresh();
      toast.success(msg);
    } finally {
      setSavingAi(false);
    }
  }
  const toggleAiMode = () =>
    patchFirm({ aiModeEnabled: !firm?.aiModeEnabled }, !firm?.aiModeEnabled ? "AI Employee mode enabled for your firm" : "AI Employee mode disabled");

  // Calendly scheduling link (self-service client booking).
  const [calendly, setCalendly] = useState("");
  const [savingCal, setSavingCal] = useState(false);
  useEffect(() => { if (firm) setCalendly(firm.calendlyUrl || ""); }, [firm]);
  async function saveCalendly() {
    if (!isAdmin || savingCal) return;
    setSavingCal(true);
    try {
      const res = await fetch("/api/v1/firm", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calendlyUrl: calendly.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(json.error || "Couldn't save the scheduling link"); return; }
      await refresh();
      toast.success(calendly.trim() ? "Scheduling link saved" : "Scheduling link removed");
    } finally { setSavingCal(false); }
  }

  // ── Client portal control center ──
  interface PortalEntry { caseId: string; caseNumber: string; title: string; clientName: string | null; url: string | null; hasPin: boolean; expiresAt: string | null }
  const [portal, setPortal] = useState<{ settings: { portalEnabled: boolean; defaultRequirePin: boolean; defaultExpiryDays: number | null }; portals: PortalEntry[] } | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [copiedPortal, setCopiedPortal] = useState<string | null>(null);
  const loadPortal = useCallback(async () => {
    const res = await fetch("/api/v1/firm/portal");
    const j = await res.json().catch(() => ({}));
    if (j.success) setPortal({ settings: j.data.settings, portals: j.data.portals });
  }, []);
  useEffect(() => { if (activeTab === "portal") loadPortal(); }, [activeTab, loadPortal]);
  async function savePortalSettings(patch: Record<string, unknown>, msg: string) {
    if (!isAdmin || portalBusy) return;
    setPortalBusy(true);
    try {
      const res = await fetch("/api/v1/firm/portal", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      if (!res.ok) { const j = await res.json().catch(() => ({})); toast.error(j.error || "Couldn't save"); return; }
      await loadPortal();
      toast.success(msg);
    } finally { setPortalBusy(false); }
  }
  async function disableMatterPortal(p: PortalEntry) {
    if (!confirm(`Turn off the client portal for ${p.caseNumber}? The client's link will stop working.`)) return;
    setPortalBusy(true);
    try {
      const res = await fetch(`/api/v1/cases/${p.caseId}/portal`, { method: "DELETE" });
      if (!res.ok) { toast.error("Couldn't disable"); return; }
      await loadPortal();
      toast.success(`Portal disabled for ${p.caseNumber}`);
    } finally { setPortalBusy(false); }
  }

  // Calendly account connection (auto-syncs booked events into the calendar).
  const [calToken, setCalToken] = useState("");
  const [connectingCal, setConnectingCal] = useState(false);
  async function connectCalendly() {
    if (!isAdmin || connectingCal || !calToken.trim()) return;
    setConnectingCal(true);
    try {
      const res = await fetch("/api/v1/firm/calendly-connection", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: calToken.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(json.error || "Couldn't connect Calendly"); return; }
      setCalToken("");
      await refresh();
      if (json.data?.linkOnly) {
        // Valid token, but the plan can't use webhooks — booking link still works.
        toast.info(json.data.message || "Booking link set. Auto-sync needs a Calendly Standard plan.", { duration: 9000 });
      } else {
        toast.success(`Calendly connected${json.data?.name ? ` — ${json.data.name}` : ""}`);
      }
    } finally { setConnectingCal(false); }
  }
  async function disconnectCalendly() {
    if (!isAdmin || connectingCal) return;
    setConnectingCal(true);
    try {
      const res = await fetch("/api/v1/firm/calendly-connection", { method: "DELETE" });
      if (!res.ok) { toast.error("Couldn't disconnect"); return; }
      await refresh();
      toast.success("Calendly disconnected");
    } finally { setConnectingCal(false); }
  }

  // Notification toggles
  const [notifs, setNotifs] = useState({
    deadlines: true,
    intake: true,
    invoicePaid: false,
    weeklyDigest: true,
  });

  // Deep-link to a specific tab via ?tab= (e.g. dashboard "View all" → audit).
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && tabs.some((x) => x.id === t) && (!ADMIN_TABS.includes(t) || isAdmin)) setActiveTab(t as TabId);
  }, [isAdmin]);

  // ── Profile (current user) ──
  const [profile, setProfile] = useState({ name: "", email: "", phone: "", barNumber: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  useEffect(() => {
    fetch("/api/v1/me").then((r) => r.json()).then((j) => {
      if (j.success) setProfile({ name: j.data.name || "", email: j.data.email || "", phone: j.data.phone || "", barNumber: j.data.barNumber || "" });
    }).catch(() => {});
  }, []);
  async function saveProfile() {
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await fetch("/api/v1/me", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profile.name, phone: profile.phone, barNumber: profile.barNumber }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(j.error || "Couldn't save your profile"); return; }
      toast.success("Profile saved");
    } finally { setSavingProfile(false); }
  }

  // ── Firm details (admin) ──
  const [firmForm, setFirmForm] = useState({ name: "", email: "", address: "", phone: "", website: "", invoiceLogo: "", paymentInstructions: "", invoiceEmailSubject: "", invoiceEmailMessage: "" });
  const [readingLogo, setReadingLogo] = useState(false);
  const [savingFirm, setSavingFirm] = useState(false);
  useEffect(() => {
    if (firm) setFirmForm({ name: firm.name || "", email: firm.email || "", address: firm.address || "", phone: firm.phone || "", website: firm.website || "", invoiceLogo: firm.invoiceLogo || "", paymentInstructions: firm.paymentInstructions || "", invoiceEmailSubject: firm.invoiceEmailSubject || "", invoiceEmailMessage: firm.invoiceEmailMessage || "" });
  }, [firm]);
  async function saveFirm() {
    if (!isAdmin || savingFirm) return;
    setSavingFirm(true);
    try {
      const res = await fetch("/api/v1/firm", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: firmForm.name.trim(),
          email: firmForm.email.trim() || null,   // API requires a valid email or null
          phone: firmForm.phone.trim() || null,
          address: firmForm.address.trim() || null,
          website: firmForm.website.trim() || null,
          ...(firmForm.invoiceEmailSubject.trim() !== (firm?.invoiceEmailSubject || "") && {invoiceEmailSubject: firmForm.invoiceEmailSubject.trim() || null}),
          ...(firmForm.invoiceEmailMessage.trim() !== (firm?.invoiceEmailMessage || "") && {invoiceEmailMessage: firmForm.invoiceEmailMessage.trim() || null}),
          ...(firmForm.invoiceLogo !== (firm?.invoiceLogo || "") && {invoiceLogo: firmForm.invoiceLogo || null}),
          ...(firmForm.paymentInstructions.trim() !== (firm?.paymentInstructions || "") && {paymentInstructions: firmForm.paymentInstructions.trim() || null}),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(j.error || "Couldn't save firm details"); return; }
      await refresh();
      toast.success("Firm details saved");
    } finally { setSavingFirm(false); }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="lf-page-header -mx-6 -mt-6 mb-6 px-6">
        <h1
          className="text-2xl font-bold"
          style={{ fontFamily: "var(--font-heading)", color: "var(--navy)" }}
        >
          Settings
        </h1>
        <p className="mt-0.5 text-sm" style={{ color: "var(--text-secondary)" }}>
          Manage your account and firm preferences
        </p>
      </div>

      {/* Tabs */}
      <select className="lf-input settings-picker" aria-label="Settings section" value={activeTab}
        onChange={e => setActiveTab(e.target.value as TabId)}>
        {tabs.filter(tab => !ADMIN_TABS.includes(tab.id) || isAdmin).map(tab =>
          <option key={tab.id} value={tab.id}>{tab.label}</option>
        )}
      </select>
      <div className="lf-tabs settings-tabs">
        {tabs.filter((tab) => !ADMIN_TABS.includes(tab.id) || isAdmin).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}
              className={`lf-tab ${activeTab === tab.id ? "lf-tab-active" : ""}`}
            >
              <span className="flex items-center gap-2">
                <Icon style={{ width: 15, height: 15 }} />
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="animate-fade-in" key={activeTab}>
        {/* ── Profile ── */}
        {activeTab === "profile" && (
          <div className="lf-card max-w-2xl space-y-6">
            {/* Photo upload */}
            <div className="flex items-center gap-5">
              <div
                className="flex h-20 w-20 items-center justify-center rounded-full text-xl font-bold text-white flex-shrink-0"
                style={{ background: "var(--navy)" }}
              >
                {session?.user?.name
                  ? session.user.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()
                  : "U"}
              </div>
              <div>
                <button className="lf-btn lf-btn-outline" type="button">
                  <Upload style={{ width: 14, height: 14 }} />
                  Upload Photo
                </button>
                <p className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                  JPG or PNG, max 2 MB
                </p>
              </div>
            </div>

            {/* Fields */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="lf-label">Full Name</label>
                <input type="text" className="lf-input" value={profile.name}
                  onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))} placeholder="Your full name" />
              </div>
              <div>
                <label className="lf-label">Email Address</label>
                <input type="email" className="lf-input" value={profile.email} disabled readOnly placeholder="you@firm.com" style={{ opacity: 0.7 }} />
                <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: 4 }}>Your sign-in email. Contact support to change it.</p>
              </div>
              <div>
                <label className="lf-label">Phone Number</label>
                <input type="tel" className="lf-input" value={profile.phone}
                  onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))} placeholder="(555) 123-4567" />
              </div>
              <div>
                <label className="lf-label">Bar Number</label>
                <input type="text" className="lf-input" value={profile.barNumber}
                  onChange={(e) => setProfile((p) => ({ ...p, barNumber: e.target.value }))} placeholder="e.g. 12345678" />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button className="lf-btn lf-btn-gold" type="button" onClick={saveProfile} disabled={savingProfile || !profile.name.trim()}>
                <Check style={{ width: 16, height: 16 }} />
                {savingProfile ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        )}

        {/* ── Firm Details ── */}
        {activeTab === "firm" && (
          <div className="lf-card max-w-2xl space-y-6">
            {!isAdmin && <p className="text-sm" style={{ color: "var(--text-muted)" }}>Only an admin can edit firm details.</p>}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="lf-label">Firm Name</label>
                <input type="text" className="lf-input" placeholder="e.g. Mitchell & Associates" disabled={!isAdmin}
                  value={firmForm.name} onChange={(e) => setFirmForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label className="lf-label">Firm Email</label>
                <input type="email" className="lf-input" placeholder="contact@yourfirm.com" disabled={!isAdmin}
                  value={firmForm.email} onChange={(e) => setFirmForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label className="lf-label">Firm Phone</label>
                <input type="tel" className="lf-input" placeholder="(555) 000-0000" disabled={!isAdmin}
                  value={firmForm.phone} onChange={(e) => setFirmForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
              <div className="sm:col-span-2">
                <label className="lf-label">Address</label>
                <input type="text" className="lf-input" placeholder="123 Legal Ave, Suite 400, New York, NY 10001" disabled={!isAdmin}
                  value={firmForm.address} onChange={(e) => setFirmForm((f) => ({ ...f, address: e.target.value }))} />
              </div>
              <div className="sm:col-span-2">
                <label className="lf-label">Firm Website</label>
                <input type="url" className="lf-input" placeholder="https://yourfirm.com" disabled={!isAdmin}
                  value={firmForm.website} onChange={(e) => setFirmForm((f) => ({ ...f, website: e.target.value }))} />
              </div>
            </div>
            <section className="space-y-3 border-t pt-5">
              <h3 className="font-semibold">Invoice emails and PDFs</h3>
              <p className="text-sm">Clients will see the firm contact details above, this logo and these payment instructions.</p>
              <label className="lf-label" htmlFor="invoice-logo">Firm logo (PNG or JPEG, up to 2 MB)</label>
              <input id="invoice-logo" type="file" className="lf-input" accept="image/png,image/jpeg" disabled={!isAdmin || readingLogo || savingFirm}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (!["image/png","image/jpeg"].includes(file.type) || file.size > 2 * 1024 * 1024) {
                    toast.error("Choose a PNG or JPEG up to 2 MB");
                    return;
                  }
                  const reader = new FileReader();
                  setReadingLogo(true);
                  reader.onload = () => setFirmForm((f) => ({...f, invoiceLogo: String(reader.result)}));
                  reader.onerror = () => toast.error("Could not read logo");
                  reader.onloadend = () => setReadingLogo(false);
                  reader.readAsDataURL(file);
                }} />
              {firmForm.invoiceLogo && <div className="flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="Invoice logo preview" src={firmForm.invoiceLogo} style={{maxWidth:150,maxHeight:72}} />
                {isAdmin && <button type="button" className="lf-btn lf-btn-outline" disabled={savingFirm} onClick={() => setFirmForm(f => ({...f, invoiceLogo:""}))}>Remove logo</button>}
              </div>}
              <label className="lf-label" htmlFor="payment-instructions">Payment instructions</label>
              <textarea id="payment-instructions" className="lf-input" rows={4} maxLength={1000} disabled={!isAdmin || savingFirm}
                placeholder="If blank, clients will be asked to contact the firm and reference their invoice number."
                value={firmForm.paymentInstructions} onChange={(e) => setFirmForm(f => ({...f, paymentInstructions:e.target.value}))}/>
              <p className="text-sm">Use public payment directions only. Leave out passwords and private account details.</p>
            </section>
            <section className="space-y-3" aria-label="Invoice email defaults">
              <h3 className="font-semibold">Invoice email defaults</h3>
              <p className="text-sm">You can edit these on each invoice. Use <code>{"{invoiceNumber}"}</code> in either field to insert the invoice number.</p>
              <InvoiceCopyFields defaults disabled={!isAdmin || savingFirm}
                copy={{ subject: firmForm.invoiceEmailSubject, message: firmForm.invoiceEmailMessage }}
                onChange={({ subject, message }) => setFirmForm(f => ({ ...f, invoiceEmailSubject: subject, invoiceEmailMessage: message }))} />
            </section>
            {isAdmin && firm && (
              <InvoicePreview branding={{...firmForm, invoiceEmailSubject: firmForm.invoiceEmailSubject.trim()}} email={session?.user?.email || ""} disabled={savingFirm || readingLogo || !firmForm.name.trim()} />
            )}
            {isAdmin && (
              <div className="flex justify-end pt-2">
                <button className="lf-btn lf-btn-gold" type="button" onClick={saveFirm} disabled={savingFirm || readingLogo || !firmForm.name.trim()}>
                  <Check style={{ width: 16, height: 16 }} />
                  {savingFirm ? "Saving…" : "Save Changes"}
                </button>
              </div>
            )}

            {/* Client scheduling (Calendly) — functional */}
            <div style={{ borderTop: "1px solid var(--border-default)", paddingTop: "1.25rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <CalendarClock style={{ width: 16, height: 16, color: "var(--gold)" }} />
                <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, color: "var(--navy)", fontSize: "0.95rem" }}>Client scheduling</h3>
              </div>
              <p className="text-sm" style={{ color: "var(--text-secondary)", marginBottom: 12 }}>
                Add your Calendly link so clients can self-book from their portal, and so your team can send a booking link when the AI detects a meeting request in a client message. Calendly handles availability, time zones, reminders, and syncs to your real calendar.
              </p>
              <label className="lf-label">Calendly link</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  type="url"
                  className="lf-input"
                  style={{ flex: 1, minWidth: 240 }}
                  placeholder="https://calendly.com/your-firm/consultation"
                  value={calendly}
                  onChange={(e) => setCalendly(e.target.value)}
                  disabled={!isAdmin}
                />
                <button className="lf-btn lf-btn-gold" type="button" onClick={saveCalendly} disabled={!isAdmin || savingCal}>
                  <Check style={{ width: 16, height: 16 }} />
                  {savingCal ? "Saving…" : "Save link"}
                </button>
              </div>
              {firm?.calendlyUrl && (
                <a href={firm.calendlyUrl} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 8, fontSize: "0.8rem", color: "var(--gold)", fontWeight: 600, textDecoration: "none" }}>
                  <ExternalLink style={{ width: 13, height: 13 }} /> Preview your booking page
                </a>
              )}
              {!isAdmin && <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: 8 }}>Only an admin can change the scheduling link.</p>}

              {/* Two-way sync: connect the Calendly account so booked events appear on the calendar */}
              <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px dashed var(--border-default)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <div>
                    <p style={{ fontWeight: 700, color: "var(--navy)", fontSize: "0.9rem" }}>Auto-sync booked meetings</p>
                    <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                      Connect your Calendly account and confirmed bookings appear on your matter calendar automatically — cancellations remove them.
                    </p>
                  </div>
                  {firm?.calendlyConnected && (
                    <span className="lf-badge lf-badge-green" style={{ whiteSpace: "nowrap" }}>
                      <Check style={{ width: 13, height: 13 }} /> Connected{firm.calendlyName ? ` · ${firm.calendlyName}` : ""}
                    </span>
                  )}
                </div>

                {firm?.calendlyConnected ? (
                  <button className="lf-btn lf-btn-outline" type="button" onClick={disconnectCalendly} disabled={!isAdmin || connectingCal} style={{ marginTop: 12 }}>
                    {connectingCal ? "Disconnecting…" : "Disconnect Calendly"}
                  </button>
                ) : (
                  <div style={{ marginTop: 12 }}>
                    <label className="lf-label">Calendly personal access token</label>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <input
                        type="password"
                        className="lf-input"
                        style={{ flex: 1, minWidth: 240 }}
                        placeholder="Paste your Calendly PAT"
                        value={calToken}
                        onChange={(e) => setCalToken(e.target.value)}
                        disabled={!isAdmin}
                        autoComplete="off"
                      />
                      <button className="lf-btn lf-btn-gold" type="button" onClick={connectCalendly} disabled={!isAdmin || connectingCal || !calToken.trim()}>
                        {connectingCal ? "Connecting…" : "Connect"}
                      </button>
                    </div>
                    <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: 8, lineHeight: 1.5 }}>
                      Create a token at{" "}
                      <a href="https://calendly.com/integrations/api_webhooks" target="_blank" rel="noreferrer" style={{ color: "var(--gold)", fontWeight: 600 }}>calendly.com → Integrations → API &amp; webhooks</a>.
                      We store it securely and use it only to register a booking webhook. You can disconnect anytime.
                      <br />
                      <b>Note:</b> auto-syncing booked meetings requires a Calendly <b>Standard</b> plan or higher (webhooks aren&apos;t available on the free plan). Sending and self-serve booking links work on any plan.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Client Portal ── */}
        {activeTab === "portal" && (
          <div className="lf-card max-w-2xl space-y-6">
            {!portal ? (
              <div style={{ padding: "1.5rem", textAlign: "center" }}><Loader2 style={{ width: 20, height: 20, animation: "spin 1s linear infinite", color: "var(--gold)" }} /></div>
            ) : (
              <>
                {/* Master switch */}
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <h3 style={{ fontFamily: "var(--font-heading)", fontWeight: 700, color: "var(--navy)", fontSize: "0.95rem" }}>Client portal</h3>
                    <p className="text-sm" style={{ color: "var(--text-secondary)", marginTop: 2 }}>
                      Clients track their matter, message you, upload documents, and (with Calendly) book meetings. Turning this off firm-wide immediately stops <b>all</b> client links from working.
                    </p>
                  </div>
                  <Toggle active={portal.settings.portalEnabled} onToggle={() => savePortalSettings({ portalEnabled: !portal.settings.portalEnabled }, portal.settings.portalEnabled ? "Client portal turned off firm-wide" : "Client portal enabled firm-wide")} />
                </div>
                {!portal.settings.portalEnabled && (
                  <div style={{ padding: "0.75rem 1rem", borderRadius: 8, background: "var(--warning-bg)", color: "#92610e", fontSize: "0.82rem" }}>
                    The portal is off firm-wide — existing client links show as inactive until you turn it back on.
                  </div>
                )}

                {/* Defaults */}
                <div style={{ borderTop: "1px solid var(--border-default)", paddingTop: "1.1rem" }}>
                  <h4 style={{ fontWeight: 700, color: "var(--navy)", fontSize: "0.88rem", marginBottom: 8 }}>Defaults for new matter portals</h4>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
                    <span className="text-sm" style={{ color: "var(--text-secondary)" }}>Suggest requiring a PIN when sharing a portal link</span>
                    <Toggle active={portal.settings.defaultRequirePin} onToggle={() => savePortalSettings({ defaultRequirePin: !portal.settings.defaultRequirePin }, "Default saved")} />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span className="text-sm" style={{ color: "var(--text-secondary)" }}>Auto-expire new portal links after</span>
                    <input
                      type="number" min={0} max={3650} className="lf-input" style={{ width: 90 }}
                      defaultValue={portal.settings.defaultExpiryDays ?? ""}
                      placeholder="never"
                      disabled={!isAdmin}
                      onBlur={(e) => { const v = e.target.value.trim(); savePortalSettings({ defaultExpiryDays: v ? parseInt(v, 10) : null }, "Default expiry saved"); }}
                    />
                    <span className="text-sm" style={{ color: "var(--text-muted)" }}>days (blank = never)</span>
                  </div>
                </div>

                {/* Active portals */}
                <div style={{ borderTop: "1px solid var(--border-default)", paddingTop: "1.1rem" }}>
                  <h4 style={{ fontWeight: 700, color: "var(--navy)", fontSize: "0.88rem", marginBottom: 8 }}>Active portals ({portal.portals.length})</h4>
                  {portal.portals.length === 0 ? (
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>No matter portals are active. Enable a portal from inside a case.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {portal.portals.map((p) => (
                        <div key={p.caseId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "0.6rem 0.75rem", borderRadius: 8, background: "var(--bg-base)", flexWrap: "wrap" }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--navy)" }}>{p.clientName || p.title} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>· {p.caseNumber}</span></div>
                            <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                              {p.hasPin ? "🔒 PIN" : "No PIN"}{p.expiresAt ? ` · expires ${new Date(p.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : " · no expiry"}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                            {p.url && (
                              <button onClick={() => { navigator.clipboard.writeText(p.url!); setCopiedPortal(p.caseId); setTimeout(() => setCopiedPortal(null), 1500); }} className="lf-btn lf-btn-outline" style={{ padding: "0.3rem 0.6rem", fontSize: "0.78rem" }}>
                                {copiedPortal === p.caseId ? <Check style={{ width: 13, height: 13 }} /> : <Copy style={{ width: 13, height: 13 }} />} Link
                              </button>
                            )}
                            <a href={`/cases/${p.caseId}`} className="lf-btn lf-btn-ghost" style={{ padding: "0.3rem 0.6rem", fontSize: "0.78rem", textDecoration: "none" }}>Open</a>
                            <button onClick={() => disableMatterPortal(p)} disabled={portalBusy} className="lf-btn lf-btn-ghost" style={{ padding: "0.3rem 0.5rem", color: "var(--danger)" }} title="Turn off this portal">
                              <Power style={{ width: 14, height: 14 }} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {!isAdmin && <p className="text-xs" style={{ color: "var(--text-muted)" }}>Only an admin can change firm-wide portal settings.</p>}
              </>
            )}
          </div>
        )}

        {/* ── Notifications ── */}
        {activeTab === "notifications" && (
          <div className="lf-card max-w-2xl">
            <p className="text-sm mb-5" style={{ color: "var(--text-secondary)" }}>
              Choose which notifications you&apos;d like to receive.
            </p>
            <div className="space-y-5">
              {[
                {
                  key: "deadlines" as const,
                  title: "Deadline Reminders",
                  desc: "Get notified 24 hours before a deadline is due",
                },
                {
                  key: "intake" as const,
                  title: "Intake Form Alerts",
                  desc: "Receive alerts when new intake forms are submitted",
                },
                {
                  key: "invoicePaid" as const,
                  title: "Invoice Paid",
                  desc: "Get notified when a client pays an invoice",
                },
                {
                  key: "weeklyDigest" as const,
                  title: "Weekly Digest",
                  desc: "Summary of your cases, deadlines, and revenue every Monday",
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between py-2"
                  style={{ borderBottom: "1px solid var(--border-light)" }}
                >
                  <div>
                    <p className="text-sm font-semibold" style={{ color: "var(--navy)" }}>
                      {item.title}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {item.desc}
                    </p>
                  </div>
                  <Toggle
                    active={notifs[item.key]}
                    onToggle={() => setNotifs((p) => ({ ...p, [item.key]: !p[item.key] }))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Security ── */}
        {activeTab === "security" && (
          <div className="space-y-6 max-w-2xl">
            {/* Password change */}
            <div className="lf-card space-y-4">
              <h3
                className="text-base font-bold"
                style={{ fontFamily: "var(--font-heading)", color: "var(--navy)" }}
              >
                Change Password
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="lf-label">Current Password</label>
                  <input type="password" className="lf-input" placeholder="Enter current password" />
                </div>
                <div>
                  <label className="lf-label">New Password</label>
                  <input type="password" className="lf-input" placeholder="Enter new password" />
                </div>
                <div>
                  <label className="lf-label">Confirm New Password</label>
                  <input type="password" className="lf-input" placeholder="Confirm new password" />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button className="lf-btn lf-btn-primary" type="button">
                  Update Password
                </button>
              </div>
            </div>

            {/* 2FA */}
            <TwoFactorCard />

            {/* Data export & account closure (admin) */}
            {isAdmin && <DataAccountCard />}
          </div>
        )}

        {/* ── Team & Roles (admin only) ── */}
        {activeTab === "team" && isAdmin && (
          <div className="max-w-3xl"><TeamRoles currentUserId={session?.user?.id} /></div>
        )}

        {/* ── Audit Log (admin only) ── */}
        {activeTab === "audit" && isAdmin && (
          <div className="max-w-4xl"><AuditLogViewer /></div>
        )}

        {/* ── Plan & Billing ── */}
        {activeTab === "billing" && <BillingPanel />}

        {activeTab === "ai" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <div className="lf-card" style={{ padding: "1.75rem", maxWidth: 640 }}>
            <div style={{ display: "flex", gap: "0.9rem", alignItems: "flex-start" }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--brand)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Bot style={{ width: 22, height: 22, color: "#fff" }} />
              </div>
              <div style={{ flex: 1 }}>
                <h3 className="text-base font-bold" style={{ fontFamily: "var(--font-heading)", color: "var(--navy)" }}>AI Employee mode</h3>
                <p className="text-sm" style={{ color: "var(--text-secondary)", marginTop: 4, lineHeight: 1.6 }}>
                  Turn on the AI Employee workspace — an opt-in pipeline that runs intake, analysis, documents,
                  tasks, and billing, with an attorney review gate before anything leaves the firm. Practice mode
                  stays exactly as it is; each lawyer can switch between the two.
                </p>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", marginTop: "1.5rem", padding: "1rem 1.15rem", borderRadius: 12, background: "var(--bg-base)", border: "1px solid var(--border-light)" }}>
              <div>
                <div style={{ fontWeight: 600, color: "var(--navy)", fontSize: "0.9rem" }}>Enable for this firm</div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  {firm?.aiModeEnabled ? "The AI Employee switch is available in the sidebar." : "Off — lawyers see Practice mode only."}
                </div>
              </div>
              {isAdmin ? (
                <Toggle active={!!firm?.aiModeEnabled} onToggle={toggleAiMode} />
              ) : (
                <span className="lf-badge lf-badge-gray">{firm?.aiModeEnabled ? "Enabled" : "Disabled"}</span>
              )}
            </div>

            {!isAdmin && (
              <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "0.9rem" }}>
                Only a firm admin can enable or disable AI Employee mode.
              </p>
            )}

            {firm?.aiModeEnabled && (
              <div style={{ marginTop: "1.75rem", paddingTop: "1.5rem", borderTop: "1px solid var(--border-light)" }}>
                <h4 className="text-sm font-bold" style={{ color: "var(--navy)", marginBottom: "0.25rem" }}>Automation setup</h4>
                <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "1rem" }}>
                  What the AI Employee does on its own. Conflicts always route to the attorney review queue, regardless of these settings.
                </p>

                {[
                  { key: "aiAutoCreateMatter" as const, title: "Auto-create matters", desc: "When a qualified lead is converted, open the case automatically with AI-filled details." },
                  { key: "aiAutoGenerateTasks" as const, title: "Auto-draft deadline plan", desc: "When a matter opens, draft a starter set of deadlines by matter type for the attorney to verify." },
                  { key: "aiAutoEngagementLetter" as const, title: "Auto-draft engagement letters", desc: "When a matter opens, draft a client engagement letter (with the recommended retainer terms) for the attorney to review and send." },
                ].map((opt) => (
                  <div key={opt.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", padding: "0.85rem 0", borderBottom: "1px solid var(--border-light)" }}>
                    <div style={{ maxWidth: 420 }}>
                      <div style={{ fontWeight: 600, color: "var(--navy)", fontSize: "0.9rem" }}>{opt.title}</div>
                      <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{opt.desc}</div>
                    </div>
                    {isAdmin ? (
                      <Toggle active={!!firm?.[opt.key]} onToggle={() => patchFirm({ [opt.key]: !firm?.[opt.key] }, "AI automation updated")} />
                    ) : (
                      <span className="lf-badge lf-badge-gray">{firm?.[opt.key] ? "On" : "Off"}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <DeliveryConnectionCard isAdmin={isAdmin} />
          </div>
        )}
      </div>
    </div>
  );
}
