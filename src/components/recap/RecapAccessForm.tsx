"use client";

import Script from "next/script";
import { useLayoutEffect, useState } from "react";

const HUBSPOT_PORTAL_ID = "48825129";
const HUBSPOT_FORM_ID = "8149c3d4-b68c-4edf-a6a2-6dcf7b474c2a";

type HubSpotFormEvent = Event & {
  detail?: {
    formId?: string;
  };
};

function safeDestination(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/recap";
  return value;
}

export default function RecapAccessForm() {
  const [isSubmitted, setIsSubmitted] = useState(false);

  // The current HubSpot embed dispatches this global event after HubSpot has
  // accepted a submission. Register before its script is allowed to load so a
  // fast submission cannot race the listener.
  useLayoutEffect(() => {
    const handleSubmit = (event: Event) => {
      const { formId } = (event as HubSpotFormEvent).detail ?? {};
      if (formId !== HUBSPOT_FORM_ID) return;

      setIsSubmitted(true);
      const destination = safeDestination(new URLSearchParams(window.location.search).get("next"));
      window.setTimeout(() => window.location.assign(destination), 900);
    };

    window.addEventListener("hs-form-event:on-submission:success", handleSubmit);
    return () => window.removeEventListener("hs-form-event:on-submission:success", handleSubmit);
  }, []);

  return (
    <section className="mx-auto flex min-h-[calc(100vh-16rem)] max-w-[80rem] items-center px-6 py-32">
      <div className="grid w-full overflow-hidden border border-rule bg-white shadow-sm lg:grid-cols-[1fr_.9fr]">
        <div className="bg-teal-dark px-7 py-12 text-cream sm:px-12 lg:py-16">
          <p className="text-micro font-semibold uppercase tracking-[.18em] text-cyan-soft">Odyssey 2026</p>
          <h1 className="mt-5 max-w-[12ch] font-display text-h1 text-white">The recap is ready.</h1>
          <p className="mt-6 max-w-[40ch] text-body leading-relaxed text-cream/75">
            Share your work details to revisit the people, ideas and moments from Partner Summit ’26.
          </p>
          <div className="mt-12 border-t border-white/15 pt-6 text-small leading-relaxed text-cream/65">
            Please use your business email address. Your details are securely managed by HubSpot so the marketing team can follow up with you.
          </div>
        </div>

        <div className="px-7 py-12 sm:px-12 lg:py-16">
          <p className="text-micro font-semibold uppercase text-orange-deep">Recap access</p>
          <h2 className="mt-3 font-display text-h2 text-teal-dark">Tell us where to reach you</h2>
          <p className="mt-3 text-small leading-relaxed text-muted">
            Complete this short form with your business email to continue to the recap.
          </p>

          {isSubmitted && (
            <p className="mt-6 border-l-2 border-cyan-bright bg-panel-cyan px-4 py-3 text-small text-ink" role="status">
              Thanks — taking you to the recap now.
            </p>
          )}

          <div className="mt-7 min-h-48" aria-busy={isSubmitted}>
            <Script
              src={`https://js-na2.hsforms.net/forms/embed/${HUBSPOT_PORTAL_ID}.js`}
              strategy="afterInteractive"
            />
            <div
              className="hs-form-frame"
              data-region="na2"
              data-form-id={HUBSPOT_FORM_ID}
              data-portal-id={HUBSPOT_PORTAL_ID}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
