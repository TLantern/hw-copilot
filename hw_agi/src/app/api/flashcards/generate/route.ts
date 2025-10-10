import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyAuthToken, findUserById } from '@/lib/users';

interface FlashcardRequest {
  assignmentId: string;
  assignment: {
    id: string;
    name: string;
    course_name: string;
    course_code: string;
    description?: string;
  };
  courseId: string;
}

interface CourseContent {
  modules: any[];
  pages: any[];
  files: any[];
  quizzes: any[];
}

interface Flashcard {
  id: string;
  front: string;
  back: string;
  category: 'definition' | 'concept' | 'example' | 'formula' | 'code';
  difficulty: 'easy' | 'medium' | 'hard';
}

export async function POST(request: NextRequest) {
  try {
    // Get authentication token from cookies
    const cookieStore = await cookies();
    const token = cookieStore.get('token')?.value;
    
    if (!token) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Authentication required' 
        },
        { status: 401 }
      );
    }

    // Verify the token
    const authUser = verifyAuthToken(token);
    if (!authUser) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Invalid authentication token' 
        },
        { status: 401 }
      );
    }

    // Get user's Canvas credentials from database
    const user = findUserById(authUser.userId);
    if (!user || !user.canvasUrl || !user.canvasApiToken) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Canvas credentials not found. Please connect your Canvas account first.' 
        },
        { status: 400 }
      );
    }

    const body: FlashcardRequest = await request.json();
    const { assignment, courseId } = body;

    // Step 1: Use data retrieval action to get course content
    const courseContent = await retrieveCourseContentWithAction(courseId, user.canvasApiToken, user.canvasUrl, assignment);
    
    // Step 2: Generate flashcards directly from retrieved content
    const flashcards = await generateFlashcardsWithRetrieval(courseContent, assignment);

    // Create a summary of resources used
    const resourceSummary = createResourceSummary(courseContent, assignment);

    return NextResponse.json({
      success: true,
      flashcards,
      metadata: {
        contentRetrieved: courseContent.length,
        flashcardsGenerated: flashcards.length,
        model: 'gpt-4o',
        method: 'data_retrieval_action',
        resourcesUsed: resourceSummary
      }
    });

  } catch (error) {
    console.error('Flashcard generation error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to generate flashcards',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

// New function using data retrieval action
async function retrieveCourseContentWithAction(courseId: string, canvasToken: string, canvasUrl: string, assignment: any): Promise<any[]> {
  try {
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    
    const prompt = `
I need to retrieve course content from Canvas for assignment: "${assignment.name}"

Course ID: ${courseId}
Canvas URL: ${canvasUrl}
Canvas Token: ${canvasToken}

Please use the data retrieval action to fetch relevant course materials including:
- Course modules and their content
- Pages and documents
- Files and resources
- Quizzes and assessments

Focus on content that would be relevant for studying this assignment: "${assignment.name}"

Return the retrieved content as a structured list of relevant materials.
`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are an expert at retrieving educational content from Canvas LMS. Use the data retrieval action to fetch course materials.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        tools: [
          {
            type: 'function',
            function: {
              name: 'retrieve_canvas_content',
              description: 'Retrieve course content from Canvas LMS',
              parameters: {
                type: 'object',
                properties: {
                  courseId: {
                    type: 'string',
                    description: 'Canvas course ID'
                  },
                  canvasUrl: {
                    type: 'string',
                    description: 'Canvas instance URL'
                  },
                  canvasToken: {
                    type: 'string',
                    description: 'Canvas API token'
                  },
                  contentTypes: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Types of content to retrieve (modules, pages, files, quizzes)'
                  }
                },
                required: ['courseId', 'canvasUrl', 'canvasToken']
              }
            }
          }
        ],
        tool_choice: 'auto',
        temperature: 0.3,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    console.log('Data retrieval response:', JSON.stringify(data, null, 2));
    
    // Extract retrieved content from the response
    if (data.choices && data.choices[0]?.message?.tool_calls) {
      // Handle tool calls for data retrieval
      const toolCalls = data.choices[0].message.tool_calls;
      // Process the retrieved data
      return await processRetrievedContent(toolCalls, courseId, canvasToken, canvasUrl, assignment);
    } else {
      // Fallback to assignment description
      return [{
        type: 'assignment',
        content: assignment.name,
        body: assignment.description || 'No description available'
      }];
    }

  } catch (error) {
    console.error('Error retrieving course content:', error);
    // Fallback to assignment description
    return [{
      type: 'assignment',
      content: assignment.name,
      body: assignment.description || 'No description available'
    }];
  }
}

// Process retrieved content from tool calls
async function processRetrievedContent(toolCalls: any[], courseId: string, canvasToken: string, canvasUrl: string, assignment: any): Promise<any[]> {
  const allContent: any[] = [];
  const processedItems = new Set<string>(); // Track processed items to prevent duplicates
  
  // Use comprehensive content fetching for better results (single source)
  const comprehensiveContent = await fetchComprehensiveCourseContent(courseId, canvasToken, canvasUrl, assignment);
  
  // Add content with deduplication at source level
  for (const item of comprehensiveContent) {
    const itemId = createItemIdentifier(item);
    if (!processedItems.has(itemId)) {
      processedItems.add(itemId);
      allContent.push(item);
    } else {
      console.log(`⏭️  Skipping duplicate at source: ${item.name || item.title || 'Untitled'} (${item.type})`);
    }
  }
  
  // Log what was fetched from Canvas
  const contentTypes = ['modules', 'pages', 'assignments']; // Default content types
  console.log(`Canvas API calls made for content types: ${contentTypes.join(', ')}`);
  console.log(`Total items fetched from Canvas: ${allContent.length}`);
  
  // Filter content by unit/assignment relevance
  const filteredContent = filterContentByUnit(allContent, assignment);
  console.log(`Content items after filtering: ${filteredContent.length}`);
  
  // Process external links ONLY from filtered relevant modules
  try {
    const externalContent = await processExternalLinksFromRelevantModules(filteredContent, assignment);
    filteredContent.push(...externalContent);
    console.log(`Added ${externalContent.length} external link contents from relevant modules`);
  } catch (error) {
    console.error('Error processing external links from relevant modules:', error);
  }
  
  return filteredContent;
}

// Deduplicate content to prevent processing the same module/quiz multiple times
function deduplicateContent(content: any[], processedItems: Set<string>): any[] {
  const deduplicatedContent: any[] = [];
  const seenItems = new Set<string>();
  
  console.log(`🔄 Deduplicating ${content.length} content items...`);
  
  for (const item of content) {
    // Create a unique identifier for each item
    const itemId = createItemIdentifier(item);
    
    if (seenItems.has(itemId)) {
      console.log(`⏭️  Skipping duplicate: ${item.name || item.title || 'Untitled'} (${item.type})`);
      continue;
    }
    
    seenItems.add(itemId);
    processedItems.add(itemId);
    deduplicatedContent.push(item);
  }
  
  const duplicatesRemoved = content.length - deduplicatedContent.length;
  if (duplicatesRemoved > 0) {
    console.log(`✅ Removed ${duplicatesRemoved} duplicate items`);
  }
  
  return deduplicatedContent;
}

// Create a unique identifier for content items
function createItemIdentifier(item: any): string {
  // Use ID if available, otherwise create a composite identifier
  if (item.id) {
    return `${item.type || 'unknown'}_${item.id}`;
  }
  
  // For items without IDs, use name + type + url as identifier
  const name = item.name || item.title || 'untitled';
  const type = item.type || 'unknown';
  const url = item.url || '';
  
  return `${type}_${name}_${url}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
}

// Search specifically for unit-related content (optimized for token usage)
async function searchForUnitSpecificContent(courseId: string, canvasToken: string, canvasUrl: string, assignment: any): Promise<any[]> {
  const assignmentName = assignment.name.toLowerCase();
  const unitMatch = assignmentName.match(/(unit|chapter|module|section)\s*(\d+)/i);
  const unitNumber = unitMatch ? unitMatch[2] : null;
  
  if (!unitNumber) return [];
  
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };
  
  const unitSpecificContent: any[] = [];
  
  try {
    // STRICT SEARCH: Only search for exact unit patterns
    const searchTerms = [
      `unit ${unitNumber}`,
      `chapter ${unitNumber}`,
      `module ${unitNumber}`,
      `section ${unitNumber}`
    ];
    
    for (const searchTerm of searchTerms) {
      try {
        // Search in pages (limit to 10 results)
        const pagesResponse = await fetch(
          `${canvasUrl}/api/v1/courses/${courseId}/pages?search_term=${encodeURIComponent(searchTerm)}&per_page=10`,
          { headers }
        );
        if (pagesResponse.ok) {
          const pages = await pagesResponse.json();
          unitSpecificContent.push(...pages.map((page: any) => ({ ...page, _searchTerm: searchTerm, _contentType: 'page' })));
        }
        
        // Search in modules (limit to 5 results)
        const modulesResponse = await fetch(
          `${canvasUrl}/api/v1/courses/${courseId}/modules?search_term=${encodeURIComponent(searchTerm)}&per_page=5&include[]=items`,
          { headers }
        );
        if (modulesResponse.ok) {
          const modules = await modulesResponse.json();
          unitSpecificContent.push(...modules.map((module: any) => ({ ...module, _searchTerm: searchTerm, _contentType: 'module' })));
        }
        
      } catch (error) {
        console.error(`Error searching for ${searchTerm}:`, error);
      }
    }
    
    return unitSpecificContent;
  } catch (error) {
    console.error('Error in unit-specific search:', error);
    return [];
  }
}

// Fetch actual Canvas content
async function fetchCanvasContent(courseId: string, canvasToken: string, canvasUrl: string, contentType: string): Promise<any[]> {
  const baseUrl = `${canvasUrl}/api/v1/courses/${courseId}`;
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };

  let endpoint = '';
  switch (contentType) {
    case 'modules':
      endpoint = `${baseUrl}/modules?per_page=100&include[]=items&include[]=content_details`;
      break;
    case 'pages':
      endpoint = `${baseUrl}/pages?per_page=100&include[]=body&include[]=content&include[]=description`;
      break;
    case 'files':
      endpoint = `${baseUrl}/files?per_page=100&include[]=usage_rights`;
      break;
    case 'quizzes':
      endpoint = `${baseUrl}/quizzes?per_page=100&include[]=description`;
      break;
    case 'assignments':
      endpoint = `${baseUrl}/assignments?per_page=100&include[]=description`;
      break;
    case 'discussions':
      endpoint = `${baseUrl}/discussion_topics?per_page=100&include[]=message`;
      break;
    default:
      return [];
  }

  try {
    const response = await fetch(endpoint, { headers });
    if (!response.ok) {
      throw new Error(`Canvas API error: ${response.status}`);
    }
    
    const data = await response.json();
    const items = Array.isArray(data) ? data : [];
    console.log(`Fetched ${items.length} ${contentType} from Canvas`);
    return items;
  } catch (error) {
    console.error(`Error fetching ${contentType}:`, error);
    return [];
  }
}

// Fetch full page content using Canvas Pages API
async function fetchFullPageContent(courseId: string, canvasToken: string, canvasUrl: string, pageUrl: string): Promise<any> {
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };

  try {
    const endpoint = `${canvasUrl}/api/v1/courses/${courseId}/pages/${encodeURIComponent(pageUrl)}?include[]=body&include[]=content&include[]=description`;
    console.log(`🌐 Fetching page content from: ${endpoint}`);
    const response = await fetch(endpoint, { headers });
    
    if (!response.ok) {
      console.warn(`❌ Failed to fetch page content for ${pageUrl}: ${response.status} ${response.statusText}`);
      return null;
    }
    
    const pageData = await response.json();
    console.log(`✅ Fetched full content for page: ${pageData.title || pageUrl}`);
    console.log(`📊 Page data keys: ${Object.keys(pageData).join(', ')}`);
    console.log(`📝 Body content length: ${pageData.body ? pageData.body.length : 'null'}`);
    
    // If body is empty, try to get content from other fields
    if (!pageData.body || pageData.body.length === 0) {
      console.log(`⚠️  Page body is empty, checking other content fields...`);
      if (pageData.content) {
        pageData.body = pageData.content;
        console.log(`📄 Using 'content' field as body (${pageData.content.length} chars)`);
      } else if (pageData.description) {
        pageData.body = pageData.description;
        console.log(`📄 Using 'description' field as body (${pageData.description.length} chars)`);
      } else {
        console.log(`❌ No content found in any field for page: ${pageData.title || pageUrl}`);
      }
    }
    
    return pageData;
  } catch (error) {
    console.error(`❌ Error fetching page content for ${pageUrl}:`, error);
    return null;
  }
}

// Crawl page content for additional links and embedded content
async function crawlPageForContent(pageData: any, courseId: string, canvasToken: string, canvasUrl: string): Promise<any[]> {
  const crawledContent: any[] = [];
  
  if (!pageData.body) {
    return crawledContent;
  }
  
  try {
    console.log(`🕷️  Crawling page content: ${pageData.title || 'Untitled'}`);
    
    // Extract all links from the page body
    const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi;
    const linkMatches = pageData.body.match(linkRegex);
    
    if (linkMatches) {
      console.log(`   🔗 Found ${linkMatches.length} links in page content`);
      
      for (const linkMatch of linkMatches) {
        const hrefMatch = linkMatch.match(/href=["']([^"']+)["']/);
        const textMatch = linkMatch.match(/>([^<]*)</);
        
        if (hrefMatch) {
          const href = hrefMatch[1];
          const linkText = textMatch ? textMatch[1] : '';
          
          // Skip Canvas internal links
          if (href.includes('canvas.instructure.com') || href.includes('instructure.com')) {
            continue;
          }
          
          // Process external links
          if (href.startsWith('http')) {
            try {
              console.log(`   🌐 Processing external link: ${href}`);
              const linkContent = await fetchExternalLinkContent(href, linkText || pageData.title);
              if (linkContent) {
                linkContent._fromPageCrawl = true;
                linkContent._sourcePage = pageData.title;
                crawledContent.push(linkContent);
                console.log(`   ✅ Extracted ${linkContent.content_length} characters from external link`);
              }
            } catch (error) {
              console.error(`   ❌ Error processing external link ${href}:`, error);
            }
          }
        }
      }
    }
    
    // Extract embedded videos and media from page content
    const embeddedContent = await extractEmbeddedContentFromHTML(pageData.body, pageData.title);
    if (embeddedContent.length > 0) {
      crawledContent.push(...embeddedContent);
      console.log(`   📺 Found ${embeddedContent.length} embedded media items in page`);
    }
    
    // Extract file attachments and documents
    const fileContent = await extractFileAttachmentsFromPage(pageData, courseId, canvasToken, canvasUrl);
    if (fileContent.length > 0) {
      crawledContent.push(...fileContent);
      console.log(`   📄 Found ${fileContent.length} file attachments in page`);
    }
    
    // Extract text content and key information
    const textContent = extractTextContentFromHTML(pageData.body);
    console.log(`   🔍 Text extraction result: ${textContent.length} characters`);
    
    if (textContent.length > 50) { // Lowered threshold to catch more content
      crawledContent.push({
        type: 'page_text_content',
        title: `Text Content from ${pageData.title}`,
        description: 'Extracted text content from page',
        extracted_content: textContent,
        content_length: textContent.length,
        source: 'page_text_extraction',
        _sourcePage: pageData.title
      });
      console.log(`   📝 Extracted ${textContent.length} characters of text content`);
    } else {
      console.log(`   ⚠️  Text content too short (${textContent.length} chars), skipping...`);
      // Still add the page content even if text extraction is minimal
      if (pageData.body && pageData.body.length > 0) {
        crawledContent.push({
          type: 'page_text_content',
          title: `Raw Content from ${pageData.title}`,
          description: 'Raw page content (minimal text extraction)',
          extracted_content: pageData.body,
          content_length: pageData.body.length,
          source: 'raw_page_content',
          _sourcePage: pageData.title
        });
        console.log(`   📄 Added raw page content (${pageData.body.length} chars) as fallback`);
      }
    }
    
  } catch (error) {
    console.error(`Error crawling page content for ${pageData.title}:`, error);
  }
  
  return crawledContent;
}

// Extract embedded content from HTML
async function extractEmbeddedContentFromHTML(htmlContent: string, pageTitle: string): Promise<any[]> {
  const embeddedContent: any[] = [];
  
  try {
    // Extract iframe sources
    const iframeRegex = /<iframe[^>]+src=["']([^"']+)["'][^>]*>/gi;
    const iframeMatches = htmlContent.match(iframeRegex);
    
    if (iframeMatches) {
      for (const iframeMatch of iframeMatches) {
        const srcMatch = iframeMatch.match(/src=["']([^"']+)["']/);
        if (srcMatch) {
          const iframeSrc = srcMatch[1];
          console.log(`   📺 Found embedded iframe in page: ${iframeSrc}`);
          
          if (iframeSrc.includes('youtube.com') || iframeSrc.includes('youtu.be')) {
            const youtubeContent = await extractYouTubeContent(iframeSrc);
            if (youtubeContent) {
              youtubeContent._fromPageCrawl = true;
              youtubeContent._sourcePage = pageTitle;
              embeddedContent.push(youtubeContent);
            }
          } else if (iframeSrc.includes('vimeo.com')) {
            const vimeoContent = await extractVimeoContent(iframeSrc);
            if (vimeoContent) {
              vimeoContent._fromPageCrawl = true;
              vimeoContent._sourcePage = pageTitle;
              embeddedContent.push(vimeoContent);
            }
          }
        }
      }
    }
    
    // Extract video tags
    const videoRegex = /<video[^>]*>[\s\S]*?<\/video>/gi;
    const videoMatches = htmlContent.match(videoRegex);
    
    if (videoMatches) {
      for (const videoMatch of videoMatches) {
        const srcMatch = videoMatch.match(/src=["']([^"']+)["']/);
        if (srcMatch) {
          const videoSrc = srcMatch[1];
          console.log(`   🎥 Found video tag in page: ${videoSrc}`);
          
          embeddedContent.push({
            type: 'embedded_video',
            title: `Video from ${pageTitle}`,
            url: videoSrc,
            description: `Video found in page content`,
            source: 'page_video_tag',
            _fromPageCrawl: true,
            _sourcePage: pageTitle
          });
        }
      }
    }
    
  } catch (error) {
    console.error('Error extracting embedded content from HTML:', error);
  }
  
  return embeddedContent;
}

// Extract file attachments from page
async function extractFileAttachmentsFromPage(pageData: any, courseId: string, canvasToken: string, canvasUrl: string): Promise<any[]> {
  const fileContent: any[] = [];
  
  if (!pageData.body) {
    return fileContent;
  }
  
  try {
    // Look for file links in the page content
    const fileRegex = /<a[^>]+href=["']([^"']*\/files\/[^"']+)["'][^>]*>([^<]*)<\/a>/gi;
    const fileMatches = pageData.body.match(fileRegex);
    
    if (fileMatches) {
      for (const fileMatch of fileMatches) {
        const hrefMatch = fileMatch.match(/href=["']([^"']+)["']/);
        const textMatch = fileMatch.match(/>([^<]*)</);
        
        if (hrefMatch) {
          const fileUrl = hrefMatch[1];
          const fileName = textMatch ? textMatch[1] : 'Unknown File';
          
          console.log(`   📄 Found file attachment: ${fileName}`);
          
          fileContent.push({
            type: 'file_attachment',
            title: fileName,
            url: fileUrl,
            description: `File attachment from page: ${pageData.title}`,
            source: 'page_file_attachment',
            _fromPageCrawl: true,
            _sourcePage: pageData.title
          });
        }
      }
    }
    
  } catch (error) {
    console.error('Error extracting file attachments from page:', error);
  }
  
  return fileContent;
}

// Extract clean text content from HTML
function extractTextContentFromHTML(htmlContent: string): string {
  try {
    // Remove HTML tags and clean up
    let text = htmlContent
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]*>/g, ' ') // Remove HTML tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/\n\s*\n/g, '\n') // Remove empty lines
      .trim();
    
    return text;
  } catch (error) {
    console.error('Error extracting text content from HTML:', error);
    return '';
  }
}

// Fetch video content and closed captions from Canvas Media API
async function fetchVideoContentWithCaptions(courseId: string, canvasToken: string, canvasUrl: string): Promise<any[]> {
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };

  try {
    // First, discover media objects in the course
    const mediaEndpoint = `${canvasUrl}/api/v1/courses/${courseId}/media_objects`;
    const mediaResponse = await fetch(mediaEndpoint, { headers });
    
    if (!mediaResponse.ok) {
      console.warn(`Failed to fetch media objects: ${mediaResponse.status}`);
      return [];
    }
    
    const mediaObjects = await mediaResponse.json();
    console.log(`Found ${mediaObjects.length} media objects in course`);
    
    const videoContent: any[] = [];
    
    // Process each media object to get captions
    for (const mediaObj of mediaObjects.slice(0, 10)) { // Limit to 10 videos to avoid rate limits
      try {
        // Get media tracks (captions) for this media object
        const tracksEndpoint = `${canvasUrl}/api/v1/media_objects/${mediaObj.id}/media_tracks`;
        const tracksResponse = await fetch(tracksEndpoint, { headers });
        
        if (tracksResponse.ok) {
          const tracks = await tracksResponse.json();
          
          // Process caption tracks
          for (const track of tracks) {
            if (track.kind === 'captions' || track.kind === 'subtitles') {
              try {
                // Fetch the actual caption content
                const captionResponse = await fetch(track.content_url, { headers });
                if (captionResponse.ok) {
                  const captionText = await captionResponse.text();
                  const extractedText = extractCaptionText(captionText, track.content_format);
                  
                  videoContent.push({
                    type: 'video',
                    id: mediaObj.id,
                    title: mediaObj.title || 'Untitled Video',
                    description: mediaObj.description || '',
                    url: mediaObj.media_sources?.[0]?.url || '',
                    caption_text: extractedText,
                    caption_language: track.locale || 'en',
                    caption_format: track.content_format,
                    duration: mediaObj.duration || 0
                  });
                  
                  console.log(`Extracted captions for video: ${mediaObj.title || mediaObj.id}`);
                }
              } catch (captionError) {
                console.error(`Error fetching captions for track ${track.id}:`, captionError);
              }
            }
          }
        }
      } catch (trackError) {
        console.error(`Error fetching tracks for media object ${mediaObj.id}:`, trackError);
      }
    }
    
    return videoContent;
  } catch (error) {
    console.error('Error fetching video content:', error);
    return [];
  }
}

// Visit external links and extract content
async function fetchExternalLinkContent(url: string, sourceName: string): Promise<any> {
  try {
    console.log(`Fetching content from external link: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; HW-Copilot/1.0; Educational Content Extractor)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
      },
      // Add timeout to prevent hanging
      signal: AbortSignal.timeout(10000) // 10 second timeout
    });

    if (!response.ok) {
      console.warn(`Failed to fetch external link ${url}: ${response.status}`);
      return null;
    }

    const htmlContent = await response.text();
    
    // Extract text content from HTML
    const extractedText = extractTextFromHTML(htmlContent);
    
    if (extractedText.length === 0) {
      console.warn(`No text content extracted from ${url}`);
      return null;
    }

    console.log(`Extracted ${extractedText.length} characters from ${url}`);
    
    return {
      type: 'external_link',
      url: url,
      title: sourceName,
      extracted_content: extractedText,
      content_length: extractedText.length,
      source: 'external_link'
    };
  } catch (error) {
    console.error(`Error fetching external link ${url}:`, error);
    return null;
  }
}

