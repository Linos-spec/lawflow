import "./workspace.css";
import { WorkspaceBar } from "@/components/layout/workspace-bar";
import { SessionProvider } from "@/components/providers/session-provider";
import { FirmProvider } from "@/components/providers/firm-provider";
import { AppSidebar } from "@/components/layout/app-sidebar";

import { BillingGate } from "@/components/billing/billing-gate";
import { MfaGate } from "@/components/mfa/mfa-gate";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <FirmProvider>
        <MfaGate>
          <BillingGate>
            <div
              className="legal-surface workspace flex h-dvh"
              style={{ background: "var(--bg-base)" }}
            >
              <AppSidebar />
              <div className="flex min-w-0 flex-1 flex-col pt-14 md:pt-0">
                <WorkspaceBar />
                <main
                  id="main-content"
                  className="flex-1 overflow-y-auto overflow-x-hidden"
                >
                  <div
                    className="module-content mx-auto px-4 pt-5 pb-10 md:px-6 md:pt-6 lg:px-8 lg:pt-7"
                    style={{ maxWidth: 1440 }}
                  >
                    {children}
                  </div>
                </main>
              </div>
            </div>
          </BillingGate>
        </MfaGate>
      </FirmProvider>
    </SessionProvider>
  );
}
