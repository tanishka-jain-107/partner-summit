import { NextRequest, NextResponse } from "next/server";
import { RECAP_ACCESS_COOKIE } from "@/lib/recapAccess";

export async function POST(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/access", request.url), { status: 303 });
  response.cookies.set({
    name: RECAP_ACCESS_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