// Extract text content from HTML
function extractTextFromHTML(html: string): string {
  try {
    // Remove script and style elements
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<aside[^>]*>[\s\S]*?<\/aside>/gi, '')
      .replace(/<div[^>]*class="[^"]*(?:nav|menu|sidebar|ad|advertisement|banner)[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '')
      .replace(/<div[^>]*id="[^"]*(?:nav|menu|sidebar|ad|advertisement|banner)[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '');

    // Extract text from main content areas
    const mainContentSelectors = [
      'main', 'article', '.content', '.main-content', '.post-content', 
      '.entry-content', '.article-content', '.page-content', '#content'
    ];
    
    let mainText = '';
    for (const selector of mainContentSelectors) {
      const regex = new RegExp(`<${selector}[^>]*>([\\s\\S]*?)<\\/${selector}>`, 'gi');
      const matches = text.match(regex);
      if (matches) {
        mainText += matches.join(' ');
      }
    }

    // If no main content found, use the entire text
    if (mainText.length < 100) {
      mainText = text;
    }

    // Remove HTML tags and clean up
    const cleanText = mainText
      .replace(/<[^>]*>/g, ' ') // Remove HTML tags
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/\n\s*\n/g, '\n') // Remove empty lines
      .trim();

    return cleanText;
  } catch (error) {
    console.error('Error extracting text from HTML:', error);
    return '';
  }
}

