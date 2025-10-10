import { NextRequest, NextResponse } from "next/server";
import { google } from 'googleapis';

export async function POST(request: NextRequest) {
  try {
    const { title, content, googleTokens } = await request.json();

    if (!title || !content || !googleTokens) {
      return NextResponse.json({
        success: false,
        error: 'Title, content, and Google tokens are required'
      }, { status: 400 });
    }

    // Initialize Google Docs API with OAuth tokens
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/api/google/oauth/callback`
    );
    
    // Set the credentials using the provided tokens
    oauth2Client.setCredentials({
      access_token: googleTokens.access_token,
      refresh_token: googleTokens.refresh_token,
      expiry_date: googleTokens.expiry_date
    });
    
    const auth = oauth2Client;
    const docs = google.docs({ version: 'v1', auth });

    // Create a new Google Doc
    const createResponse = await docs.documents.create({
      requestBody: {
        title: title
      }
    });

    if (!createResponse.data.documentId) {
      throw new Error('Failed to create document - no document ID returned');
    }

    const documentId = createResponse.data.documentId;

    // Add content to the document
    await docs.documents.batchUpdate({
      documentId: documentId,
      requestBody: {
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: content
            }
          }
        ]
      }
    });

    // Generate the document URL
    const documentUrl = `https://docs.google.com/document/d/${documentId}/edit`;

    return NextResponse.json({
      success: true,
      documentId: documentId,
      documentUrl: documentUrl,
      message: 'Google Doc created successfully'
    });

  } catch (error) {
    console.error('Google Docs creation error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to create Google Doc'
    }, { status: 500 });
  }
}
