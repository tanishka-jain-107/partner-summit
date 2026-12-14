"use client";

import Script from "next/script";

declare global {
  interface Window {
    hbspt?: { forms: { create: (options: Record<string, unknown>) => void } };
  }
}

type Props = { portalId: string; formId: string; region: string };

// Post-submit behaviour (redirect to the video) is configured in the HubSpot form settings.
export default function HubspotForm({ portalId, formId, region }: Props) {
  const target = `hs-form-${formId}`;
  return (
    <>
      <div id={target} />
      <Script
        src={`https://js-${region}.hsforms.net/forms/embed/v2.js`}
        onReady={() => {
          const mount = document.getElementById(target);
          if (!mount || !window.hbspt) return;
          mount.innerHTML = ""; // onReady re-fires on client navigation; avoid a duplicate form
          window.hbspt.forms.create({ region, portalId, formId, target: `#${target}` });
        }}
      />
    </>
  );
}