// Enhanced video content fetching with better CC parsing
async function fetchVideoContentWithEnhancedCaptions(courseId: string, canvasToken: string, canvasUrl: string): Promise<any[]> {
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };

  try {
    // First, discover media objects in the course
    const mediaEndpoint = `${canvasUrl}/api/v1/courses/${courseId}/media_objects`;
    const mediaResponse = await fetch(mediaEndpoint, { headers });
    
    if (!mediaResponse.ok) {
      console.warn(`Failed to fetch media objects: ${mediaResponse.status}`);
      return [];
    }
    
    const mediaObjects = await mediaResponse.json();
    console.log(`Found ${mediaObjects.length} media objects in course`);
    
    const videoContent: any[] = [];
    
    // Process each media object to get captions
    for (const mediaObj of mediaObjects.slice(0, 15)) { // Increased limit to 15
      try {
        console.log(`Processing video: ${mediaObj.title || mediaObj.id}`);
        
        // Get media tracks (captions) for this media object
        const tracksEndpoint = `${canvasUrl}/api/v1/media_objects/${mediaObj.id}/media_tracks`;
        const tracksResponse = await fetch(tracksEndpoint, { headers });
        
        if (tracksResponse.ok) {
          const tracks = await tracksResponse.json();
          console.log(`Found ${tracks.length} tracks for video ${mediaObj.title || mediaObj.id}`);
          
          // Process caption tracks
          for (const track of tracks) {
            if (track.kind === 'captions' || track.kind === 'subtitles') {
              try {
                console.log(`Processing ${track.kind} track in ${track.locale || 'unknown'} language`);
                
                // Fetch the actual caption content
                const captionResponse = await fetch(track.content_url, { headers });
                if (captionResponse.ok) {
                  const captionText = await captionResponse.text();
                  const extractedText = extractCaptionText(captionText, track.content_format);
                  
                  if (extractedText.length > 0) {
                    const videoItem = {
                      type: 'video',
                      id: mediaObj.id,
                      title: mediaObj.title || 'Untitled Video',
                      description: mediaObj.description || '',
                      url: mediaObj.media_sources?.[0]?.url || '',
                      caption_text: extractedText,
                      caption_language: track.locale || 'en',
                      caption_format: track.content_format,
                      duration: mediaObj.duration || 0,
                      content_length: extractedText.length,
                      source: 'video_captions'
                    };
                    
                    videoContent.push(videoItem);
                    console.log(`Extracted ${extractedText.length} characters from captions for video: ${mediaObj.title || mediaObj.id}`);
                  } else {
                    console.warn(`No text extracted from captions for video: ${mediaObj.title || mediaObj.id}`);
                  }
                } else {
                  console.warn(`Failed to fetch captions for track ${track.id}: ${captionResponse.status}`);
                }
              } catch (captionError) {
                console.error(`Error fetching captions for track ${track.id}:`, captionError);
              }
            }
          }
        } else {
          console.warn(`Failed to fetch tracks for media object ${mediaObj.id}: ${tracksResponse.status}`);
        }
      } catch (trackError) {
        console.error(`Error processing media object ${mediaObj.id}:`, trackError);
      }
    }
    
    return videoContent;
  } catch (error) {
    console.error('Error fetching video content:', error);
    return [];
  }
}

