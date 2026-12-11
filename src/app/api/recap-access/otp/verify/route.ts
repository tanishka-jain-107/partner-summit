import { NextRequest, NextResponse } from "next/server";
import { getRecapEligibility, isHubSpotRecapAccessConfigured } from "@/lib/hubspot/recapAccess";
import { hashValue, normalizeEmail, OTP_MAX_ATTEMPTS } from "@/lib/otp";
import { createRecapAccessToken, RECAP_ACCESS_COOKIE, RECAP_ACCESS_SESSION_SECONDS } from "@/lib/recapAccess";
import { isSupabaseAdminConfigured, supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function validEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email) && email.length <= 254;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body.email);
    const code = String(body.code ?? "").trim();

    if (!validEmail(email) || !/^\d{6}$/.test(code)) {
      return NextResponse.json({ success: false, error: "Enter the six-digit code from your email." }, { status: 400 });
    }
    if (!isSupabaseAdminConfigured() || !isHubSpotRecapAccessConfigured()) {
      return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 503 });
    }

    // A contact can be revoked in HubSpot between requesting and entering a code.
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

    const { data: otp, error: readError } = await supabaseAdmin
      .from("recap_access_otps")
      .select("code_hash, expires_at, attempts")
      .eq("email", email)
      .maybeSingle();
    if (readError) throw readError;
    if (!otp) {
      return NextResponse.json({ success: false, error: "Request a verification code first." }, { status: 400 });
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      return NextResponse.json({ success: false, error: "Too many incorrect attempts. Request a new code." }, { status: 429 });
    }
    if (new Date(otp.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ success: false, error: "This code has expired. Request a new one." }, { status: 400 });
    }

    const expectedHash = hashValue(`${email}:${code}`);
    if (expectedHash !== otp.code_hash) {
      const attempts = otp.attempts + 1;
      const { error: updateError } = await supabaseAdmin
        .from("recap_access_otps")
        .update({ attempts })
        .eq("email", email)
        .eq("attempts", otp.attempts)
        .eq("code_hash", otp.code_hash);
      if (updateError) throw updateError;

      const remaining = OTP_MAX_ATTEMPTS - attempts;
      return NextResponse.json(
        { success: false, error: remaining > 0 ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} left.` : "Too many incorrect attempts. Request a new code." },
        { status: 400 }
      );
    }

    // Atomically burn the code. A second concurrent verification sees no updated row.
    const { data: consumed, error: consumeError } = await supabaseAdmin
      .from("recap_access_otps")
      .update({ attempts: OTP_MAX_ATTEMPTS })
      .eq("email", email)
      .eq("attempts", otp.attempts)
      .eq("code_hash", otp.code_hash)
      .select("email")
      .maybeSingle();
    if (consumeError) throw consumeError;
    if (!consumed) {
      return NextResponse.json({ success: false, error: "This code has already been used. Request a new one." }, { status: 400 });
    }

    const response = NextResponse.json({ success: true });
    response.cookies.set({
      name: RECAP_ACCESS_COOKIE,
      value: await createRecapAccessToken(email),
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: RECAP_ACCESS_SESSION_SECONDS,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Recap OTP verification failed:", error);
    return NextResponse.json({ success: false, error: "Access verification is temporarily unavailable." }, { status: 500 });
  }
}
