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
    const { canvasUrl, apiToken } = await request.json();
    
    if (!canvasUrl || !apiToken) {
      return NextResponse.json({ error: "Canvas URL and API token are required" }, { status: 400 });
    }

    // Validate Canvas URL format
    try {
      new URL(canvasUrl);
    } catch {
      return NextResponse.json({ error: "Invalid Canvas URL format" }, { status: 400 });
    }

    // Store Canvas credentials securely in Clerk metadata
    const client = await clerkClient();
    await client.users.updateUserMetadata(user.id, {
      publicMetadata: {
        ...user.publicMetadata,
        canvasUrl: canvasUrl,
        canvasApiToken: apiToken,
        canvasConnectedAt: new Date().toISOString()
      }
    });

    return NextResponse.json({ 
      ok: true, 
      message: "Canvas account connected successfully" 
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