// Process external links ONLY from filtered relevant modules
async function processExternalLinksFromRelevantModules(relevantContent: any[], assignment: any): Promise<any[]> {
  const externalContent: any[] = [];
  const processedUrls = new Set<string>();
  const processedExternalItems = new Set<string>();
  
  console.log(`🔍 Processing external links from ${relevantContent.length} relevant content items`);
  
  for (const item of relevantContent) {
    // Only process external links from items that are unit-specific
    const isUnitSpecific = item.course_relevance?.has_unit_match || 
      (item.name && item.name.toLowerCase().includes('unit')) ||
      (item.title && item.title.toLowerCase().includes('unit'));
    
    if (!isUnitSpecific) {
      continue; // Skip non-unit-specific content
    }
    
    console.log(`📎 Checking external links in: ${item.name || item.title || 'Untitled'}`);
    
    // Check for external links in various fields
    const linkFields = [
      item.url,
      item.html_url,
      item.external_url,
      item.content_url
    ];
    
    // Also check for links in description/body content
    const textContent = (item.description || item.body || '').toString();
    const urlMatches = textContent.match(/https?:\/\/[^\s<>"{}|\\^`\[\]]+/g);
    
    if (urlMatches) {
      linkFields.push(...urlMatches);
      console.log(`   Found ${urlMatches.length} potential external links in content`);
    }
    
    // Process each potential link
    for (const link of linkFields) {
      if (link && typeof link === 'string' && link.startsWith('http')) {
        // Skip Canvas internal URLs
        if (link.includes('canvas.instructure.com') || link.includes('instructure.com')) {
          continue;
        }
        
        // Skip already processed URLs
        if (processedUrls.has(link)) {
          continue;
        }
        
        processedUrls.add(link);
        
        try {
          // Create unique identifier for external link to prevent duplicates
          const externalItemId = `external_${link}_${item.name || 'unknown'}`;
          
          if (processedExternalItems.has(externalItemId)) {
            console.log(`   ⏭️  Skipping duplicate external link: ${link}`);
            continue;
          }
          
          processedExternalItems.add(externalItemId);
          console.log(`   🔗 Fetching external link: ${link}`);
          const linkContent = await fetchExternalLinkContent(link, item.name || 'External Link');
          if (linkContent) {
            // Mark as from relevant module
            linkContent._fromRelevantModule = true;
            linkContent._sourceModule = item.name || item.title;
            externalContent.push(linkContent);
            console.log(`   ✅ Successfully extracted ${linkContent.content_length} characters from ${link}`);
          }
        } catch (error) {
          console.error(`   ❌ Error processing external link ${link}:`, error);
        }
      }
    }
  }
  
  console.log(`🎯 Total external links processed from relevant modules: ${externalContent.length}`);
  return externalContent;
}

// Legacy function - kept for backward compatibility but not used
async function processExternalLinks(courseContent: any[]): Promise<any[]> {
  console.warn('⚠️  processExternalLinks() is deprecated. Use processExternalLinksFromRelevantModules() instead.');
  return [];
}

// Fetch content from existing media service
async function fetchFromMediaService(courseId: string): Promise<any[]> {
  try {
    // Try to fetch from the existing media service API
    const mediaServiceUrl = process.env.MEDIA_SERVICE_URL || 'http://localhost:8000';
    const response = await fetch(`${mediaServiceUrl}/media/course/${courseId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`Media service error: ${response.status}`);
    }

    const mediaData = await response.json();
    const videoContent: any[] = [];

    // Process media objects from the service
    if (mediaData.media_objects) {
      for (const mediaObj of mediaData.media_objects) {
        if (mediaObj.media_tracks && mediaObj.media_tracks.length > 0) {
          for (const track of mediaObj.media_tracks) {
            if (track.extracted_text) {
              videoContent.push({
                type: 'video',
                id: mediaObj.id,
                title: mediaObj.title || 'Untitled Video',
                description: mediaObj.description || '',
                url: mediaObj.media_sources?.[0]?.url || '',
                caption_text: track.extracted_text,
                caption_language: track.locale || 'en',
                caption_format: track.content_format,
                duration: mediaObj.duration || 0,
                _fromMediaService: true
              });
            }
          }
        }
      }
    }

    return videoContent;
  } catch (error) {
    console.error('Error fetching from media service:', error);
    return [];
  }
}

// Extract text from caption files (WebVTT, SRT)
function extractCaptionText(captionContent: string, format: string): string {
  try {
    if (format?.toLowerCase().includes('webvtt') || format?.toLowerCase().includes('vtt')) {
      // Parse WebVTT format
      const lines = captionContent.split('\n');
      const textLines: string[] = [];
      let inCue = false;
      
      for (const line of lines) {
        const trimmedLine = line.trim();
        
        // Skip WebVTT header and timing lines
        if (trimmedLine.startsWith('WEBVTT') || 
            trimmedLine.includes('-->') || 
            trimmedLine === '' ||
            /^\d+$/.test(trimmedLine)) {
          continue;
        }
        
        // If we hit a cue separator, we're in a new cue
        if (trimmedLine.includes('-->')) {
          inCue = true;
          continue;
        }
        
        // If we're in a cue and it's not empty, it's caption text
        if (inCue && trimmedLine && !trimmedLine.includes('-->')) {
          // Remove HTML tags and clean up
          const cleanText = trimmedLine
            .replace(/<[^>]*>/g, '') // Remove HTML tags
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .trim();
          
          if (cleanText) {
            textLines.push(cleanText);
          }
        }
      }
      
      return textLines.join(' ');
    } else if (format?.toLowerCase().includes('srt')) {
      // Parse SRT format
      const blocks = captionContent.split(/\n\s*\n/);
      const textLines: string[] = [];
      
      for (const block of blocks) {
        const lines = block.split('\n');
        if (lines.length >= 3) {
          // Skip sequence number and timing, get the text lines
          const textLinesInBlock = lines.slice(2);
          for (const line of textLinesInBlock) {
            const cleanText = line
              .replace(/<[^>]*>/g, '') // Remove HTML tags
              .trim();
            if (cleanText) {
              textLines.push(cleanText);
            }
          }
        }
      }
      
      return textLines.join(' ');
    }
    
    // Fallback: return raw content with basic cleaning
    return captionContent
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/\n+/g, ' ') // Replace newlines with spaces
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  } catch (error) {
    console.error('Error extracting caption text:', error);
    return captionContent;
  }
}

// Enhanced content fetching with token optimization
async function fetchComprehensiveCourseContent(courseId: string, canvasToken: string, canvasUrl: string, assignment: any): Promise<any[]> {
  const allContent: any[] = [];
  
  // Only fetch essential content types to reduce token usage
  const contentTypes = ['modules', 'pages', 'assignments']; // Reduced from 6 to 3 types
  
  try {
    const fetchPromises = contentTypes.map(async (contentType) => {
      try {
        const content = await fetchCanvasContent(courseId, canvasToken, canvasUrl, contentType);
        // Limit content per type to reduce tokens
        return content.slice(0, 20).map((item: any) => ({ ...item, _contentType: contentType }));
      } catch (error) {
        console.error(`Error fetching ${contentType}:`, error);
        return [];
      }
    });
    
    const results = await Promise.all(fetchPromises);
    results.forEach(content => allContent.push(...content));
    
    // Fetch full page content for pages that match the unit
    const pages = allContent.filter(item => item._contentType === 'pages');
    console.log(`📄 Found ${pages.length} pages to process`);
    
    for (const page of pages.slice(0, 20)) { // Increased limit to 20 pages to catch all Unit 5 pages
      try {
        console.log(`🔍 Processing page: ${page.title || page.url}`);
        const fullPageContent = await fetchFullPageContent(courseId, canvasToken, canvasUrl, page.url);
        if (fullPageContent) {
          console.log(`📄 Page "${page.title}" has body length: ${fullPageContent.body ? fullPageContent.body.length : 0}`);
          
          // Crawl the page for additional links and content
          const crawledContent = await crawlPageForContent(fullPageContent, courseId, canvasToken, canvasUrl);
          
          // Replace the page with full content
          const pageIndex = allContent.findIndex(item => item.id === page.id);
          if (pageIndex !== -1) {
            allContent[pageIndex] = {
              ...allContent[pageIndex],
              body: fullPageContent.body,
              description: fullPageContent.body, // Use body as description for flashcard generation
              _hasFullContent: true,
              _crawledContent: crawledContent
            };
            console.log(`✅ Enhanced page content for: ${page.title || page.url} (${fullPageContent.body ? fullPageContent.body.length : 0} chars)`);
            
            // Add any additional content found during crawling
            if (crawledContent.length > 0) {
              allContent.push(...crawledContent);
              console.log(`📎 Added ${crawledContent.length} additional content items from page crawling`);
            }
          }
        } else {
          console.log(`❌ Failed to fetch full content for page: ${page.title || page.url}`);
        }
      } catch (error) {
        console.error(`❌ Error fetching full page content for ${page.url}:`, error);
      }
    }
    
    // Fetch video content with enhanced captions
    try {
      const videoContent = await fetchVideoContentWithEnhancedCaptions(courseId, canvasToken, canvasUrl);
      allContent.push(...videoContent);
      console.log(`Added ${videoContent.length} videos with captions to content`);
      
      // Also try to use the existing media service if available
      try {
        const mediaServiceContent = await fetchFromMediaService(courseId);
        if (mediaServiceContent.length > 0) {
          allContent.push(...mediaServiceContent);
          console.log(`Added ${mediaServiceContent.length} additional videos from media service`);
        }
      } catch (mediaError) {
        console.warn('Media service not available, using direct Canvas API only:', mediaError);
      }
    } catch (error) {
      console.error('Error fetching video content:', error);
    }
    
    // Note: External links will be processed after filtering for relevant modules only
    
    // Only fetch module content for the most relevant modules (limit to 5)
    const modules = allContent.filter(item => item._contentType === 'modules').slice(0, 5);
    for (const module of modules) {
      if (module.items && module.items.length > 0) {
        // Limit module items to reduce tokens
        const relevantItems = module.items.slice(0, 10);
        for (const item of relevantItems) {
          try {
            const detailedContent = await fetchModuleItemContent(courseId, canvasToken, canvasUrl, item);
            if (detailedContent) {
              allContent.push({ ...detailedContent, _contentType: 'module_item', _parentModule: module.name });
            }
          } catch (error) {
            console.error('Error fetching module item content:', error);
          }
        }
      }
      
      // Also extract embedded videos and content from module description
      if (module.description) {
        const embeddedContent = await extractEmbeddedContentFromModule(module, courseId, canvasToken, canvasUrl);
        if (embeddedContent.length > 0) {
          allContent.push(...embeddedContent);
          console.log(`Extracted ${embeddedContent.length} embedded items from module: ${module.name}`);
        }
      }
    }
    
    return allContent;
  } catch (error) {
    console.error('Error fetching comprehensive course content:', error);
    return [];
  }
}

// Extract embedded videos and content from module descriptions
async function extractEmbeddedContentFromModule(module: any, courseId: string, canvasToken: string, canvasUrl: string): Promise<any[]> {
  const embeddedContent: any[] = [];
  
  if (!module.description) {
    return embeddedContent;
  }
  
  try {
    console.log(`🔍 Extracting embedded content from module: ${module.name}`);
    
    // Extract iframe sources (embedded videos)
    const iframeRegex = /<iframe[^>]+src=["']([^"']+)["'][^>]*>/gi;
    const iframeMatches = module.description.match(iframeRegex);
    
    if (iframeMatches) {
      for (const iframeMatch of iframeMatches) {
        const srcMatch = iframeMatch.match(/src=["']([^"']+)["']/);
        if (srcMatch) {
          const iframeSrc = srcMatch[1];
          console.log(`   📺 Found embedded iframe: ${iframeSrc}`);
          
          // Process different types of embedded content
          if (iframeSrc.includes('youtube.com') || iframeSrc.includes('youtu.be')) {
            const youtubeContent = await extractYouTubeContent(iframeSrc);
            if (youtubeContent) {
              embeddedContent.push(youtubeContent);
            }
          } else if (iframeSrc.includes('vimeo.com')) {
            const vimeoContent = await extractVimeoContent(iframeSrc);
            if (vimeoContent) {
              embeddedContent.push(vimeoContent);
            }
          } else if (iframeSrc.includes('canvas') || iframeSrc.includes('instructure')) {
            // Canvas embedded content
            const canvasContent = await extractCanvasEmbeddedContent(iframeSrc, courseId, canvasToken, canvasUrl);
            if (canvasContent) {
              embeddedContent.push(canvasContent);
            }
          }
        }
      }
    }
    
    // Extract direct video links
    const videoLinkRegex = /https?:\/\/[^\s<>"{}|\\^`\[\]]*\.(mp4|webm|ogg|avi|mov|wmv|flv|mkv)/gi;
    const videoLinks = module.description.match(videoLinkRegex);
    
    if (videoLinks) {
      for (const videoLink of videoLinks) {
        console.log(`   🎥 Found direct video link: ${videoLink}`);
        embeddedContent.push({
          type: 'embedded_video',
          title: `Video from ${module.name}`,
          url: videoLink,
          description: `Direct video link found in module: ${module.name}`,
          source: 'module_embedded_video',
          _parentModule: module.name
        });
      }
    }
    
    // Extract YouTube URLs (not in iframes)
    const youtubeRegex = /https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/gi;
    const youtubeMatches = module.description.match(youtubeRegex);
    
    if (youtubeMatches) {
      for (const youtubeUrl of youtubeMatches) {
        console.log(`   📺 Found YouTube URL: ${youtubeUrl}`);
        const youtubeContent = await extractYouTubeContent(youtubeUrl);
        if (youtubeContent) {
          embeddedContent.push(youtubeContent);
        }
      }
    }
    
    // Extract Vimeo URLs
    const vimeoRegex = /https?:\/\/(?:www\.)?vimeo\.com\/(\d+)/gi;
    const vimeoMatches = module.description.match(vimeoRegex);
    
    if (vimeoMatches) {
      for (const vimeoUrl of vimeoMatches) {
        console.log(`   📺 Found Vimeo URL: ${vimeoUrl}`);
        const vimeoContent = await extractVimeoContent(vimeoUrl);
        if (vimeoContent) {
          embeddedContent.push(vimeoContent);
        }
      }
    }
    
  } catch (error) {
    console.error(`Error extracting embedded content from module ${module.name}:`, error);
  }
  
  return embeddedContent;
}

// Extract YouTube content and captions
async function extractYouTubeContent(youtubeUrl: string): Promise<any | null> {
  try {
    // Extract video ID from YouTube URL
    const videoIdMatch = youtubeUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
    if (!videoIdMatch) {
      return null;
    }
    
    const videoId = videoIdMatch[1];
    console.log(`   🎬 Processing YouTube video: ${videoId}`);
    
    // Try to get video information and captions
    try {
      // Use YouTube API or transcript API to get captions
      const transcriptUrl = `https://www.youtube.com/api/timedtext?v=${videoId}&lang=en&fmt=json3`;
      
      // For now, return basic video info - in a full implementation, you'd fetch captions
      return {
        type: 'embedded_video',
        title: `YouTube Video: ${videoId}`,
        url: youtubeUrl,
        video_id: videoId,
        description: `YouTube video embedded in module`,
        source: 'youtube_embedded',
        caption_text: `YouTube video content for video ID: ${videoId}. Captions would be extracted here in a full implementation.`,
        content_length: 100 // Placeholder
      };
    } catch (captionError) {
      console.warn(`Could not extract captions for YouTube video ${videoId}:`, captionError);
      
      // Return basic video info without captions
      return {
        type: 'embedded_video',
        title: `YouTube Video: ${videoId}`,
        url: youtubeUrl,
        video_id: videoId,
        description: `YouTube video embedded in module (no captions available)`,
        source: 'youtube_embedded',
        content_length: 0
      };
    }
  } catch (error) {
    console.error(`Error processing YouTube URL ${youtubeUrl}:`, error);
    return null;
  }
}

// Extract Vimeo content
async function extractVimeoContent(vimeoUrl: string): Promise<any | null> {
  try {
    const videoIdMatch = vimeoUrl.match(/vimeo\.com\/(\d+)/);
    if (!videoIdMatch) {
      return null;
    }
    
    const videoId = videoIdMatch[1];
    console.log(`   🎬 Processing Vimeo video: ${videoId}`);
    
    return {
      type: 'embedded_video',
      title: `Vimeo Video: ${videoId}`,
      url: vimeoUrl,
      video_id: videoId,
      description: `Vimeo video embedded in module`,
      source: 'vimeo_embedded',
      content_length: 0
    };
  } catch (error) {
    console.error(`Error processing Vimeo URL ${vimeoUrl}:`, error);
    return null;
  }
}

// Extract Canvas embedded content
async function extractCanvasEmbeddedContent(iframeSrc: string, courseId: string, canvasToken: string, canvasUrl: string): Promise<any | null> {
  try {
    console.log(`   🎓 Processing Canvas embedded content: ${iframeSrc}`);
    
    // If it's a Canvas media object, try to get more details
    if (iframeSrc.includes('/media_objects/')) {
      const mediaIdMatch = iframeSrc.match(/\/media_objects\/([^\/\?]+)/);
      if (mediaIdMatch) {
        const mediaId = mediaIdMatch[1];
        
        // Try to get media object details
        const headers = {
          'Authorization': `Bearer ${canvasToken}`,
          'Content-Type': 'application/json'
        };
        
        try {
          const mediaResponse = await fetch(`${canvasUrl}/api/v1/media_objects/${mediaId}`, { headers });
          if (mediaResponse.ok) {
            const mediaData = await mediaResponse.json();
            
            return {
              type: 'embedded_video',
              title: mediaData.title || `Canvas Media: ${mediaId}`,
              url: iframeSrc,
              media_id: mediaId,
              description: mediaData.description || `Canvas embedded media`,
              source: 'canvas_embedded',
              duration: mediaData.duration || 0,
              content_length: 0
            };
          }
        } catch (mediaError) {
          console.warn(`Could not fetch media object details for ${mediaId}:`, mediaError);
        }
      }
    }
    
    // Return basic embedded content info
    return {
      type: 'embedded_content',
      title: `Canvas Embedded Content`,
      url: iframeSrc,
      description: `Canvas embedded content`,
      source: 'canvas_embedded',
      content_length: 0
    };
  } catch (error) {
    console.error(`Error processing Canvas embedded content ${iframeSrc}:`, error);
    return null;
  }
}

// Fetch detailed content for module items
async function fetchModuleItemContent(courseId: string, canvasToken: string, canvasUrl: string, item: any): Promise<any | null> {
  const headers = {
    'Authorization': `Bearer ${canvasToken}`,
    'Content-Type': 'application/json'
  };

  try {
    let endpoint = '';
    switch (item.type) {
      case 'Page':
        endpoint = `${canvasUrl}/api/v1/courses/${courseId}/pages/${item.page_url}`;
        break;
      case 'File':
        endpoint = `${canvasUrl}/api/v1/courses/${courseId}/files/${item.content_id}`;
        break;
      case 'Quiz':
        endpoint = `${canvasUrl}/api/v1/courses/${courseId}/quizzes/${item.content_id}`;
        break;
      case 'Assignment':
        endpoint = `${canvasUrl}/api/v1/courses/${courseId}/assignments/${item.content_id}`;
        break;
      default:
        return null;
    }

    const response = await fetch(endpoint, { headers });
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    return { ...data, _moduleItemType: item.type };
  } catch (error) {
    console.error('Error fetching module item content:', error);
    return null;
  }
}

// Extract PDF content for better flashcard generation
async function extractPDFContent(pdfUrl: string, canvasToken: string): Promise<string> {
  try {
    // For now, we'll return the URL - in a full implementation, you'd use OCR or PDF parsing
    // This could be enhanced with the OCR service you have in the project
    return `PDF content from: ${pdfUrl}`;
  } catch (error) {
    console.error('Error extracting PDF content:', error);
    return '';
  }
}

// Log character counts for unit-specific content
function logCharacterCounts(retrievedContent: any[], assignment: any): void {
  const assignmentName = assignment.name.toLowerCase();
  const unitMatch = assignmentName.match(/(unit|chapter|module|section)\s*(\d+)/i);
  const unitNumber = unitMatch ? unitMatch[2] : 'unknown';
  
  console.log(`\n📊 CHARACTER COUNT LOG FOR UNIT ${unitNumber}:`);
  console.log('=' .repeat(50));
  
  const unitSpecificContent = retrievedContent.filter(item => {
    if (item.course_relevance?.has_unit_match) return true;
    
    if (unitNumber) {
      const itemName = (item.name || item.title || '').toLowerCase();
      const itemDescription = (item.description || item.body || item.caption_text || item.extracted_content || '').toLowerCase();
      const unitPatterns = [
        `unit ${unitNumber}`,
        `chapter ${unitNumber}`,
        `module ${unitNumber}`,
        `section ${unitNumber}`
      ];
      
      return unitPatterns.some(pattern => 
        itemName.includes(pattern) || itemDescription.includes(pattern)
      );
    }
    
    return false;
  });
  
  let totalCharacters = 0;
  const contentByType: { [key: string]: { count: number, characters: number } } = {};
  
  unitSpecificContent.forEach((item, index) => {
    const name = item.name || item.title || 'Untitled';
    const type = item.type || 'unknown';
    
    let contentLength = 0;
    let contentSource = '';
    
    if (item.type === 'video' && item.caption_text) {
      contentLength = item.caption_text.length;
      contentSource = 'video captions';
    } else if (item.type === 'embedded_video' && item.caption_text) {
      contentLength = item.caption_text.length;
      contentSource = 'embedded video captions';
    } else if (item.type === 'embedded_video') {
      contentLength = item.content_length || 0;
      contentSource = 'embedded video content';
    } else if (item.type === 'page_text_content' && item.extracted_content) {
      contentLength = item.extracted_content.length;
      contentSource = 'page text extraction';
    } else if (item.type === 'file_attachment') {
      contentLength = 0; // File attachments don't have text content
      contentSource = 'file attachment';
    } else if (item.type === 'external_link' && item.extracted_content) {
      contentLength = item.extracted_content.length;
      if (item._fromPageCrawl) {
        contentSource = 'external link from page crawl';
      } else if (item._fromRelevantModule) {
        contentSource = 'external link from relevant module';
      } else {
        contentSource = 'external link content';
      }
    } else if (item._hasFullContent && item.body) {
      contentLength = item.body.length;
      contentSource = 'full page content';
    } else if (item.description || item.body) {
      contentLength = (item.description || item.body || '').length;
      contentSource = 'description/body';
    }
    
    totalCharacters += contentLength;
    
    // Track by type
    if (!contentByType[type]) {
      contentByType[type] = { count: 0, characters: 0 };
    }
    contentByType[type].count++;
    contentByType[type].characters += contentLength;
    
    console.log(`${index + 1}. ${type.toUpperCase()}: ${name}`);
    console.log(`   - Content Source: ${contentSource}`);
    console.log(`   - Characters: ${contentLength.toLocaleString()}`);
    console.log(`   - URL: ${item.url || 'N/A'}`);
    console.log('');
  });
  
  console.log('📈 SUMMARY BY CONTENT TYPE:');
  Object.entries(contentByType).forEach(([type, stats]) => {
    console.log(`   ${type.toUpperCase()}: ${stats.count} items, ${stats.characters.toLocaleString()} characters`);
  });
  
  console.log(`\n🎯 TOTAL UNIT ${unitNumber} CONTENT: ${totalCharacters.toLocaleString()} characters from ${unitSpecificContent.length} items`);
  console.log('=' .repeat(50));
}

// Summarize content to drastically reduce token usage
async function summarizeContentForFlashcards(retrievedContent: any[], assignment: any): Promise<string> {
  try {
    // Log character counts for unit-specific content
    logCharacterCounts(retrievedContent, assignment);
    
    // STRICT FILTERING: Only include content that strictly matches the unit
    const relevantContent = retrievedContent
      .filter(item => {
        // ONLY include unit-specific content
        if (item.course_relevance?.has_unit_match) return true;
        // Check if content name/description contains the unit number
        const assignmentName = assignment.name.toLowerCase();
        const unitMatch = assignmentName.match(/(unit|chapter|module|section)\s*(\d+)/i);
        const unitNumber = unitMatch ? unitMatch[2] : null;
        
        if (unitNumber) {
          const itemName = (item.name || item.title || '').toLowerCase();
          const itemDescription = (item.description || item.body || item.caption_text || item.extracted_content || '').toLowerCase();
          const unitPatterns = [
            `unit ${unitNumber}`,
            `chapter ${unitNumber}`,
            `module ${unitNumber}`,
            `section ${unitNumber}`
          ];
          
          return unitPatterns.some(pattern => 
            itemName.includes(pattern) || itemDescription.includes(pattern)
          );
        }
        
        return false;
      })
      .slice(0, 20); // Increased limit to 20 to include all content types

    // Create a concise summary of each item
    const contentSummary = relevantContent.map((item, index) => {
      const name = item.name || item.title || 'Untitled';
      const type = item.type || 'content';
      
      // Handle different content types
      let description = '';
      let contentPreview = '';
      let contentLength = 0;
      
      if (item.type === 'video' && item.caption_text) {
        // For videos, use caption text as the main content
        description = `Video with captions (${item.caption_language || 'en'})`;
        contentPreview = item.caption_text.substring(0, 500) + (item.caption_text.length > 500 ? '...' : '');
        contentLength = item.caption_text.length;
      } else if (item.type === 'embedded_video' && item.caption_text) {
        // For embedded videos with captions
        description = `Embedded video with captions (${item.source || 'unknown source'})`;
        contentPreview = item.caption_text.substring(0, 500) + (item.caption_text.length > 500 ? '...' : '');
        contentLength = item.caption_text.length;
      } else if (item.type === 'embedded_video') {
        // For embedded videos without captions
        description = `Embedded video (${item.source || 'unknown source'})`;
        contentPreview = item.description || 'Embedded video content';
        contentLength = item.content_length || 0;
      } else if (item.type === 'page_text_content' && item.extracted_content) {
        // For page text content
        description = 'Page text content';
        contentPreview = item.extracted_content.substring(0, 500) + (item.extracted_content.length > 500 ? '...' : '');
        contentLength = item.extracted_content.length;
      } else if (item.type === 'file_attachment') {
        // For file attachments
        description = 'File attachment';
        contentPreview = item.description || 'File attachment content';
        contentLength = 0;
      } else if (item.type === 'external_link' && item.extracted_content) {
        // For external links, use extracted content
        description = item._fromPageCrawl ? 'External link from page crawl' : 'External link content';
        contentPreview = item.extracted_content.substring(0, 500) + (item.extracted_content.length > 500 ? '...' : '');
        contentLength = item.extracted_content.length;
      } else if (item._hasFullContent && item.body) {
        // For pages with full content
        description = 'Full page content';
        contentPreview = item.body.substring(0, 500) + (item.body.length > 500 ? '...' : '');
        contentLength = item.body.length;
      } else if (item.description || item.body) {
        // For other content with descriptions
        description = item.description || item.body || 'No description';
        contentPreview = description.substring(0, 300) + (description.length > 300 ? '...' : '');
        contentLength = description.length;
      } else {
        description = 'No description available';
        contentPreview = '';
        contentLength = 0;
      }
      
      // Extract key terms from the content
      const keyTerms = extractKeyTerms(contentPreview + ' ' + name);
      
      let summary = `${index + 1}. ${type.toUpperCase()}: ${name}
   - Description: ${description}
   - Content Length: ${contentLength.toLocaleString()} characters`;
      
      if (contentPreview) {
        summary += `\n   - Content Preview: ${contentPreview}`;
      }
      
      if (keyTerms.length > 0) {
        summary += `\n   - Key terms: ${keyTerms.join(', ')}`;
      }
      
      if (item.url) {
        summary += `\n   - URL: ${item.url}`;
      }
      
      if (item.type === 'video' && item.duration) {
        summary += `\n   - Duration: ${Math.round(item.duration / 60)} minutes`;
      }
      
      if (item.source) {
        summary += `\n   - Source: ${item.source}`;
      }
      
      if (item._sourceModule) {
        summary += `\n   - From Module: ${item._sourceModule}`;
      }
      
      return summary;
    }).join('\n\n');

    // If we have too much content, truncate further
    if (contentSummary.length > 4000) {
      return contentSummary.substring(0, 4000) + '\n\n[Content truncated for token limits]';
    }

    if (relevantContent.length === 0) {
      const assignmentName = assignment.name.toLowerCase();
      const unitMatch = assignmentName.match(/(unit|chapter|module|section)\s*(\d+)/i);
      const unitNumber = unitMatch ? unitMatch[2] : 'unknown';
      console.warn(`⚠️  No Unit ${unitNumber} specific content found! Only found ${retrievedContent.length} total items.`);
      return `No Unit ${unitNumber} specific content found in Canvas. Please ensure Unit ${unitNumber} materials are available in the course.`;
    }
    
    return contentSummary || 'No relevant course content found.';
  } catch (error) {
    console.error('Error summarizing content:', error);
    return 'Error processing course content.';
  }
}

// Extract key terms from text for flashcard generation
function extractKeyTerms(text: string): string[] {
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 4)
    .filter(word => !['this', 'that', 'with', 'from', 'they', 'have', 'been', 'were', 'said', 'each', 'which', 'their', 'time', 'will', 'about', 'there', 'could', 'other', 'after', 'first', 'well', 'also', 'where', 'much', 'some', 'very', 'when', 'here', 'just', 'into', 'over', 'think', 'back', 'then', 'them', 'these', 'content', 'course', 'assignment', 'reading', 'chapter', 'module', 'section'].includes(word));
  
  // Get unique words and return top 5
  const uniqueWords = [...new Set(words)];
  return uniqueWords.slice(0, 5);
}

// Estimate token count (rough approximation: 1 token ≈ 4 characters)
function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 4);
}

