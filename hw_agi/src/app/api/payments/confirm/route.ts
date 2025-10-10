import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) return NextResponse.redirect(new URL('/login', request.url));

    // Update Clerk user metadata to mark as pro
    const client = await clerkClient();
    await client.users.updateUserMetadata(userId, {
      publicMetadata: {
        isPro: true,
        upgradedAt: new Date().toISOString()
      }
    });

    return NextResponse.redirect(new URL('/dashboard?upgraded=1', request.url));
  } catch (e) {
    return NextResponse.redirect(new URL('/dashboard?upgradeError=1', request.url));
  }
}


