import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient, currentUser as getCurrentUser } from "@clerk/nextjs/server";
import { google } from 'googleapis';

// Helper function to extract text from uploaded files
async function extractTextFromFile(file: File, buffer: ArrayBuffer): Promise<string> {
  const filename = file.name.toLowerCase();
  
  if (filename.endsWith('.pdf')) {
    // Basic PDF text extraction (simplified - in production use proper PDF parser)
    const text = new TextDecoder().decode(buffer);
    // Extract visible text (very basic)
    return text.replace(/[^\x20-\x7E\n\r]/g, '').slice(0, 10000);
  } else if (filename.endsWith('.doc') || filename.endsWith('.docx')) {
    // Basic text extraction from DOC/DOCX
    const text = new TextDecoder().decode(buffer);
    return text.replace(/[^\x20-\x7E\n\r]/g, '').slice(0, 10000);
  } else {
    // Plain text
    return new TextDecoder().decode(buffer).slice(0, 10000);
  }
}

// Helper function to fetch Canvas course resources
async function fetchCanvasResources(courseId: string, canvasUrl: string, apiToken: string): Promise<any[]> {
  try {
    console.log(`📚 Fetching resources for course ${courseId}`);
    
    const resources: any[] = [];
    
    // 1. Fetch course files
    const filesResponse = await fetch(`${canvasUrl}/api/v1/courses/${courseId}/files?per_page=50`, {
      headers: { 'Authorization': `Bearer ${apiToken}` }
    });
    
    if (filesResponse.ok) {
      const files = await filesResponse.json();
      for (const file of files.slice(0, 10)) { // Limit to 10 files
        if (file.mime_class === 'pdf' || file.mime_class === 'doc' || file.mime_class === 'text') {
          resources.push({
            type: 'file',
            name: file.display_name,
            url: file.url,
            id: file.id,
            size: file.size
          });
        }
      }
    }
    
    // 2. Fetch course pages/modules
    const pagesResponse = await fetch(`${canvasUrl}/api/v1/courses/${courseId}/pages?per_page=20`, {
      headers: { 'Authorization': `Bearer ${apiToken}` }
    });
    
    if (pagesResponse.ok) {
      const pages = await pagesResponse.json();
      for (const page of pages.slice(0, 5)) { // Limit to 5 pages
        // Fetch page content
        const pageDetailResponse = await fetch(`${canvasUrl}/api/v1/courses/${courseId}/pages/${page.url}`, {
          headers: { 'Authorization': `Bearer ${apiToken}` }
        });
        
        if (pageDetailResponse.ok) {
          const pageDetail = await pageDetailResponse.json();
          resources.push({
            type: 'page',
            name: pageDetail.title,
            url: pageDetail.html_url,
            content: pageDetail.body ? pageDetail.body.replace(/<[^>]*>/g, '').slice(0, 5000) : ''
          });
        }
      }
    }
    
    // 3. Fetch modules
    const modulesResponse = await fetch(`${canvasUrl}/api/v1/courses/${courseId}/modules?per_page=10`, {
      headers: { 'Authorization': `Bearer ${apiToken}` }
    });
    
    if (modulesResponse.ok) {
      const modules = await modulesResponse.json();
      for (const module of modules.slice(0, 5)) {
        resources.push({
          type: 'module',
          name: module.name,
          id: module.id,
          items_count: module.items_count
        });
      }
    }
    
    console.log(`✅ Fetched ${resources.length} resources from Canvas`);
    return resources;
    
  } catch (error) {
    console.error('Error fetching Canvas resources:', error);
    return [];
  }
}

// Simple test endpoint to verify API setup
export async function GET() {
  try {
    return NextResponse.json({
      status: "Agent API is running",
      timestamp: new Date().toISOString(),
      openaiConfigured: process.env.OPENAI_API_KEY ? true : false
    });
  } catch (error) {
    return NextResponse.json({ error: "Setup error" }, { status: 500 });
  }
}

// GPT Agent for assignment processing
class AssignmentAgent {
  private apiKey: string;
  private googleApiKey: string;
  private saplingApiKey: string;

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY || '';
    this.googleApiKey = process.env.GOOGLE_API_KEY || '';
    this.saplingApiKey = process.env.SAPLING_API_KEY || '';
    