// Log token usage for debugging
function logTokenUsage(content: string, context: string): void {
  const tokenCount = estimateTokenCount(content);
  console.log(`${context}: ~${tokenCount} tokens (${content.length} characters)`);
  if (tokenCount > 25000) {
    console.warn(`⚠️  High token usage detected: ${tokenCount} tokens`);
  }
}

// Create a summary of resources used for flashcard generation
function createResourceSummary(courseContent: any[], assignment: any): any {
  const summary = {
    assignment: assignment.name,
    course: assignment.course_name,
    totalResources: courseContent.length,
    resourceTypes: {} as any,
    unitSpecificResources: [] as any[],
    pdfs: [] as any[],
    modules: [] as any[],
    pages: [] as any[],
    assignments: [] as any[],
    videos: [] as any[],
    pagesWithFullContent: [] as any[],
    externalLinks: [] as any[]
  };

  courseContent.forEach(item => {
    const type = item.type || 'unknown';
    summary.resourceTypes[type] = (summary.resourceTypes[type] || 0) + 1;

    // Categorize resources
    if (item.course_relevance?.has_unit_match) {
      summary.unitSpecificResources.push({
        name: item.name || item.title,
        type: item.type,
        url: item.url,
        hasFullContent: item._hasFullContent || false,
        hasCaptions: item.caption_text ? true : false
      });
    }

    if (item.url?.includes('.pdf') || item.files?.length > 0) {
      summary.pdfs.push({
        name: item.name,
        url: item.url,
        files: item.files?.map((f: any) => f.title || f.name) || []
      });
    }

    if (type === 'module') {
      summary.modules.push({
        name: item.name,
        itemCount: item.items?.length || 0,
        url: item.url
      });
    }

    if (type === 'page') {
      summary.pages.push({
        name: item.name,
        url: item.url,
        hasFullContent: item._hasFullContent || false,
        contentLength: item.body ? item.body.length : 0
      });
      
      if (item._hasFullContent) {
        summary.pagesWithFullContent.push({
          name: item.name,
          url: item.url,
          contentLength: item.body ? item.body.length : 0
        });
      }
    }

    if (type === 'assignment') {
      summary.assignments.push({
        name: item.name,
        url: item.url
      });
    }

    if (type === 'video') {
      summary.videos.push({
        name: item.title || item.name,
        url: item.url,
        duration: item.duration ? Math.round(item.duration / 60) : 0,
        hasCaptions: item.caption_text ? true : false,
        captionLanguage: item.caption_language || 'unknown',
        captionLength: item.caption_text ? item.caption_text.length : 0
      });
    }

    if (type === 'external_link') {
      summary.externalLinks.push({
        name: item.title || item.name,
        url: item.url,
        contentLength: item.extracted_content ? item.extracted_content.length : 0,
        source: item.source || 'external_link'
      });
    }
  });

  return summary;
}

