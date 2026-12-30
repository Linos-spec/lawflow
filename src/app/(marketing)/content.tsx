"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import Link from "next/link";
import {
  PhoneCall,
  ShieldCheck,
  Sparkles,
  FileSignature,
  Gauge,
  Truck,
  ArrowRight,
} from "lucide-react";

/* ─────────────────────────────────────────────
   Data
   ───────────────────────────────────────────── */

const features = [
  {
    icon: PhoneCall,
    title: "24/7 AI Intake",
    desc: "An AI receptionist captures every inquiry around the clock — nothing lost to voicemail or after-hours.",
    color: "var(--brand)",
    bg: "var(--brand-soft)",
  },
  {
    icon: ShieldCheck,
    title: "Automated Conflict Checks",
    desc: "Every prospect is checked against your clients and matters before you take them on — a lead with an open conflict can't convert until an attorney clears it.",
    color: "var(--success)",
    bg: "var(--success-bg)",
  },
  {
    icon: Sparkles,
    title: "AI Qualification & Retainer",
    desc: "Each lead gets a score, priority, risk flags, and a recommended retainer — instantly, for your review.",
    color: "var(--gold)",
    bg: "rgba(245, 158, 11, 0.12)",
  },
  {
    icon: FileSignature,
    title: "Automatic Engagement Letters",
    desc: "When a matter opens, the engagement letter drafts itself with the recommended terms — ready for your signature.",
    color: "var(--info)",
    bg: "var(--info-bg)",
  },
  {
    icon: Gauge,
    title: "AI Case Intelligence",
    desc: "A strength and risk read, missing evidence, likely next steps, and research leads on every matter — grounded in your own files.",
    color: "var(--brand)",
    bg: "var(--brand-soft)",
  },
  {
    icon: Truck,
    title: "Court Filing with Proof",
    desc: "Linoscore Delivery couriers your filings and returns a court-stamped custody certificate right onto the matter.",
    color: "var(--gold)",
    bg: "var(--warning-bg)",
  },
];

const steps = [
  {
    num: 1,
    title: "Request access",
    desc: "Tell us about your firm — no credit card, no setup call. After review, approved firms receive an email link to set a password.",
  },
  {
    num: 2,
    title: "Share your intake link",
    desc: "The AI answers inquiries 24/7, checks conflicts, and qualifies every lead for you.",
  },
  {
    num: 3,
    title: "Review, sign, and file",
    desc: "Approve the AI's engagement letter, then file with court-stamped proof via Linoscore Delivery.",
  },
];

/* ─────────────────────────────────────────────
   Interactive intake example
   ───────────────────────────────────────────── */

const stages = [
  ["New inquiry", "Jordan Lee wants help reviewing an employment agreement with Harbor Studio.", "Check for conflicts"],
  ["Possible conflict", "Harbor Studio also appears on a closed matter. Intake pauses until an attorney reviews the match.", "Review the match"],
  ["Attorney review", "The attorney confirms the earlier matter involved a different company with a similar name. The decision is recorded.", "Preview the draft"],
  ["Draft for approval", "Dear Jordan, our proposed engagement covers a review of your employment agreement. An attorney will confirm the scope and fee before sending.", "Restart example"],
];
function IntakeDemo() {
  const [step,setStep] = useState(0);
  const [title,body,action] = stages[step];
  return <section id="sample" className="intake-sample" aria-label="Fictional intake example">
    <div className="flex items-center justify-between text-sm font-semibold">
      <span>Sample intake · Fictional data</span><span>{step+1} / 4</span>
    </div>
    <div className="flex gap-2 my-5" aria-hidden="true">
      {stages.map(([label],i)=><span key={label} className="flex-1 h-1 rounded" style={{background:i<=step?"#b45309":"#e2e8f0"}}/>)}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <h2 className="text-2xl font-bold mb-2">{title}</h2>
      <p className="mb-5 leading-relaxed">{body}</p>
    </div>
    <button type="button" className="lf-btn lf-btn-gold" onClick={()=>{
      track("sample_step",{step:step+1});
      setStep((step+1)%stages.length);
    }}>{action}<ArrowRight size={16}/></button>
  </section>;
}

