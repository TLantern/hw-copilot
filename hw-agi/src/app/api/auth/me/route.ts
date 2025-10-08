import { NextResponse } from "next/server";
import { findUserById, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function GET() {
  try {
    // Get authentication token from cookies
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Verify the token
    const authUser = verifyAuthToken(token);
    
    if (!authUser) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    // Get user details
    const user = findUserById(authUser.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Return user info (excluding sensitive data)
    return NextResponse.json({
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      canvasConnected: !!(user.canvasUrl && user.canvasApiToken),
      canvasUrl: user.canvasUrl,
      canvasConnectedAt: user.canvasConnectedAt
    });
    
  } catch (e) {
    console.error("Get user info error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
} 