// Filter content by unit/assignment relevance - STRICT MODE
function filterContentByUnit(allContent: any[], assignment: any): any[] {
  const assignmentName = assignment.name.toLowerCase();
  const assignmentDescription = (assignment.description || '').toLowerCase();
  
  // Extract unit number from assignment name (e.g., "Unit 5", "Chapter 5", "Module 5")
  const unitMatch = assignmentName.match(/(unit|chapter|module|section)\s*(\d+)/i);
  const unitNumber = unitMatch ? unitMatch[2] : null;
  
  // If no unit number found, only include content that matches assignment keywords exactly
  if (!unitNumber) {
    return allContent.filter(item => {
      const itemName = (item.name || item.title || item.display_name || '').toLowerCase();
      const itemDescription = (item.description || item.body || '').toLowerCase();
      
      // Only include content that directly matches assignment keywords
      const assignmentKeywords = assignmentName.split(/\s+/).filter((word: string) => word.length > 3);
      return assignmentKeywords.some((keyword: string) => 
        itemName.includes(keyword) || itemDescription.includes(keyword)
      );
    });
  }
  
  // STRICT UNIT FILTERING - Only include content that specifically mentions the unit number
  const strictUnitPatterns = [
    `unit ${unitNumber}`,
    `chapter ${unitNumber}`,
    `module ${unitNumber}`,
    `section ${unitNumber}`,
    `week ${unitNumber}`,
    `lesson ${unitNumber}`,
    `part ${unitNumber}`,
    `unit${unitNumber}`,
    `chapter${unitNumber}`,
    `module${unitNumber}`,
    `section${unitNumber}`,
    `week${unitNumber}`,
    `lesson${unitNumber}`,
    `part${unitNumber}`
  ];
  
  return allContent.filter(item => {
    const itemName = (item.name || item.title || item.display_name || '').toLowerCase();
    const itemDescription = (item.description || item.body || '').toLowerCase();
    const itemUrl = (item.url || item.html_url || '').toLowerCase();
    
    // STRICT CHECK: Only include content that specifically mentions the unit number
    const hasStrictUnitMatch = strictUnitPatterns.some(pattern => 
      itemName.includes(pattern) || 
      itemDescription.includes(pattern) ||
      itemUrl.includes(pattern)
    );
    
    // Also check module items for unit-specific content
    const moduleItems = item.items || [];
    const hasRelevantModuleItems = moduleItems.some((moduleItem: any) => {
      const moduleItemName = (moduleItem.title || moduleItem.name || '').toLowerCase();
      const moduleItemUrl = (moduleItem.url || '').toLowerCase();
      
      return strictUnitPatterns.some(pattern => 
        moduleItemName.includes(pattern) || 
        moduleItemUrl.includes(pattern)
      );
    });
    
    // ONLY return content that strictly matches the unit number
    return hasStrictUnitMatch || hasRelevantModuleItems;
  }).map(item => ({
    type: item.type || item._contentType || 'content',
    id: item.id,
    name: item.name || item.title || item.display_name,
    description: item.description || item.body || item.message || '',
    url: item.url || item.html_url || '',
    content_type: item.content_type || item._moduleItemType || 'unknown',
    search_term: item._searchTerm || '',
    parent_module: item._parentModule || '',
    // Extract PDFs and links
    files: item.items ? item.items.filter((subItem: any) => 
      subItem.type === 'File' && (subItem.url?.includes('.pdf') || subItem.title?.toLowerCase().includes('pdf'))
    ) : [],
    links: item.items ? item.items.filter((subItem: any) => 
      subItem.type === 'ExternalUrl' || subItem.type === 'ExternalTool'
    ) : [],
    // Additional metadata
    created_at: item.created_at,
    updated_at: item.updated_at,
    published: item.published,
    // Course-specific information
    course_relevance: {
      has_unit_match: item._searchTerm ? true : false,
      unit_number: unitNumber
    }
  }));
}

