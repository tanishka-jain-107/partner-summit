import { NextRequest, NextResponse } from "next/server";
import { sendRecapAccessOtpEmail } from "@/lib/email/sendRecapAccessOtpEmail";
import { getRecapEligibility, isHubSpotRecapAccessConfigured } from "@/lib/hubspot/recapAccess";
import { generateOtp, hashValue, normalizeEmail, OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS } from "@/lib/otp";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { isSupabaseAdminConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { validateTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

function validEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email) && email.length <= 254;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    const captchaToken = String(body.captchaToken ?? "");

    if (!validEmail(email)) {
      return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 });
    }
    if (!isSupabaseAdminConfigured() || !isHubSpotRecapAccessConfigured()) {
      return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 503 });
    }

    const ip = getClientIp(request);
    const [emailAllowedByRateLimit, ipAllowedByRateLimit] = await Promise.all([
      checkRateLimit(`recap-otp-send:email:${email}`, 5, 3_600),
      checkRateLimit(`recap-otp-send:ip:${ip}`, 100, 3_600),
    ]);
    if (!emailAllowedByRateLimit || !ipAllowedByRateLimit) {
      return NextResponse.json({ success: false, error: "Too many requests. Please try again later." }, { status: 429 });
    }

    const captcha = await validateTurnstile(captchaToken, request);
    if (!captcha.configured) {
      console.error("Turnstile is not configured for recap access.");
      return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 503 });
    }
    if (!captcha.success) {
      const error = captcha.reason === "hostname-mismatch"
        ? "Human verification succeeded, but this website address is not approved for recap access yet."
        : "Please complete the human verification and try again.";
      return NextResponse.json({ success: false, error }, { status: 400 });
    }

    const eligibility = await getRecapEligibility(email);
    if (eligibility.status === "unavailable") {
      return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 503 });
    }
    if (eligibility.status === "denied") {
      return NextResponse.json(
        { success: false, error: "This email address is not authorised to view the recap." },
        { status: 403 }
      );
    }

    const { data: existing, error: existingError } = await supabaseAdmin
      .from("recap_access_otps")
      .select("last_sent_at")
      .eq("email", email)
      .maybeSingle();
    if (existingError) throw existingError;

    if (existing?.last_sent_at) {
      const waitMs = OTP_RESEND_COOLDOWN_MS - (Date.now() - new Date(existing.last_sent_at).getTime());
      if (waitMs > 0) {
        return NextResponse.json(
          { success: false, error: `Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code.` },
          { status: 429 }
        );
      }
    }

    const code = generateOtp();
    const now = new Date();
    const { error: upsertError } = await supabaseAdmin.from("recap_access_otps").upsert(
      {
        email,
        code_hash: hashValue(`${email}:${code}`),
        expires_at: new Date(now.getTime() + OTP_TTL_MS).toISOString(),
        attempts: 0,
        last_sent_at: now.toISOString(),
      },
      { onConflict: "email" }
    );
    if (upsertError) throw upsertError;

    const emailResult = await sendRecapAccessOtpEmail(email, code);
    if (!emailResult.success) {
      return NextResponse.json({ success: false, error: emailResult.error || "We could not send the code." }, { status: 502 });
    }

    return NextResponse.json({ success: true, message: "Verification code sent." });
  } catch (error) {
    console.error("Recap OTP send failed:", error);
    return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 500 });
  }
}
