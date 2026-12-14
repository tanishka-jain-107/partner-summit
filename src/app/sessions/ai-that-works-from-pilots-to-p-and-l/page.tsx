import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import HubspotForm from "@/components/sessions/HubspotForm";

export const metadata: Metadata = {
  title: "AI That Works: From Pilots to P&L | Odyssey 2026",
  description:
    "A candid discussion about moving AI beyond promising pilots: confronting total cost, data readiness, operating-model change and a real measure of business value.",
};

export default function PilotToPnlPage() {
  return (
    <>
      <PageHeader
        kicker="Session recording"
        title="AI That Works: From Pilots to P&L"
        description="Enter your email to watch the full panel."
      />
      <div className="mx-auto max-w-[40rem] px-6 py-12 lg:py-20">
        <HubspotForm portalId="48825129" formId="8149c3d4-b68c-4edf-a6a2-6dcf7b474c2a" region="na2" />
      </div>
    </>
  );
}
