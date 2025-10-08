import { NextResponse } from "next/server";
import { updateUserCanvasConnection, findUserById, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  try {
    // Use Next.js cookies() function to get authentication token
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    
    console.log('POST - Token found:', !!token);

    if (!token) {
      console.log('POST - No token found, returning 401');
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Verify the token
    const authUser = verifyAuthToken(token);
    console.log('POST - Auth user:', authUser);
    
    if (!authUser) {
      console.log('POST - Token verification failed, returning 401');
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

    // Update user's Canvas connection
    const success = updateUserCanvasConnection(authUser.userId, canvasUrl, apiToken);
    
    if (!success) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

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
    // Use Next.js cookies() function to get authentication token
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    
    console.log('GET - Token found:', !!token);

    if (!token) {
      console.log('GET - No token found, returning 401');
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Verify the token
    const authUser = verifyAuthToken(token);
    console.log('GET - Auth user:', authUser);
    
    if (!authUser) {
      console.log('GET - Token verification failed, returning 401');
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // Get user's current Canvas connection status
    const user = findUserById(authUser.userId);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({
      connected: !!(user.canvasUrl && user.canvasApiToken),
      canvasUrl: user.canvasUrl || null,
      connectedAt: user.canvasConnectedAt || null
    });
    
  } catch (e) {
    console.error("Canvas status error:", e);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
} 