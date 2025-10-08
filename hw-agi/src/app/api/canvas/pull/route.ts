import { NextResponse } from "next/server";
import { findUserById, verifyAuthToken } from "@/lib/users";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  try {
    const { courseId, forceRefresh = false, includeModules = true, includeAssignments = true, includePdfs = true, includeVideos = true } = await request.json();

    if (!courseId) {
      return NextResponse.json({ error: "Course ID is required" }, { status: 400 });
    }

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
    if (!user || !user.canvasUrl || !user.canvasApiToken) {
      return NextResponse.json({ error: "Canvas not connected" }, { status: 400 });
    }

    // Call backend API for Canvas pull
    const backendUrl = process.env.BACKEND_API_URL || 'http://localhost:8000';
    const pullResponse = await fetch(`${backendUrl}/api/canvas/pull`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user.canvasApiToken}` // Pass Canvas token to backend
      },
      body: JSON.stringify({
        course_id: courseId,
        force_refresh: forceRefresh,
        include_modules: includeModules,
        include_assignments: includeAssignments,
        include_pdfs: includePdfs,
        include_videos: includeVideos
      })
    });

    if (!pullResponse.ok) {
      const errorData = await pullResponse.json();
      return NextResponse.json({ error: errorData.detail || "Canvas pull failed" }, { status: pullResponse.status });
    }

    const result = await pullResponse.json();
    return NextResponse.json(result);

  } catch (e) {
    console.error("Canvas pull error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get('courseId');

    if (!courseId) {
      return NextResponse.json({ error: "Course ID is required" }, { status: 400 });
    }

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
    if (!user || !user.canvasUrl || !user.canvasApiToken) {
      return NextResponse.json({ error: "Canvas not connected" }, { status: 400 });
    }

    // Call backend API for course status
    const backendUrl = process.env.BACKEND_API_URL || 'http://localhost:8000';
    const statusResponse = await fetch(`${backendUrl}/api/canvas/courses/${courseId}/status`, {
      headers: {
        'Authorization': `Bearer ${user.canvasApiToken}`
      }
    });

    if (!statusResponse.ok) {
      const errorData = await statusResponse.json();
      return NextResponse.json({ error: errorData.detail || "Failed to get course status" }, { status: statusResponse.status });
    }

    const result = await statusResponse.json();
    return NextResponse.json(result);

  } catch (e) {
    console.error("Canvas status error:", e);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
