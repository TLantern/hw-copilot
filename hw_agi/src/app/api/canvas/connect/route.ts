import { NextResponse } from "next/server";
import { currentUser as getCurrentUser } from "@clerk/nextjs/server";
import { clerkClient } from "@clerk/nextjs/server";

export async function POST(request: Request) {
  try {
    // Get Clerk authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Parse request body
    const { canvasUrl } = await request.json();
    
    if (!canvasUrl) {
      return NextResponse.json({ error: "Canvas URL is required" }, { status: 400 });
    }

    // Validate Canvas URL format
    try {
      new URL(canvasUrl);
    } catch {
      return NextResponse.json({ error: "Invalid Canvas URL format" }, { status: 400 });
    }

    // Store Canvas URL in user metadata (OAuth will handle the token)
    const client = await clerkClient();
    await client.users.updateUserMetadata(user.id, {
      publicMetadata: {
        ...user.publicMetadata,
        canvasUrl: canvasUrl
      }
    });

    // Return OAuth URL for Canvas connection
    const backendUrl = process.env.BACKEND_API_URL || 'http://localhost:8000';
    const oauthUrl = `${backendUrl}/api/connect/canvas?user_id=${user.id}&canvas_url=${encodeURIComponent(canvasUrl)}`;

    return NextResponse.json({ 
      ok: true, 
      oauthUrl: oauthUrl,
      message: "Redirect to Canvas OAuth" 
    });
    
  } catch (e) {
    console.error("Canvas connection error:", e);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function GET(request: Request) {
  try {
    // Get Clerk authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    return NextResponse.json({
      connected: !!(user.publicMetadata?.canvasUrl && user.publicMetadata?.canvasApiToken),
      canvasUrl: user.publicMetadata?.canvasUrl || null,
      connectedAt: user.publicMetadata?.canvasConnectedAt || null
    });
    
  } catch (e) {
    console.error("Canvas status error:", e);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
} 