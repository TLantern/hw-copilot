import { NextResponse } from "next/server";

export async function POST() {
  try {
    const response = NextResponse.json({ ok: true, message: "Logged out successfully" });
    
    // Clear the authentication cookie
    response.cookies.set("token", "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(0) // Set expiry to past date to delete the cookie
    });
    
    return response;
  } catch (e) {
    console.error("Logout error:", e);
    return NextResponse.json({ error: "Logout failed" }, { status: 500 });
  }
}