// Generate flashcards using retrieved content
async function generateFlashcardsWithRetrieval(retrievedContent: any[], assignment: any): Promise<Flashcard[]> {
  try {
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    
    // Log the retrieved content for debugging
    console.log('Retrieved Canvas content:', JSON.stringify(retrievedContent, null, 2));
    console.log(`Total content items retrieved: ${retrievedContent.length}`);
    
    // Log unit-specific content found
    const unitSpecificItems = retrievedContent.filter(item => item.course_relevance?.has_unit_match);
    console.log(`Unit-specific content found: ${unitSpecificItems.length}`);
    unitSpecificItems.forEach((item, index) => {
      console.log(`${index + 1}. ${item.name} (${item.type})`);
    });
    
    // Drastically reduce content size by summarizing and filtering
    const summarizedContent = await summarizeContentForFlashcards(retrievedContent, assignment);
    
    const prompt = `
Create 8-12 flashcards for assignment: "${assignment.name}"

Course content summary:
${summarizedContent}

Instructions:
- Focus on key concepts, terms, and examples from the course materials
- Create specific questions about the actual content found
- Make flashcards that test understanding of the course material

Return ONLY a JSON array:
[
  {
    "id": "unique_id",
    "front": "Question or term",
    "back": "Answer or definition", 
    "category": "definition|concept|example|formula|code",
    "difficulty": "easy|medium|hard"
  }
]
`;

    // Log token usage for debugging
    logTokenUsage(prompt, 'Flashcard generation prompt');

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are an expert flashcard creator. Always respond with valid JSON only.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.4,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    console.log('Flashcard generation response:', JSON.stringify(data, null, 2));
    
    if (!data.choices || data.choices.length === 0) {
      throw new Error('No response from OpenAI API');
    }
    
    const content = data.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content in OpenAI response');
    }
    
    let flashcards;
    try {
      // Extract JSON from markdown code blocks if present
      let jsonContent = content;
      if (content.includes('```json')) {
        const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          jsonContent = jsonMatch[1];
        }
      }
      flashcards = JSON.parse(jsonContent);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response as JSON:', content);
      throw new Error('Invalid JSON response from OpenAI');
    }
    
    // Add unique IDs if not present
    return flashcards.map((card: any, index: number) => ({
      ...card,
      id: card.id || `flashcard_${Date.now()}_${index}`
    }));

  } catch (error) {
    console.error('Error generating flashcards:', error);
    throw new Error('Failed to generate flashcards');
  }
}

