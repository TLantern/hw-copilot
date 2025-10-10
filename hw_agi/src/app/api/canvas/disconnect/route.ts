import { NextResponse } from "next/server";
import { updateUserCanvasConnection, findUserById, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;

    if (!token) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const authUser = verifyAuthToken(token);
    if (!authUser) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    // Clear Canvas connection
    const success = updateUserCanvasConnection(authUser.userId, "", "");
    
    if (!success) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, message: "Canvas disconnected successfully" });
    
  } catch (e) {
    console.error("Canvas disconnect error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
} 