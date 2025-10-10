import { NextRequest, NextResponse } from "next/server";
import { markUserPro, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    if (!token) return NextResponse.redirect(new URL('/login', request.url));

    const auth = verifyAuthToken(token);
    if (!auth) return NextResponse.redirect(new URL('/login', request.url));

    // Optionally verify session_id with Stripe if needed
    markUserPro(auth.userId);
    return NextResponse.redirect(new URL('/dashboard?upgraded=1', request.url));
  } catch (e) {
    return NextResponse.redirect(new URL('/dashboard?upgradeError=1', request.url));
  }
}


