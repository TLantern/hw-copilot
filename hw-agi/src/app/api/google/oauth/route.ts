import { NextRequest, NextResponse } from "next/server";
import { google } from 'googleapis';

// OAuth 2.0 configuration
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/api/google/oauth/callback`
);

// Generate OAuth URL
export async function GET(request: NextRequest) {
  try {
    const scopes = [
      'https://www.googleapis.com/auth/documents',
      'https://www.googleapis.com/auth/drive'
    ];

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent', // Force consent screen to get refresh token
      response_type: 'code', // Explicitly set response type
      include_granted_scopes: true
    });

    return NextResponse.json({
      success: true,
      authUrl: authUrl
    });
  } catch (error) {
    console.error('OAuth URL generation error:', error);
    return NextResponse.json({
      success: false,
      error: 'Failed to generate OAuth URL'
    }, { status: 500 });
  }
}

// Handle OAuth callback
export async function POST(request: NextRequest) {
  try {
    const { code } = await request.json();

    if (!code) {
      return NextResponse.json({
        success: false,
        error: 'Authorization code is required'
      }, { status: 400 });
    }

    // Exchange code for tokens
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    // Test the connection by creating a simple document
    const docs = google.docs({ version: 'v1', auth: oauth2Client });
    
    const testDoc = await docs.documents.create({
      requestBody: {
        title: 'HW Copilot Test Document'
      }
    });

    return NextResponse.json({
      success: true,
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expiry_date: tokens.expiry_date
      },
      testDocumentId: testDoc.data.documentId,
      message: 'OAuth authentication successful!'
    });

  } catch (error) {
    console.error('OAuth callback error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'OAuth authentication failed'
    }, { status: 500 });
  }
}