export default function LandingPage() {
  return (
    <div style={{ fontFamily: "var(--font-body)" }}>
      {/* ── Hero ─────────────────────────────── */}
      <section
        style={{
          background: "linear-gradient(170deg, var(--navy) 0%, var(--navy-light) 55%, #243355 100%)",
          paddingTop: 140,
          paddingBottom: 80,
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle gradient orbs */}
        <div
          style={{
            position: "absolute",
            top: -120,
            right: -80,
            width: 400,
            height: 400,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(196,154,46,0.12) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -60,
            left: -100,
            width: 350,
            height: 350,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(196,154,46,0.08) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />

        <div
          className="mx-auto px-6 lg:px-8"
          style={{ maxWidth: 1200, position: "relative", zIndex: 1 }}
        >
          <div className="text-center" style={{ maxWidth: 720, margin: "0 auto" }}>
            <h1
              className="animate-fade-in-up"
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "clamp(2rem, 5vw, 3.25rem)",
                fontWeight: 700,
                color: "#fff",
                lineHeight: 1.2,
                marginBottom: "1.25rem",
              }}
            >
              Turn new inquiries into matters{" "}
              <span style={{ color: "var(--gold-light)" }}>your attorneys can review</span>
            </h1>

            <p
              className="animate-fade-in-up"
              style={{
                fontSize: "clamp(1rem, 2vw, 1.175rem)",
                color: "rgba(255, 255, 255, 0.75)",
                lineHeight: 1.7,
                marginBottom: "2rem",
                animationDelay: "100ms",
              }}
            >
              Capture inquiries around the clock, flag potential conflicts and prepare engagement letters for attorney review.
              Start with intake and import existing matters when your team is ready.
            </p>

            <div
              className="flex flex-col sm:flex-row items-center justify-center gap-3 animate-fade-in-up"
              style={{ animationDelay: "200ms" }}
            >
              <Link
                href="/register"
                className="lf-btn lf-btn-gold"
                style={{
                  textDecoration: "none",
                  fontSize: "0.9375rem",
                  padding: "0.75rem 1.75rem",
                }}
              >
                Request access
                <ArrowRight style={{ width: 16, height: 16 }} />
              </Link>
              <Link
                href="#sample"
                className="lf-btn lf-btn-outline"
                style={{
                  textDecoration: "none",
                  fontSize: "0.9375rem",
                  padding: "0.75rem 1.75rem",
                  background: "rgba(255, 255, 255, 0.08)",
                  color: "#fff",
                  borderColor: "rgba(255, 255, 255, 0.25)",
                }}
              >
                See a sample intake
              </Link>
            </div>
          </div>

          <p style={{color:"#fff",textAlign:"center",marginTop:18,fontSize:14}}>14 days free from password setup after approval · No credit card · <Link href="/pricing" className="underline">$29 per active user/month</Link></p>
          <div style={{ marginTop: 60 }}>
            <IntakeDemo />
          </div>
        </div>
      </section>

      {/* ── The loop ─────────────────────────── */}
      <section
        style={{
          paddingTop: 48,
          paddingBottom: 48,
          borderBottom: "1px solid var(--border-light)",
        }}
      >
        <div
          className="mx-auto px-6 lg:px-8 text-center"
          style={{ maxWidth: 1000 }}
        >
          <p
            style={{
              fontSize: "0.8125rem",
              fontWeight: 600,
              color: "var(--text-muted)",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: "1.5rem",
            }}
          >
            From first call to court-stamped proof — one platform
          </p>
          <div
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2"
            style={{ fontSize: "0.95rem", fontWeight: 600, color: "var(--navy)" }}
          >
            {["Phone inquiry", "AI intake & conflict check", "Matter + drafted filing", "Couriered & filed", "Court-stamped proof"].map((label, i, arr) => (
              <span key={label} className="inline-flex items-center gap-3">
                <span>{label}</span>
                {i < arr.length - 1 && <span style={{ color: "var(--gold)" }}>→</span>}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Grid ────────────────────── */}
      <section style={{ paddingTop: 80, paddingBottom: 80 }}>
        <div
          className="mx-auto px-6 lg:px-8"
          style={{ maxWidth: 1200 }}
        >
          <div className="text-center" style={{ maxWidth: 600, margin: "0 auto 3rem" }}>
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "clamp(1.5rem, 3vw, 2.25rem)",
                fontWeight: 700,
                color: "var(--navy)",
                marginBottom: "0.75rem",
              }}
            >
              Everything you need to run your practice
            </h2>
            <p
              style={{
                fontSize: "1.0625rem",
                color: "var(--text-secondary)",
                lineHeight: 1.7,
              }}
            >
              Six powerful modules, one seamless platform. Built exclusively for
              legal professionals.
            </p>
          </div>

          <div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 stagger-children"
          >
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="lf-card lf-card-interactive animate-fade-in-up"
                  style={{ padding: "1.75rem" }}
                >
                  <div
                    className="flex items-center justify-center"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "var(--radius-sm)",
                      background: f.bg,
                      marginBottom: "1rem",
                    }}
                  >
                    <Icon style={{ width: 22, height: 22, color: f.color }} />
                  </div>
                  <h3
                    style={{
                      fontFamily: "var(--font-heading)",
                      fontSize: "1.0625rem",
                      fontWeight: 700,
                      color: "var(--navy)",
                      marginBottom: "0.5rem",
                    }}
                  >
                    {f.title}
                  </h3>
                  <p
                    style={{
                      fontSize: "0.875rem",
                      color: "var(--text-secondary)",
                      lineHeight: 1.7,
                    }}
                  >
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── How It Works ─────────────────────── */}
      <section
        style={{
          paddingTop: 80,
          paddingBottom: 80,
          background: "var(--bg-card)",
          borderTop: "1px solid var(--border-light)",
          borderBottom: "1px solid var(--border-light)",
        }}
      >
        <div
          className="mx-auto px-6 lg:px-8"
          style={{ maxWidth: 1200 }}
        >
          <div className="text-center" style={{ maxWidth: 540, margin: "0 auto 3rem" }}>
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: "clamp(1.5rem, 3vw, 2.25rem)",
                fontWeight: 700,
                color: "var(--navy)",
                marginBottom: "0.75rem",
              }}
            >
              Up and running in minutes
            </h2>
            <p
              style={{
                fontSize: "1.0625rem",
                color: "var(--text-secondary)",
                lineHeight: 1.7,
              }}
            >
              Three simple steps to transform how your firm operates.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 stagger-children">
            {steps.map((step) => (
              <div
                key={step.num}
                className="text-center animate-fade-in-up"
                style={{ padding: "0 0.5rem" }}
              >
                {/* Step number badge */}
                <div
                  className="flex items-center justify-center"
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "var(--gold)",
                    color: "#fff",
                    fontFamily: "var(--font-heading)",
                    fontWeight: 700,
                    fontSize: "1.25rem",
                    margin: "0 auto 1.25rem",
                    boxShadow: "0 4px 12px rgba(196, 154, 46, 0.3)",
                  }}
                >
                  {step.num}
                </div>
                <h3
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "1.125rem",
                    fontWeight: 700,
                    color: "var(--navy)",
                    marginBottom: "0.5rem",
                  }}
                >
                  {step.title}
                </h3>
                <p
                  style={{
                    fontSize: "0.9375rem",
                    color: "var(--text-secondary)",
                    lineHeight: 1.7,
                    maxWidth: 300,
                    margin: "0 auto",
                  }}
                >
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Security & confidentiality ───────────────────────── */}
      <section style={{ paddingTop: 72, paddingBottom: 72, background: "var(--bg-card)", borderTop: "1px solid var(--border-default)" }}>
        <div className="mx-auto px-6 lg:px-8" style={{ maxWidth: 1080 }}>
          <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
            <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--gold)" }}>Security &amp; confidentiality</div>
            <h2 style={{ fontFamily: "var(--font-heading)", fontSize: "clamp(1.4rem, 3vw, 2rem)", fontWeight: 700, color: "var(--navy)", marginTop: "0.5rem" }}>
              Built for a profession that runs on confidentiality
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { t: "Your matters never train shared AI", d: "We do not use client matter content to train shared AI models. AI features are decision-support only." },
              { t: "Role-based access control", d: "Admin, Partner, Associate, and Paralegal roles govern sensitive actions — in your firm's own vocabulary." },
              { t: "Firm activity log", d: "Review recorded activity including exports, invoices and permission changes in Settings." },
              { t: "Tenant isolation", d: "Every firm's data is isolated by tenant, so one firm can never see another's." },
              { t: "Encrypted in transit & at rest", d: "All traffic is encrypted with TLS; data is encrypted at rest by our managed database and storage providers." },
              { t: "You stay in control", d: "Nothing the AI produces reaches a client without an attorney's approval. Export or delete your data anytime." },
            ].map((f) => (
              <div key={f.t} className="lf-card" style={{ padding: "1.25rem" }}>
                <div style={{ fontWeight: 700, color: "var(--navy)", marginBottom: "0.35rem", fontSize: "0.95rem" }}>{f.t}</div>
                <p style={{ fontSize: "0.87rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>{f.d}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: "center", marginTop: "1.75rem" }}>
            <Link href="/trust" style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--brand)", textDecoration: "none" }}>Visit our Trust &amp; Security center →</Link>
          </div>
        </div>
      </section>

      {/* ── CTA Banner ───────────────────────── */}
      <section
        style={{
          paddingTop: 80,
          paddingBottom: 80,
          background: "linear-gradient(170deg, var(--navy) 0%, var(--navy-light) 100%)",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Accent orb */}
        <div
          style={{
            position: "absolute",
            top: -60,
            left: "50%",
            transform: "translateX(-50%)",
            width: 500,
            height: 500,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(196,154,46,0.1) 0%, transparent 70%)",
            pointerEvents: "none",
          }}
        />

        <div
          className="mx-auto px-6 lg:px-8 text-center"
          style={{ maxWidth: 680, position: "relative", zIndex: 1 }}
        >
          <h2
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: "clamp(1.5rem, 3.5vw, 2.5rem)",
              fontWeight: 700,
              color: "#fff",
              lineHeight: 1.25,
              marginBottom: "1rem",
            }}
          >
            Ready to transform your practice?
          </h2>
          <p
            style={{
              fontSize: "1.0625rem",
              color: "rgba(255, 255, 255, 0.7)",
              lineHeight: 1.7,
              marginBottom: "2rem",
            }}
          >
            Built for immigration and small firms that want to save time and
            grow revenue — start with intake in minutes.
          </p>
          <Link
            href="/register"
            className="lf-btn lf-btn-gold"
            style={{
              textDecoration: "none",
              fontSize: "1rem",
              padding: "0.875rem 2rem",
            }}
          >
            Request access
            <ArrowRight style={{ width: 18, height: 18 }} />
          </Link>
        </div>
      </section>
    </div>
  );
}