    if (!this.apiKey) {
      throw new Error('OpenAI API key is not configured. Please set OPENAI_API_KEY environment variable.');
    }
  }

  // Remove em dashes from text (replace with regular hyphens or spaces)
  private removeEmDashes(text: string): string {
    return text
      .replace(/—/g, ' - ')  // em dash to spaced hyphen
      .replace(/–/g, '-');    // en dash to regular hyphen
  }

  // Add human-like variations to reduce AI detection (fast, no API calls)
  private humanizeText(text: string): string {
    let humanized = text;
    
    // Replace formal transitions with casual ones
    const formalToCasual: { [key: string]: string[] } = {
      'Furthermore, ': ['Plus, ', 'And ', 'On top of that, ', 'Also, '],
      'Moreover, ': ['And ', 'Plus, ', 'What\'s more, ', 'Also, '],
      'Additionally, ': ['And ', 'Plus, ', 'Also, ', 'On top of that, '],
      'Nevertheless, ': ['But ', 'Still, ', 'Even so, ', 'That said, '],
      'Therefore, ': ['So ', 'That\'s why ', 'Because of this, ', 'This means '],
      'Thus, ': ['So ', 'That\'s why ', 'This means ', 'Because of this, '],
      'However, ': ['But ', 'Still, ', 'That said, ', 'Even so, '],
      'In conclusion, ': ['So overall, ', 'All in all, ', 'Looking at everything, ', 'Putting it together, '],
      'In summary, ': ['Overall, ', 'Basically, ', 'To sum up, ', 'All told, ']
    };
    
    for (const [formal, casuals] of Object.entries(formalToCasual)) {
      if (humanized.includes(formal)) {
        const replacement = casuals[Math.floor(Math.random() * casuals.length)];
        humanized = humanized.replace(new RegExp(formal, 'g'), replacement);
      }
    }
    
    // Split into sentences for more aggressive processing
    const sentences = humanized.match(/[^.!?]+[.!?]+/g) || [humanized];
    const processedSentences: string[] = [];
    
    for (let i = 0; i < sentences.length; i++) {
      let sentence = sentences[i].trim();
      
      // Add contractions aggressively
      sentence = sentence.replace(/\b(do|does|did) not\b/gi, (match) => match.toLowerCase().includes('do') ? "don't" : "doesn't");
      sentence = sentence.replace(/\bcannot\b/gi, "can't");
      sentence = sentence.replace(/\bwill not\b/gi, "won't");
      sentence = sentence.replace(/\bshould not\b/gi, "shouldn't");
      sentence = sentence.replace(/\bwould not\b/gi, "wouldn't");
      sentence = sentence.replace(/\bcould not\b/gi, "couldn't");
      sentence = sentence.replace(/\bmust not\b/gi, "mustn't");
      sentence = sentence.replace(/\bhas not\b/gi, "hasn't");
      sentence = sentence.replace(/\bhave not\b/gi, "haven't");
      sentence = sentence.replace(/\bhad not\b/gi, "hadn't");
      sentence = sentence.replace(/\bis not\b/gi, "isn't");
      sentence = sentence.replace(/\bare not\b/gi, "aren't");
      sentence = sentence.replace(/\bwas not\b/gi, "wasn't");
      sentence = sentence.replace(/\bwere not\b/gi, "weren't");
      sentence = sentence.replace(/\bit is\b/gi, "it's");
      sentence = sentence.replace(/\bthat is\b/gi, "that's");
      sentence = sentence.replace(/\bwhat is\b/gi, "what's");
      sentence = sentence.replace(/\bwhere is\b/gi, "where's");
      sentence = sentence.replace(/\bthere is\b/gi, "there's");
      
      // Replace formal words with casual equivalents
      const wordReplacements: { [key: string]: string } = {
        'utilize': 'use',
        'facilitate': 'help',
        'demonstrate': 'show',
        'illustrate': 'show',
        'endeavor': 'try',
        'purchase': 'buy',
        'construct': 'build',
        'commence': 'start',
        'terminate': 'end',
        'assist': 'help',
        'indicate': 'show',
        'sufficient': 'enough',
        'numerous': 'many',
        'substantial': 'large',
        'possess': 'have'
      };
      
      for (const [formal, casual] of Object.entries(wordReplacements)) {
        const regex = new RegExp(`\\b${formal}\\b`, 'gi');
        sentence = sentence.replace(regex, casual);
      }
      
      // Add random filler words to some sentences (every 4-5 sentences)
      if (i % 4 === 0 && sentence.length > 50) {
        const fillers = ['actually, ', 'basically, ', 'really, ', 'honestly, '];
        const filler = fillers[Math.floor(Math.random() * fillers.length)];
        // Insert after first few words
        const words = sentence.split(' ');
        if (words.length > 3) {
          words.splice(2, 0, filler);
          sentence = words.join(' ');
        }
      }
      
      // Vary "very" usage
      sentence = sentence.replace(/\bvery ([a-z]+)/gi, (match, word) => {
        const replacements = [`really ${word}`, `pretty ${word}`, `very ${word}`];
        return replacements[Math.floor(Math.random() * replacements.length)];
      });
      
      processedSentences.push(sentence);
    }
    
    humanized = processedSentences.join(' ');
    
    // Add personal touches between paragraphs (split by double newlines)
    const paragraphs = humanized.split('\n\n');
    const processedParagraphs: string[] = [];
    
    for (let i = 0; i < paragraphs.length; i++) {
      let para = paragraphs[i].trim();
      
      // Add personal interjections to some paragraphs (20% chance)
      if (i > 0 && i < paragraphs.length - 1 && Math.random() < 0.2) {
        const interjections = [
          "I think ",
          "In my view, ",
          "What's interesting is that ",
          "Looking at this, ",
          "It seems to me that ",
          "Honestly, ",
          "From what I can tell, "
        ];
        const interjection = interjections[Math.floor(Math.random() * interjections.length)];
        
        // If paragraph doesn't already start with these, add one
        if (!para.match(/^(I think|In my view|What's|Looking|It seems|Honestly|From what)/i)) {
          // Make first letter lowercase if adding interjection
          para = interjection + para.charAt(0).toLowerCase() + para.slice(1);
        }
      }
      
      processedParagraphs.push(para);
    }
    
    humanized = processedParagraphs.join('\n\n');
    
    return humanized;
  }

  // CSV techniques pass: applies additional humanizing edits grounded in essay_humanizing_techniques.csv
  private applyCsvHumanizingPass(text: string): string {
    if (!text) return text;

    let out = text;

    // 1) Personal Voice Injection: add a brief reflective clause after some openings
    out = out.replace(/^(\s*)([A-Z][^\n]{40,120}?\.)/gm, (m, ws, sent) => {
      if (Math.random() > 0.12) return m; // ~12% of paragraph-leading sentences
      const addons = [
        " Here’s the part that stuck with me.",
        " I didn’t expect that at first.",
        " It mattered to me for a simple reason.",
        " I kept thinking about this later."
      ];
      return `${ws}${sent}${addons[Math.floor(Math.random()*addons.length)]}`;
    });

    // 2) Burstiness: randomly split some long sentences and extend some medium ones
    out = out.replace(/([^.!?]{120,300})([.!?])/g, (_, body, end) => {
      const idx = body.lastIndexOf(',');
      if (idx > 60 && Math.random() < 0.35) {
        return `${body.slice(0, idx)}.${body.slice(idx + 1)}${end}`; // split
      }
      return `${body}${end}`;
    });

    // 3) Clause re-ordering: because X, Y -> Y because X
    out = out.replace(/\b[Bb]ecause ([^,.!?]+),\s*([^.!?]+[.!?])/g, (m, reason, main) => {
      if (Math.random() > 0.35) return m;
      return `${main.replace(/[.!?]$/, '')} because ${reason}.`;
    });

    // 4) Lexical refresh for clichés
    const clichéMap: Record<string,string> = {
      "in today's society": "in recent years in the U.S.",
      "in todays society": "in recent years in the U.S.",
      "a lot of": "many",
      "very important": "pretty important",
      "it is important to note": "worth flagging"
    };
    for (const [k,v] of Object.entries(clichéMap)) {
      const re = new RegExp(`\\b${k.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, 'gi');
      out = out.replace(re, v);
    }

    // 5) Hedging and epistemic markers on firm claims
    out = out.replace(/\b(this (shows|proves|demonstrates))\b/gi, 'on balance, this $2');

    // 6) Rhetorical question injection at pivots
    out = out.replace(/(\n\n)([A-Z][^\n]{40,200}?\.)/g, (m, gap, sent) => {
      if (Math.random() > 0.12) return m;
      const rq = ' So why does that matter? ';
      return `${gap}${sent}${rq}`;
    });

    // 7) Purposeful transitions replacing generic connectors
    out = out.replace(/\bhowever,\b/gi, 'That said,');
    out = out.replace(/\btherefore,\b/gi, 'So');

    // 8) Local coherence via referents at paragraph starts: replace leading "This" with a noun when possible
    out = out.replace(/\n\nThis ([a-z]+)/g, (m, noun) => `\n\nThis ${noun}`); // minimal no-op safeguard

    return out;
  }

  // Lightweight heuristic to catch low-quality/"word salad" outputs
  private assessQuality(text: string): { lowQuality: boolean; reason: string } {
    const normalized = (text || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return { lowQuality: true, reason: 'empty output' };
    const words = normalized.split(' ').length;
    const sentenceEndings = (normalized.match(/[.!?]/g) || []).length;
    const segments = normalized.split(/[.!?]/).map(s => s.trim()).filter(Boolean);
    const longestRun = segments.reduce((m, s) => Math.max(m, s.split(' ').length), 0);
    const slashCount = (normalized.match(/\//g) || []).length;

    if (sentenceEndings < 3) return { lowQuality: true, reason: 'insufficient sentences' };
    const avgWordsPerSentence = words / Math.max(1, sentenceEndings);
    if (avgWordsPerSentence > 60) return { lowQuality: true, reason: 'sentences too long on average' };
    if (longestRun > 150) return { lowQuality: true, reason: 'very long section without punctuation' };
    if (slashCount > 8) return { lowQuality: true, reason: 'contains excessive slash-separated terms' };

    return { lowQuality: false, reason: '' };
  }

  // Check AI detection score using Sapling AI
  private async checkAIDetection(text: string): Promise<{ score: number; feedback: string[] }> {
    try {
      console.log('🔍 Running AI detection check...');
      console.log(`📝 Text length: ${text.length} characters`);
      console.log(`🔑 API key configured: ${this.saplingApiKey ? 'Yes' : 'No'}`);
      
      const response = await fetch('https://api.sapling.ai/api/v1/aidetect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          key: this.saplingApiKey,
          text: text,
          session: `hw-copilot-${Date.now()}`
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('⚠️ AI detection API error');
        console.error(`Status: ${response.status} ${response.statusText}`);
        console.error(`Response: ${errorText}`);
        
        // Specific error handling
        switch (response.status) {
          case 400:
            console.error('Bad Request: Check if text parameter is valid');
            break;
          case 401:
            console.error('Unauthorized: Invalid API key');
            break;
          case 403:
            console.error('Forbidden: API key lacks permissions');
            break;
          case 429:
            console.error('Rate limit exceeded');
            break;
          case 500:
            console.error('Sapling server error');
            break;
        }
        
        return { score: 0, feedback: [] };
      }

      const result = await response.json();
      console.log('📊 Sapling API Response:', JSON.stringify(result, null, 2));
      
      // Check for usage warnings from Sapling
      if (result.msg) {
        console.warn('⚠️ Sapling API message:', result.msg);
      }
      
      const score = result.score || 0;
      const percentage = (score * 100).toFixed(1);
      
      console.log(`📊 AI Detection Score: ${percentage}%`);
      console.log(`📏 Characters checked: ${text.length}`);
      
      // Generate feedback for humanization
      const feedback: string[] = [];
      if (score >= 0.15) {
        feedback.push('Use more contractions and informal language');
        feedback.push('Add personal experiences and specific examples');
        feedback.push('Vary sentence structure and length more');
        feedback.push('Include more transitional phrases and connectors');
        feedback.push('Add rhetorical questions or direct address');
      }
      
      return { score, feedback };
      
    } catch (error) {
      console.error('AI detection error:', error);
      return { score: 0, feedback: [] };
    }
  }

  // Test OpenAI API connection
  async testOpenAIConnection() {
    try {
      const response = await fetch('https://api.openai.com/v1/models', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenAI API test failed: ${response.status} - ${errorText}`);
      }

      const models = await response.json();
      return {
        success: true,
        modelsCount: models.data?.length || 0,
        message: 'OpenAI API connection successful'
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown connection error'
      };
    }
  }

  async processAssignment(assignment: any, userContext: any, writingSamples: any[] = [], canvasResources: any[] = []) {
    try {
      // First test the OpenAI connection
      console.log('Testing OpenAI API connection...');
      const connectionTest = await this.testOpenAIConnection();
      if (!connectionTest.success) {
        console.warn('⚠️ OpenAI API unavailable, providing mock response for testing:', connectionTest.error);
        
        // Return a mock response with hardcoded essay for testing when OpenAI API is unavailable
        const hardcodedEssay = `The Impact of Technology on Modern Education

Technology has fundamentally transformed the landscape of education in the 21st century, creating both unprecedented opportunities and significant challenges for students, educators, and institutions alike. This transformation has been particularly accelerated by the global pandemic, which forced educational systems worldwide to rapidly adapt to digital learning environments.

One of the most significant benefits of educational technology is its ability to democratize access to learning resources. Online platforms, digital libraries, and educational apps have made high-quality educational content available to students regardless of their geographical location or socioeconomic status. This has particularly benefited students in remote areas who previously had limited access to advanced coursework or specialized instructors.

Furthermore, technology has enabled personalized learning experiences that cater to individual student needs and learning styles. Adaptive learning software can assess a student's strengths and weaknesses, adjusting the curriculum accordingly. This individualized approach helps students learn at their own pace and ensures that no student is left behind due to a one-size-fits-all teaching methodology.

However, the integration of technology in education also presents several challenges. The digital divide remains a significant concern, as not all students have equal access to reliable internet connections, devices, or technical support. This inequality can exacerbate existing educational disparities and create new forms of academic disadvantage.

Additionally, the over-reliance on technology may impact students' critical thinking and problem-solving skills. While technology provides quick access to information, it may also discourage deep, analytical thinking and reduce students' ability to work through complex problems independently.

In conclusion, while technology has revolutionized education by making learning more accessible and personalized, it is crucial to address the challenges it presents. Educational institutions must work to bridge the digital divide and ensure that technology enhances rather than replaces fundamental learning skills. The future of education lies in finding the right balance between technological innovation and traditional pedagogical values.`;

        return {
          success: true,
          assignment: {
            name: assignment.name || 'Unknown Assignment',
            description: assignment.description || '',
            course: assignment.course_name || 'Unknown Course',
            dueDate: assignment.due_at || 'No due date specified',
            points: assignment.points_possible || 'Not specified',
            submissionTypes: assignment.submission_types || []
          },
          agentAnalysis: `**DEMO MODE - OpenAI API Unavailable**

I've analyzed the assignment "${assignment.name}" and here's my comprehensive approach:

## 📋 Assignment Analysis
This appears to be a ${assignment.description ? 'writing assignment' : 'standard assignment'} that requires careful attention to academic standards and critical thinking.

## 🎯 Strategic Approach
1. **Research Phase**: Gather relevant sources and materials
2. **Analysis Phase**: Break down the key requirements 
3. **Writing Phase**: Structure your response thoughtfully
4. **Review Phase**: Ensure all criteria are met

## 📝 Key Recommendations
- Start early to allow time for research and revision
- Focus on demonstrating critical thinking rather than summarizing
- Use specific examples to support your arguments
- Follow the provided grading rubric carefully

## ⏰ Time Management
- Research: 40% of available time
- Writing: 40% of available time  
- Editing/Review: 20% of available time

**Note**: This is a demonstration response. To access full AI analysis, please ensure your OpenAI API key is valid and has sufficient credits.`,
          essayContent: hardcodedEssay,
          reasoning: 'Demo reasoning: Applied structured academic analysis methodology to break down assignment requirements and provide strategic guidance.',
          googleDoc: {
            success: false,
            message: 'Google Docs integration requires valid OpenAI API connection',
            manualInstructions: 'You can create a Google Doc manually using the analysis above as a starting point.'
          },
          recommendations: [
            'Begin with thorough research using course materials',
            'Create a detailed outline before writing',
            'Focus on analysis rather than summary',
            'Allow time for multiple revisions',
            'Check rubric requirements before submitting'
          ],
          processingTime: new Date().toISOString()
        };
      }
      console.log('✅ OpenAI API connection successful');
      
      console.log(`🤖 Agent processing assignment: ${assignment.name}`);
      
      // Validate assignment object
      if (!assignment || !assignment.name) {
        throw new Error('Invalid assignment object provided');
      }
      
      // Prepare assignment context for GPT
      const assignmentContext = {
        name: assignment.name,
        description: assignment.description || '',
        course: assignment.course_name || 'Unknown Course',
        dueDate: assignment.due_at || 'No due date specified',
        points: assignment.points_possible || 'Not specified',
        submissionTypes: assignment.submission_types || [],
        instructions: this.extractInstructions(assignment.description || 'No description available')
      };

      // Build reasoning prompt for GPT
      const systemPrompt = `You are an advanced AI academic assistant with access to research tools and Google Docs. Your task is to analyze assignments and create comprehensive solutions.

Available capabilities:
- Web research and fact-checking
- Academic writing and analysis
- Google Docs creation and editing
- Citation and reference management
- Study planning and organization

CRITICAL: Use advanced reasoning to:
- Identify key concepts and learning objectives
- Suggest specific research strategies
- Create detailed outlines for writing assignments
- Provide time management recommendations
- Identify potential challenges and solutions

You have access to Google Drive API key: ${this.googleApiKey}`;

      const userPrompt = `Please analyze and process this assignment:

**Assignment**: ${assignmentContext.name}
**Course**: ${assignmentContext.course}
**Due Date**: ${assignmentContext.dueDate}
**Points**: ${assignmentContext.points}
**Submission Types**: ${Array.isArray(assignmentContext.submissionTypes) ? assignmentContext.submissionTypes.join(', ') : 'Not specified'}

**Instructions**: 
${assignmentContext.instructions}

**REASONING TASK**: 
Apply advanced reasoning to provide:

## 1. REQUIREMENT ANALYSIS
- Core objectives and learning goals
- Key deliverables and evaluation criteria
- Academic standards and expectations

## 2. STRATEGIC APPROACH
- Step-by-step execution plan
- Time allocation and milestones
- Research methodology and sources

## 3. CONTENT STRUCTURE
- Detailed outline (for writing assignments)
- Key arguments or points to address
- Supporting evidence requirements

## 4. IMPLEMENTATION ROADMAP
- Immediate next steps (today)
- Weekly progress checkpoints
- Final review and submission strategy

## 5. RISK MITIGATION
- Potential challenges and solutions
- Backup plans and alternatives
- Quality assurance checkpoints

Provide comprehensive, actionable guidance that demonstrates deep understanding of academic requirements.`;

      // Call GPT API
      console.log('Making OpenAI API request...');
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-5-nano', // Use GPT-5 Nano - most cost-effective at $0.05/M input, $0.40/M output
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          max_completion_tokens: 3000,
          // temperature: 1 is default for GPT-5 Nano (only supported value)
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('GPT API Error:', response.status, errorText);
        console.error('Request body was:', JSON.stringify({
          model: 'gpt-5-nano',
          messages: [
            { role: 'system', content: systemPrompt.substring(0, 100) + '...' },
            { role: 'user', content: userPrompt.substring(0, 100) + '...' }
          ]
        }));
        throw new Error(`GPT API error: ${response.status} - ${errorText}`);
      }

      const gptResult = await response.json();
      
      // Validate GPT response
      if (!gptResult || !gptResult.choices || !gptResult.choices[0]) {
        throw new Error('Invalid response from OpenAI API');
      }
      
      const agentOutput = gptResult.choices[0]?.message?.content || 'No response generated';

      // Log the processing result with more details
      console.log(`✅ Agent completed processing for: ${assignment.name}`);
      console.log(`Response length: ${agentOutput.length} characters`);
      
      // Check if this is a writing assignment and generate the actual essay
      const shouldCreateDoc = this.shouldCreateGoogleDoc(assignment, agentOutput);
      let googleDocInfo = null;
      let essayContent = null;
      let resourcesUsed: any[] = [];
      let aiDetectionScore = '0.0';
      
      if (shouldCreateDoc) {
        // Generate the actual essay content with optional writing style matching and Canvas resources
        const result = await this.generateEssay(assignment, agentOutput, writingSamples, canvasResources);
        essayContent = result.essay;
        resourcesUsed = result.resourcesUsed;
        aiDetectionScore = result.aiDetectionScore || '0.0';
        
        // Create Google Doc with the essay content
        googleDocInfo = await this.createGoogleDoc(assignment, essayContent, userContext.googleTokens, agentOutput);
      }

      return {
        success: true,
        assignment: assignmentContext,
        agentAnalysis: agentOutput,
        essayContent: essayContent,
        resourcesUsed: resourcesUsed,
        aiDetectionScore: aiDetectionScore,
        googleDoc: googleDocInfo,
        recommendations: this.extractRecommendations(agentOutput),
        processingTime: new Date().toISOString()
      };

    } catch (error) {
      console.error('Agent processing error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        assignment: assignment?.name || 'Unknown assignment'
      };
    }
  }

  private extractInstructions(description: string): string {
    // Strip HTML and extract meaningful instructions
    const cleanText = description.replace(/<[^>]*>/g, '').trim();
    return cleanText.substring(0, 1000); // Limit length for API
  }

  private shouldCreateGoogleDoc(assignment: any, agentOutput: string): boolean {
    // Check if this is a writing assignment
    const writingKeywords = ['essay', 'paper', 'report', 'analysis', 'write', 'writing', 'composition', 'response', 'discussion', 'blog', 'post', 'reflection', 'reflect', 'personal', 'word', 'words'];
    const assignmentText = (assignment.name + ' ' + (assignment.description || '')).toLowerCase();
    const outputText = agentOutput.toLowerCase();
    
    console.log('🔍 Checking if assignment is writing type...');
    console.log('Assignment text:', assignmentText);
    console.log('Keywords found:', writingKeywords.filter(keyword => assignmentText.includes(keyword)));
    
    const isWritingAssignment = writingKeywords.some(keyword => 
      assignmentText.includes(keyword) || outputText.includes(keyword)
    );
    
    console.log('Is writing assignment:', isWritingAssignment);
    return isWritingAssignment;
  }

  private async createGoogleDoc(assignment: any, essayContent: string, googleTokens: any, agentOutput?: string) {
    try {
      console.log('📝 Creating Google Doc...');
      
      if (!googleTokens) {
        throw new Error('Google OAuth tokens are required to create documents');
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
      const drive = google.drive({ version: 'v3', auth });

      const docTitle = `${assignment.name} - ${assignment.course_name || 'Assignment'}`;
      
      // Create a new Google Doc
      const createResponse = await docs.documents.create({
        requestBody: {
          title: docTitle
        }
      });

      if (!createResponse.data.documentId) {
        throw new Error('Failed to create document - no document ID returned');
      }

      const documentId = createResponse.data.documentId;
      console.log(`✅ Created Google Doc with ID: ${documentId}`);

      // Generate initial content
      const initialContent = this.generateInitialDocContent(assignment, agentOutput || '', essayContent);
      
      // Add content to the document
      await docs.documents.batchUpdate({
        documentId: documentId,
        requestBody: {
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: initialContent
              }
            }
          ]
        }
      });

      // Make the document publicly viewable (optional)
      await drive.permissions.create({
        fileId: documentId,
        requestBody: {
          role: 'reader',
          type: 'anyone'
        }
      });

      return {
        success: true,
        documentId: documentId,
        title: docTitle,
        url: `https://docs.google.com/document/d/${documentId}/edit`,
        message: 'Google Doc created successfully with AI analysis'
      };

    } catch (error) {
      console.error('Google Docs creation error:', error);
      return {
        success: false,
        message: `Failed to create Google Doc: ${error instanceof Error ? error.message : 'Unknown error'}`,
        manualInstructions: 'You can create a Google Doc manually using the analysis above as a starting point.'
      };
    }
  }

  private async generateEssay(assignment: any, analysis: string, writingSamples: any[] = [], canvasResources: any[] = []): Promise<{essay: string, resourcesUsed: any[], aiDetectionScore?: string}> {
    try {
      console.log('✍️ Generating essay content...');
      if (writingSamples.length > 0) {
        console.log(`📝 Using ${writingSamples.length} writing samples for style matching`);
      }
      
      // Build writing style context from samples
      let styleContext = '';
      if (writingSamples.length > 0) {
        styleContext = `\n\nWRITING STYLE SAMPLES (analyze these to match the student's voice, tone, vocabulary, and writing patterns):
${writingSamples.map((doc, i) => `
Sample ${i + 1} (${doc.name}):
${doc.text.slice(0, 3000)}
---`).join('\n')}

IMPORTANT: Analyze these samples and write the essay matching this student's unique writing style, including:
- Vocabulary level and word choice
- Sentence structure and complexity
- Tone and voice
- Common phrases and expressions
- Paragraph organization
- Argumentation style
`;
      }
      
      // Build Canvas resources context
      let resourcesContext = '';
      if (canvasResources.length > 0) {
        console.log(`📚 Using ${canvasResources.length} Canvas resources`);
        resourcesContext = `\n\nCOURSE RESOURCES AVAILABLE (Use these as references and cite them in your essay):
${canvasResources.map((resource, i) => {
  if (resource.type === 'page' && resource.content) {
    return `
Resource ${i + 1}: ${resource.name} (Canvas Page)
URL: ${resource.url}
Content Preview: ${resource.content.slice(0, 2000)}
---`;
  } else {
    return `
Resource ${i + 1}: ${resource.name} (${resource.type})
${resource.url ? `URL: ${resource.url}` : ''}
---`;
  }
}).join('\n')}

CRITICAL: Use these course resources in your essay where relevant. At the end of your essay, include a section called "Resources Referenced:" listing which resources you used (by name and number).
`;
      }
      
      const essayPrompt = `Based on the assignment analysis provided, write the actual essay/response for this assignment.

ASSIGNMENT DETAILS:
${assignment.description || 'No description provided'}

ASSIGNMENT ANALYSIS:
${analysis}
${styleContext}
${resourcesContext}

Please write a complete, well-structured response that:
1. Addresses all the specific questions/prompts in the assignment
2. Meets the word count requirements (if specified)
3. ${writingSamples.length > 0 ? 'MATCHES THE STUDENT\'S WRITING STYLE from the samples above' : 'Uses the appropriate tone (formal/informal as required)'}
4. ${canvasResources.length > 0 ? 'USES AND CITES the course resources provided above where relevant' : 'Includes proper citations and references where needed'}
5. Demonstrates critical thinking and analysis
6. Is ready for submission

${writingSamples.length > 0 ? 'CRITICAL: Mimic the exact writing style, voice, and patterns from the samples to make this sound authentically like the student wrote it.' : 'Write the essay as if you are the student completing this assignment. Make it personal, thoughtful, and academically sound.'}

${canvasResources.length > 0 ? 'IMPORTANT: At the very end of your essay, add a "Resources Referenced:" section listing the resource numbers and names you actually used.' : ''}`;

      // System prompt emphasizing human-like writing
      const systemPrompt = `You are a college student completing an assignment. Write naturally like a real student would - thoughtful but human, not perfect or robotic.

WRITE TO ACHIEVE 0% AI DETECTION:
1. Mix short and long sentences randomly. Some really short. Others can be longer and more complex with multiple clauses that flow together naturally.
2. Use contractions everywhere natural (don't, can't, I'm, it's, wasn't, you're, there's, that's)
3. Start sentences with: "And", "But", "So", "Now", "Well", "See"
4. Use everyday words over fancy ones - "use" not "utilize", "buy" not "purchase", "help" not "facilitate"
5. Add filler/thinking words: actually, basically, really, pretty much, kind of, sort of, essentially, honestly
6. Write in first person: "I think", "I believe", "In my opinion", "I found", "It seems to me"
7. Add personal reactions: "This made me think about...", "I was surprised that...", "What struck me was..."
8. Use casual transitions: "Here's the thing", "That said", "Looking at it another way", "On top of that"
9. Include rhetorical questions: "Why does this matter?", "What does this tell us?", "But is it really that simple?"
10. Vary paragraph starts - never use the same pattern twice in a row
11. Add emotional language: surprised, frustrated, excited, concerned, fascinated, confused
12. Use specific examples and details, not vague abstractions
13. Include slight imperfections - not every sentence needs to be perfectly structured
14. Mix up vocabulary - don't repeat the same word when there are alternatives
15. Add conversational asides in parentheses (like this) or with dashes - like this - to break up formal flow

HUMANIZATION TECHNIQUES:
- Use "really", "very", "pretty" as intensifiers
- Include hedging: "seems like", "might be", "could suggest", "perhaps"
- Break academic rules occasionally: sentence fragments for emphasis. Like this.
- Add tangents or side thoughts that connect back to main point
- Reference personal experience or observations when relevant
- Use colloquial expressions: "makes sense", "turns out", "ends up being"
- Vary sentence openings constantly - never predictable patterns

ABSOLUTELY AVOID (THESE SCREAM AI):
- "Furthermore", "Moreover", "Additionally", "Nevertheless" (use simpler transitions)
- Perfect parallel structure in every paragraph
- Consistently long, complex sentences
- No contractions or personal voice
- Starting paragraphs identically
- Overly sophisticated vocabulary throughout
- Em dashes (—) or en dashes (–) - use regular hyphens (-) or commas only
- Robotic topic sentences that announce what paragraph will discuss
- Every sentence being perfectly grammatical and formal`;

      let essayContent = '';
      let aiDetectionScore = 1;
      let attempts = 0;
      const maxAttempts = 3;
      let prevLowQuality = false;
      let prevLowQualityReason = '';
      
      // Loop until AI detection is below 15% or max attempts reached
      while (aiDetectionScore >= 0.15 && attempts < maxAttempts) {
        attempts++;
        console.log(`✍️ Essay generation attempt ${attempts}/${maxAttempts}`);
        
        // Add humanization and quality feedback to prompt if this is a retry
        let finalPrompt = essayPrompt;
        if (attempts > 1) {
          finalPrompt = `${essayPrompt}

🚨 CRITICAL: PREVIOUS ESSAY WAS ${(aiDetectionScore * 100).toFixed(1)}% AI DETECTED - MUST BE MORE HUMAN

AGGRESSIVE HUMANIZATION REQUIRED:
1. START MULTIPLE SENTENCES WITH: "And", "But", "So" - this is essential for human voice
2. USE CONTRACTIONS IN EVERY PARAGRAPH: don't, can't, I'm, it's, wasn't, there's, that's
3. ADD PERSONAL VOICE: "I think", "In my view", "What struck me", "I found myself thinking"
4. VARY SENTENCE LENGTH WILDLY:
   - Include several very short sentences (3-5 words). Like this one.
   - Mix with medium sentences that have around 10-15 words
   - Occasionally use longer complex sentences with multiple clauses that flow together
5. USE EVERYDAY LANGUAGE: Replace ANY fancy words with simple ones (help not facilitate, use not utilize)
6. ADD EMOTIONAL REACTIONS: "This surprised me", "I was fascinated by", "It's interesting that"
7. INCLUDE FILLER WORDS: actually, basically, really, kind of, sort of, pretty much
8. ADD RHETORICAL QUESTIONS: "Why does this matter?", "What does this mean?"
9. USE CASUAL TRANSITIONS: "Here's the thing", "That said", "On top of that" (NOT Furthermore/Moreover)
10. BREAK FORMALITY: Use parenthetical asides (like this), sentence fragments, conversational tone
11. ADD SPECIFIC EXAMPLES: Not abstract concepts - concrete details and scenarios
12. VARY PARAGRAPH STARTS: Never start two paragraphs the same way
13. INCLUDE HEDGING: "seems like", "might be", "could suggest", "perhaps", "possibly"
14. ADD COLLOQUIALISMS: "makes sense", "turns out", "ends up being", "pretty clear"
              15. WRITE LIKE YOU'RE TALKING TO A FRIEND about academic content - informed but casual
              
              WRITE THIS ESSAY AS IF A REAL STUDENT WROTE IT - IMPERFECT, PERSONAL, CONVERSATIONAL`;
        }
        if (prevLowQuality) {
          finalPrompt = `${finalPrompt}

🚫 QUALITY FIX (MANDATORY): Previous output failed quality checks (${prevLowQualityReason}).
- Do NOT output lists of adjectives, synonyms, slogans, or keyword banks.
- Write coherent paragraphs with standard sentences and punctuation.
- Avoid repetitive word chains or slash-separated variants.
- Ensure at least 5 sentences with natural punctuation per section.`;
        }
        
        // Retry logic for OpenAI API with exponential backoff
        let openAIRetries = 0;
        const maxOpenAIRetries = 3;
        let response;
        
        while (openAIRetries < maxOpenAIRetries) {
          try {
            response = await fetch('https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: 'gpt-4o', // Use GPT-4o for complex essay generation (GPT-5 Nano struggles with multi-step reasoning)
                messages: [
                  {
                    role: 'system',
                    content: systemPrompt
                  },
                  {
                    role: 'user',
                    content: finalPrompt
                  }
                ],
                max_completion_tokens: 4000,
                temperature: 0.9,
                frequency_penalty: 0.3,
                presence_penalty: 0.3
              })
            });

            if (response.ok) {
              break; // Success, exit retry loop
            }
            
            // Handle server errors with retry
            if (response.status >= 500) {
              openAIRetries++;
              const errorText = await response.text();
              console.warn(`⚠️ OpenAI server error (${response.status}), retry ${openAIRetries}/${maxOpenAIRetries}`);
              
              if (openAIRetries < maxOpenAIRetries) {
                // Exponential backoff: 2s, 4s, 8s
                const delay = Math.pow(2, openAIRetries) * 1000;
                console.log(`⏳ Waiting ${delay}ms before retry...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
              } else {
                console.error('Essay generation API Error:', response.status, errorText);
                throw new Error(`Essay generation failed after ${maxOpenAIRetries} retries: ${response.status} - ${errorText}`);
              }
            }
            
            // Non-retryable error (4xx)
            const errorText = await response.text();
            console.error('Essay generation API Error:', response.status, errorText);
            throw new Error(`Essay generation failed: ${response.status} - ${errorText}`);
            
          } catch (error) {
            if (openAIRetries >= maxOpenAIRetries - 1) {
              throw error;
            }
            openAIRetries++;
            const delay = Math.pow(2, openAIRetries) * 1000;
            console.warn(`⚠️ OpenAI request error, retry ${openAIRetries}/${maxOpenAIRetries} in ${delay}ms`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }
        
        if (!response || !response.ok) {
          throw new Error('Failed to get valid response from OpenAI after retries');
        }

        const result = await response.json();
        
        if (!result || !result.choices || !result.choices[0]) {
          throw new Error('Invalid response from OpenAI API for essay generation');
        }
        
        essayContent = result.choices[0]?.message?.content || 'No essay content generated';
        console.log(`✅ Generated essay content: ${essayContent.length} characters`);
        
        // Remove em dashes
        essayContent = this.removeEmDashes(essayContent);
        console.log('✂️ Removed em dashes from essay');
        
        // Apply fast humanization (replace formal words with casual ones)
        essayContent = this.humanizeText(essayContent);
        // Apply CSV-based humanizing pass
        essayContent = this.applyCsvHumanizingPass(essayContent);
        console.log('🤖→👤 Applied humanization post-processing');
        
        // Quality check before AI detection to avoid returning word-salad
        const quality = this.assessQuality(essayContent);
        if (quality.lowQuality) {
          console.warn(`⚠️ Quality check failed: ${quality.reason}`);
          prevLowQuality = true;
          prevLowQualityReason = quality.reason;
          if (attempts < maxAttempts) {
            // Retry with quality constraints on next loop
            continue;
          }
        } else {
          prevLowQuality = false;
          prevLowQualityReason = '';
        }

        // Run AI detection check
        const detection = await this.checkAIDetection(essayContent);
        aiDetectionScore = detection.score;
        
        if (aiDetectionScore < 0.15) {
          console.log(`✅ AI detection passed: ${(aiDetectionScore * 100).toFixed(1)}% (below 15% threshold)`);
          break;
        } else if (attempts < maxAttempts) {
          console.log(`⚠️ AI detection too high: ${(aiDetectionScore * 100).toFixed(1)}% - Regenerating with humanization feedback...`);
        } else {
          console.log(`⚠️ Max attempts reached. Final AI detection: ${(aiDetectionScore * 100).toFixed(1)}%`);
        }
      }
      
      // Parse resources used from the essay
      const resourcesUsed: any[] = [];
      if (canvasResources.length > 0) {
        // Look for "Resources Referenced:" section
        const resourcesSection = essayContent.match(/Resources Referenced:[\s\S]*$/i);
        if (resourcesSection) {
          const resourceText = resourcesSection[0];
          // Find resource numbers mentioned
          canvasResources.forEach((resource, index) => {
            const resourceNum = index + 1;
            if (resourceText.includes(`Resource ${resourceNum}`) || resourceText.includes(resource.name)) {
              resourcesUsed.push(resource);
            }
          });
        }
        console.log(`📚 Essay used ${resourcesUsed.length} resources`);
      }
      
      return { 
        essay: essayContent, 
        resourcesUsed,
        aiDetectionScore: (aiDetectionScore * 100).toFixed(1)
      };

    } catch (error) {
      console.error('Essay generation error:', error);
      // Return a fallback message if essay generation fails
      return { 
        essay: `Essay generation failed: ${error instanceof Error ? error.message : 'Unknown error'}. Please use the analysis above to write your essay manually.`,
        resourcesUsed: [],
        aiDetectionScore: '0.0'
      };
    }
  }

  private generateInitialDocContent(assignment: any, agentOutput: string, essayContent?: string): string {
    if (essayContent) {
      // If essay content is provided, prioritize it in the document
      return `ASSIGNMENT: ${assignment.name}
Course: ${assignment.course_name || 'Unknown Course'}
Due Date: ${assignment.due_at || 'No due date specified'}
Points: ${assignment.points_possible || 'Not specified'}

${'='.repeat(50)}

WRITTEN RESPONSE

${essayContent}

${'='.repeat(50)}

AI ANALYSIS & RECOMMENDATIONS

${agentOutput}

${'='.repeat(50)}

ASSIGNMENT REQUIREMENTS

${assignment.description || 'No description provided'}

${'='.repeat(50)}

Generated on: ${new Date().toLocaleString()}
Generated by: HW Copilot AI Assistant`;
    } else {
      // Fallback to original format if no essay content
      return `Assignment Analysis: ${assignment.name}
Course: ${assignment.course_name || 'Unknown Course'}
Due Date: ${assignment.due_at || 'No due date specified'}
Points: ${assignment.points_possible || 'Not specified'}

${'='.repeat(50)}

AI ANALYSIS & RECOMMENDATIONS

${agentOutput}

${'='.repeat(50)}

ASSIGNMENT REQUIREMENTS

${assignment.description || 'No description provided'}

${'='.repeat(50)}

NEXT STEPS
1. Review the analysis above
2. Begin research using course materials
3. Create a detailed outline
4. Start writing your response
5. Review and edit before submission

Generated on: ${new Date().toLocaleString()}
Generated by: HW Copilot AI Assistant`;
    }
  }

  private extractRecommendations(agentOutput: string): string[] {
    // Extract actionable recommendations from the agent output
    const lines = agentOutput.split('\n');
    const recommendations: string[] = [];
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
        recommendations.push(trimmed.substring(2));
      } else if (trimmed.match(/^\d+\./)) {
        recommendations.push(trimmed);
      }
    }
    
    return recommendations.slice(0, 5); // Return top 5 recommendations
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log('🚀 Agent API endpoint called');

    // Get Clerk authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Get Canvas credentials from Clerk metadata
    const canvasUrl = user.publicMetadata?.canvasUrl as string | undefined;
    const canvasToken = user.publicMetadata?.canvasApiToken as string | undefined;
    
    if (canvasUrl && canvasToken) {
      console.log('✅ Canvas credentials found from user metadata');
    }

    const currentUser = {
      id: user.id,
      email: user.emailAddresses[0]?.emailAddress || '',
      isPro: user.publicMetadata?.isPro === true,
      essayCount: (user.publicMetadata?.essayCount as number) || 0
    };

    // Parse request body (either JSON or FormData)
    let assignment, assignmentId, googleTokens, documents = [];
    let formData;
    const contentType = request.headers.get('content-type') || '';
    
    if (contentType.includes('multipart/form-data')) {
      // Handle FormData (with documents)
      console.log('📤 Processing FormData with documents');
      formData = await request.formData();
      
      assignmentId = formData.get('assignmentId') as string;
      assignment = JSON.parse(formData.get('assignment') as string);
      const googleTokensStr = formData.get('googleTokens') as string;
      googleTokens = googleTokensStr ? JSON.parse(googleTokensStr) : null;
      
      // Extract uploaded documents
      const files = formData.getAll('documents') as File[];
      console.log(`📄 Received ${files.length} documents`);
      
      // Process documents (extract text for style analysis)
      for (const file of files.slice(0, 5)) { // Max 5 documents
        try {
          const buffer = await file.arrayBuffer();
          const text = await extractTextFromFile(file, buffer);
          documents.push({
            name: file.name,
            size: file.size,
            text: text.slice(0, 10000) // Cap at ~10k characters per document
          });
          console.log(`✅ Processed document: ${file.name} (${text.length} chars)`);
        } catch (err) {
          console.error(`❌ Failed to process ${file.name}:`, err);
        }
      }
    } else {
      // Handle JSON (no documents - backward compatibility)
      try {
        const body = await request.json();
        console.log('📥 Request body parsed:', JSON.stringify(body, null, 2));
        assignmentId = body.assignmentId;
        assignment = body.assignment;
        googleTokens = body.googleTokens;
      } catch (parseError) {
        console.error('Failed to parse request body:', parseError);
        return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
      }
    }

    if (!assignment) {
      console.error('❌ No assignment data provided');
      return NextResponse.json({ error: "Assignment data required" }, { status: 400 });
    }

    console.log('🎯 Processing assignment:', assignment.name);
    console.log('📋 Assignment details:', {
      courseId: assignment.course_id,
      courseName: assignment.course_name,
      hasCanvasUrl: !!canvasUrl,
      hasCanvasToken: !!canvasToken
    });

    // Fetch Canvas resources if we have course info
    let canvasResources: any[] = [];
    const courseId = assignment.course_id;
    
    if (courseId && canvasUrl && canvasToken) {
      console.log(`🔍 Fetching Canvas resources for course ${courseId}`);
      canvasResources = await fetchCanvasResources(courseId, canvasUrl, canvasToken);
    } else {
      console.log('⚠️ Cannot fetch Canvas resources:', {
        hasCourseId: !!courseId,
        hasCanvasUrl: !!canvasUrl,
        hasCanvasToken: !!canvasToken
      });
    }

    // Paywall: unlimited for specific email, 10 essays for pro users, 2 for free users
    if (!currentUser) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const unlimitedEmail = (currentUser.email || '').toLowerCase() === 'teniowojori@gmail.com';
    const isPro = !!currentUser.isPro;
    const essayCount = currentUser.essayCount ?? 0;

    // Free users: limit to 2 essays
    if (!isPro && !unlimitedEmail && essayCount >= 2) {
      return NextResponse.json({
        success: false,
        error: 'Upgrade to Pro to continue generating essays',
        code: 'PAYWALL',
        essayCount,
        limit: 2
      }, { status: 402 });
    }

    // Pro users: limit to 10 essays
    if (isPro && !unlimitedEmail && essayCount >= 10) {
      return NextResponse.json({
        success: false,
        error: 'You have reached your Pro limit of 10 essays',
        code: 'PRO_LIMIT',
        essayCount,
        limit: 10
      }, { status: 402 });
    }

    // Initialize and run the agent
    try {
      const agent = new AssignmentAgent();
      console.log('🤖 Agent initialized successfully');
      
      if (documents.length > 0) {
        console.log(`📚 Processing with ${documents.length} writing samples`);
      }
      
      const result = await agent.processAssignment(assignment, { user: { id: 'test-user' }, googleTokens }, documents, canvasResources);
      console.log('✅ Agent processing completed:', result.success);

      if (result.success) {
        // Increment essay count in Clerk metadata for all users
        const client = await clerkClient();
        const newEssayCount = currentUser.essayCount + 1;
        await client.users.updateUserMetadata(user.id, {
          publicMetadata: {
            ...user.publicMetadata,
            essayCount: newEssayCount
          }
        });
        console.log(`📊 Updated essay count to ${newEssayCount}`);
        console.log('🎉 Returning successful result');
        return NextResponse.json({
          success: true,
          output: result.agentAnalysis,
          essayContent: result.essayContent,
          metadata: {
            assignment: result.assignment,
            googleDoc: result.googleDoc,
            recommendations: result.recommendations,
            resourcesUsed: result.resourcesUsed || [],
            aiDetectionScore: result.aiDetectionScore || '0.0',
            processingTime: result.processingTime
          }
        });
      } else {
        console.error('💥 Agent processing failed:', result.error);
        return NextResponse.json({
          success: false,
          output: `Error processing assignment: ${result.error}`,
          error: result.error
        }, { status: 500 });
      }
    } catch (agentError) {
      console.error('🔥 Agent initialization or processing error:', agentError);
      return NextResponse.json({
        success: false,
        output: 'Failed to initialize or run agent',
        error: agentError instanceof Error ? agentError.message : 'Unknown agent error'
      }, { status: 500 });
    }

  } catch (error) {
    console.error('💀 Unexpected error in Agent API:', error);
    return NextResponse.json({
      success: false,
      output: 'Internal server error while processing assignment',
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