async function collectCourseContent(courseId: string, canvasToken: string, canvasUrl: string): Promise<CourseContent> {
  try {
    if (!canvasToken || !canvasUrl) {
      throw new Error('Canvas credentials not found');
    }

    const baseUrl = `${canvasUrl}/api/v1/courses/${courseId}`;
    const headers = {
      'Authorization': `Bearer ${canvasToken}`,
      'Content-Type': 'application/json'
    };

    // Fetch all course content in parallel
    const [modulesRes, pagesRes, filesRes, quizzesRes] = await Promise.all([
      fetch(`${baseUrl}/modules?per_page=100`, { headers }),
      fetch(`${baseUrl}/pages?per_page=100`, { headers }),
      fetch(`${baseUrl}/files?per_page=100`, { headers }),
      fetch(`${baseUrl}/quizzes?per_page=100`, { headers })
    ]);

    const [modules, pages, files, quizzes] = await Promise.all([
      modulesRes.json(),
      pagesRes.json(),
      filesRes.json(),
      quizzesRes.json()
    ]);

    return {
      modules: modules || [],
      pages: pages || [],
      files: files || [],
      quizzes: quizzes || []
    };

  } catch (error) {
    console.error('Error collecting course content:', error);
    throw new Error('Failed to collect course content');
  }
}

// Helper function to extract keywords from assignment
function extractKeywords(assignment: any): string[] {
  const text = `${assignment.name} ${assignment.description || ''} ${assignment.course_name} ${assignment.course_code}`.toLowerCase();
  const keywords = text
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3)
    .filter(word => !['this', 'that', 'with', 'from', 'they', 'have', 'been', 'were', 'said', 'each', 'which', 'their', 'time', 'will', 'about', 'there', 'could', 'other', 'after', 'first', 'well', 'also', 'where', 'much', 'some', 'very', 'when', 'here', 'just', 'into', 'over', 'think', 'back', 'then', 'them', 'these', 'so', 'his', 'her', 'has', 'had', 'but', 'not', 'what', 'all', 'were', 'we', 'when', 'your', 'can', 'said', 'there', 'each', 'which', 'she', 'do', 'how', 'their', 'if', 'will', 'up', 'other', 'about', 'out', 'many', 'then', 'them', 'these', 'so', 'some', 'her', 'would', 'make', 'like', 'into', 'him', 'time', 'has', 'two', 'more', 'go', 'no', 'way', 'could', 'my', 'than', 'first', 'been', 'call', 'who', 'its', 'now', 'find', 'long', 'down', 'day', 'did', 'get', 'come', 'made', 'may', 'part'].includes(word));
  
  return [...new Set(keywords)]; // Remove duplicates
}

// Helper function to pre-filter content based on keywords
function preFilterContent(courseContent: CourseContent, keywords: string[]): any[] {
  const allContent = [
    ...courseContent.modules.map(m => ({ ...m, type: 'module' })),
    ...courseContent.pages.map(p => ({ ...p, type: 'page' })),
    ...courseContent.files.map(f => ({ ...f, type: 'file' })),
    ...courseContent.quizzes.map(q => ({ ...q, type: 'quiz' }))
  ];

  return allContent.filter(item => {
    const text = `${item.name || item.title || item.display_name || ''} ${item.description || item.body || ''}`.toLowerCase();
    return keywords.some(keyword => text.includes(keyword));
  });
}

async function filterRelevantContent(courseContent: CourseContent, assignment: any): Promise<any[]> {
  try {
    // Use ChatGPT to filter content based on assignment relevance
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    if (!openaiApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    // First, do a simple keyword-based filter to reduce content size
    const assignmentKeywords = extractKeywords(assignment);
    const preFilteredContent = preFilterContent(courseContent, assignmentKeywords);
    
    // Prepare content for filtering (limit to first 20 items to keep prompt manageable)
    const contentToFilter = preFilteredContent.slice(0, 20).map(item => ({
      type: item.type,
      content: item.name || item.title || item.display_name,
      body: item.description || item.body || item.url || ''
    }));

    const prompt = `
Analyze these course materials for relevance to assignment: "${assignment.name}"

Assignment details: ${assignment.description || 'No description'}

Return ONLY items directly related to the assignment as a JSON array. If none are relevant, return [].

Content to analyze:
${JSON.stringify(contentToFilter, null, 2)}
`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are an expert educational content analyzer. Always respond with valid JSON only.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3,
        max_tokens: 4000
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    
    // Debug: Log the response structure
    console.log('OpenAI API response:', JSON.stringify(data, null, 2));
    
    if (!data.choices || data.choices.length === 0) {
      console.error('No choices in OpenAI response:', data);
      throw new Error('No response from OpenAI API');
    }
    
    const content = data.choices[0]?.message?.content;
    if (!content) {
      console.error('No content in OpenAI response:', data.choices[0]);
      throw new Error('No content in OpenAI response');
    }
    
    let relevantContent;
    try {
      relevantContent = JSON.parse(content);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response as JSON:', content);
      throw new Error('Invalid JSON response from OpenAI');
    }
    
    return relevantContent || [];

  } catch (error) {
    console.error('Error filtering content:', error);
    // Fallback: return all content if filtering fails
    return [
      ...courseContent.modules,
      ...courseContent.pages,
      ...courseContent.files,
      ...courseContent.quizzes
    ];
  }
}

async function generateFlashcards(relevantContent: any[], assignment: any): Promise<Flashcard[]> {
  try {
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    if (!openaiApiKey) {
      throw new Error('OpenAI API key not configured');
    }

    const prompt = `
Create 8-12 flashcards for assignment: "${assignment.name}"

Content to use:
${JSON.stringify(relevantContent.slice(0, 10), null, 2)}

Return ONLY a JSON array with this exact structure (no markdown, no explanations):
[
  {
    "id": "unique_id",
    "front": "Question or term",
    "back": "Answer or definition", 
    "category": "definition|concept|example|formula|code",
    "difficulty": "easy|medium|hard"
  }
]

Focus on key terms, concepts, and examples from the content. Return only the JSON array.
`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are an expert flashcard creator. Always respond with valid JSON only.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.4,
        max_tokens: 3000
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', errorData);
      throw new Error(`OpenAI API error: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    
    // Debug: Log the response structure
    console.log('OpenAI API response for flashcards:', JSON.stringify(data, null, 2));
    
    if (!data.choices || data.choices.length === 0) {
      console.error('No choices in OpenAI response:', data);
      throw new Error('No response from OpenAI API');
    }
    
    const content = data.choices[0]?.message?.content;
    if (!content) {
      console.error('No content in OpenAI response:', data.choices[0]);
      throw new Error('No content in OpenAI response');
    }
    
    let flashcards;
    try {
      // Extract JSON from markdown code blocks if present
      let jsonContent = content;
      if (content.includes('```json')) {
        const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          jsonContent = jsonMatch[1];
        }
      }
      flashcards = JSON.parse(jsonContent);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response as JSON:', content);
      throw new Error('Invalid JSON response from OpenAI');
    }
    
    // Add unique IDs if not present
    return flashcards.map((card: any, index: number) => ({
      ...card,
      id: card.id || `flashcard_${Date.now()}_${index}`
    }));

  } catch (error) {
    console.error('Error generating flashcards:', error);
    throw new Error('Failed to generate flashcards');
  }
}
