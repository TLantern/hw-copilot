import { NextRequest, NextResponse } from "next/server";
import { currentUser as getCurrentUser, clerkClient } from "@clerk/nextjs/server";

export async function POST(request: NextRequest) {
  try {
    // Get Clerk authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const currentEssayCount = (user.publicMetadata?.essayCount as number) || 0;
    const newEssayCount = currentEssayCount + 1;

    // Update user metadata in Clerk
    const client = await clerkClient();
    await client.users.updateUserMetadata(user.id, {
      publicMetadata: {
        ...user.publicMetadata,
        essayCount: newEssayCount
      }
    });

    console.log(`✅ Updated essay count for user ${user.id}: ${currentEssayCount} → ${newEssayCount}`);

    return NextResponse.json({
      success: true,
      essayCount: newEssayCount
    });

  } catch (error) {
    console.error('Essay count increment error:', error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

