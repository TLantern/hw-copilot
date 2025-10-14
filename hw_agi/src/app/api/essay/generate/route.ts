import { NextRequest, NextResponse } from "next/server";
import { currentUser as getCurrentUser } from "@clerk/nextjs/server";

// Helper function to extract text from uploaded files
async function extractTextFromFile(file: File, buffer: ArrayBuffer): Promise<string> {
  const filename = file.name.toLowerCase();
  
  if (filename.endsWith('.pdf')) {
    const text = new TextDecoder().decode(buffer);
    return text.replace(/[^\x20-\x7E\n\r]/g, '').slice(0, 10000);
  } else if (filename.endsWith('.doc') || filename.endsWith('.docx')) {
    const text = new TextDecoder().decode(buffer);
    return text.replace(/[^\x20-\x7E\n\r]/g, '').slice(0, 10000);
  } else {
    return new TextDecoder().decode(buffer).slice(0, 10000);
  }
}

// Analyze writing style from sample documents
function analyzeWritingStyle(documents: Array<{ name: string; text: string }>): string {
  if (!documents.length) {
    return "Write in a natural, conversational academic style.";
  }

  let combinedText = documents.map(d => d.text).join('\n\n');
  combinedText = combinedText.slice(0, 5000);

  const sentences = combinedText.match(/[^.!?]+[.!?]+/g) || [];
  const avgSentenceLength = sentences.length > 0 
    ? combinedText.split(/\s+/).length / sentences.length 
    : 15;

  const hasContractions = /\b(don't|can't|won't|it's|that's|I'm)\b/i.test(combinedText);
  const hasFirstPerson = /\b(I|my|me|mine)\b/i.test(combinedText);
  const hasCasualLanguage = /\b(really|pretty|actually|basically|honestly|just)\b/i.test(combinedText);

  let styleDescription = "Write ";
  
  if (avgSentenceLength < 15) {
    styleDescription += "in short, punchy sentences. ";
  } else if (avgSentenceLength > 25) {
    styleDescription += "in longer, more complex sentences with multiple clauses. ";
  } else {
    styleDescription += "with a mix of short and medium-length sentences. ";
  }

  if (hasContractions) {
    styleDescription += "Use contractions naturally. ";
  }

  if (hasFirstPerson) {
    styleDescription += "Include first-person perspective where appropriate. ";
  }

  if (hasCasualLanguage) {
    styleDescription += "Use casual, conversational language with filler words like 'really', 'actually', 'basically'. ";
  } else {
    styleDescription += "Use clear, direct language. ";
  }

  return styleDescription + "Match the overall tone and voice of the sample documents.";
}

// Remove em dashes
function removeEmDashes(text: string): string {
  return text
    .replace(/—/g, ' - ')
    .replace(/–/g, '-');
}

// Humanize text
function humanizeText(text: string): string {
  let humanized = text;
  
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
  
  const sentences = humanized.match(/[^.!?]+[.!?]+/g) || [humanized];
  const processedSentences: string[] = [];
  
  for (let i = 0; i < sentences.length; i++) {
    let sentence = sentences[i].trim();
    
    sentence = sentence.replace(/\b(do|does|did) not\b/gi, (match) => match.toLowerCase().includes('do') ? "don't" : "doesn't");
    sentence = sentence.replace(/\bcannot\b/gi, "can't");
    sentence = sentence.replace(/\bwill not\b/gi, "won't");
    sentence = sentence.replace(/\bshould not\b/gi, "shouldn't");
    sentence = sentence.replace(/\bwould not\b/gi, "wouldn't");
    sentence = sentence.replace(/\bcould not\b/gi, "couldn't");
    sentence = sentence.replace(/\bit is\b/gi, "it's");
    sentence = sentence.replace(/\bthat is\b/gi, "that's");
    
    const wordReplacements: { [key: string]: string } = {
      'utilize': 'use',
      'facilitate': 'help',
      'demonstrate': 'show',
      'endeavor': 'try',
      'sufficient': 'enough',
      'numerous': 'many',
      'substantial': 'large',
      'possess': 'have'
    };
    
    for (const [formal, casual] of Object.entries(wordReplacements)) {
      const regex = new RegExp(`\\b${formal}\\b`, 'gi');
      sentence = sentence.replace(regex, casual);
    }
    
    if (i % 4 === 0 && sentence.length > 50) {
      const fillers = ['actually, ', 'basically, ', 'really, ', 'honestly, '];
      const filler = fillers[Math.floor(Math.random() * fillers.length)];
      const words = sentence.split(' ');
      if (words.length > 3) {
        words.splice(2, 0, filler);
        sentence = words.join(' ');
      }
    }
    
    processedSentences.push(sentence);
  }
  
  return processedSentences.join(' ');
}

// CSV humanizing pass
function applyCsvHumanizingPass(text: string): string {
  if (!text) return text;
  let out = text;

  out = out.replace(/^(\s*)([A-Z][^\n]{40,120}?\.)/gm, (m, ws, sent) => {
    if (Math.random() > 0.12) return m;
    const addons = [
      " Here's the part that stuck with me.",
      " I didn't expect that at first.",
      " It mattered to me for a simple reason.",
      " I kept thinking about this later."
    ];
    return `${ws}${sent}${addons[Math.floor(Math.random()*addons.length)]}`;
  });

  out = out.replace(/\b[Bb]ecause ([^,.!?]+),\s*([^.!?]+[.!?])/g, (m, reason, main) => {
    if (Math.random() > 0.35) return m;
    return `${main.replace(/[.!?]$/, '')} because ${reason}.`;
  });

  const clichéMap: Record<string,string> = {
    "in today's society": "in recent years",
    "a lot of": "many",
    "very important": "pretty important"
  };
  for (const [k,v] of Object.entries(clichéMap)) {
    const re = new RegExp(`\\b${k.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, 'gi');
    out = out.replace(re, v);
  }

  out = out.replace(/\bhowever,\b/gi, 'That said,');
  out = out.replace(/\btherefore,\b/gi, 'So');

  return out;
}

// AI detection check
async function checkAIDetection(text: string, saplingApiKey: string): Promise<{ score: number; feedback: string[] }> {
  try {
    const response = await fetch('https://api.sapling.ai/api/v1/aidetect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: saplingApiKey,
        text: text,
        session: `hw-copilot-essay-${Date.now()}`
      })
    });

    if (!response.ok) {
      return { score: 0, feedback: [] };
    }

    const result = await response.json();
    const score = result.score || 0;
    console.log(`📊 AI Detection Score: ${(score * 100).toFixed(1)}%`);
    
    return { score, feedback: [] };
  } catch (error) {
    console.error('AI detection error:', error);
    return { score: 0, feedback: [] };
  }
}

export async function POST(request: NextRequest) {
  try {
    // Get Clerk authenticated user
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const currentUserData = {
      id: user.id,
      email: user.emailAddresses[0]?.emailAddress || '',
      isPro: user.publicMetadata?.isPro === true,
      essayCount: (user.publicMetadata?.essayCount as number) || 0
    };

    // Check essay limits
    const unlimitedEmail = (currentUserData.email || '').toLowerCase() === 'teniowojori@gmail.com';
    const isPro = !!currentUserData.isPro;
    const essayCount = currentUserData.essayCount ?? 0;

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

    console.log('📤 Processing essay generation request');
    
    // Parse FormData
    const formData = await request.formData();
    const prompt = formData.get('prompt') as string;
    const files = formData.getAll('documents') as File[];

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    console.log(`📝 Prompt: ${prompt.slice(0, 100)}...`);
    console.log(`📄 Received ${files.length} documents`);

    // Process uploaded documents for tone analysis
    const documents: Array<{ name: string; size: number; text: string }> = [];
    for (const file of files.slice(0, 5)) {
      try {
        const buffer = await file.arrayBuffer();
        const text = await extractTextFromFile(file, buffer);
        documents.push({
          name: file.name,
          size: file.size,
          text: text.slice(0, 10000)
        });
        console.log(`✅ Processed document: ${file.name} (${text.length} chars)`);
      } catch (err) {
        console.error(`❌ Failed to process ${file.name}:`, err);
      }
    }

    // Analyze writing style from documents
    const styleGuidance = analyzeWritingStyle(documents);
    console.log(`🎨 Style guidance: ${styleGuidance}`);

    // Get OpenAI API key
    const apiKey = process.env.OPENAI_API_KEY;
    const saplingApiKey = process.env.SAPLING_API_KEY || '';
    if (!apiKey) {
      return NextResponse.json({ error: 'OpenAI API not configured' }, { status: 500 });
    }

    // Create system and user prompts
    const systemPrompt = `You are an expert academic essay writer. Your task is to write high-quality, human-like essays based on the user's prompt and writing style guidance.

CRITICAL RULES:
1. Write naturally and conversationally
2. Use contractions and informal language where appropriate
3. Vary sentence structure and length
4. Include personal insights and specific examples
5. Avoid overly formal or robotic language
6. Make the writing feel authentic and human
7. Follow the writing style guidance provided`;

    const userPrompt = `Write an essay based on the following prompt:

${prompt}

WRITING STYLE GUIDANCE:
${styleGuidance}

${documents.length > 0 ? `I've uploaded ${documents.length} sample document(s) that represent my writing style. Please match the tone, voice, and style of these samples.` : ''}

Write a complete, well-structured essay that addresses this prompt while following the style guidance above.`;

    console.log(`🤖 Calling OpenAI API...`);

    // Call OpenAI API
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        max_completion_tokens: 4000,
        temperature: 0.8
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API Error:', response.status, errorText);
      return NextResponse.json({ error: 'Failed to generate essay' }, { status: 500 });
    }

    const result = await response.json();
    let essay = result.choices[0]?.message?.content || '';

    console.log(`✅ Essay generated: ${essay.length} characters`);

    // Apply humanization passes
    essay = removeEmDashes(essay);
    console.log('✂️ Removed em dashes');
    
    essay = humanizeText(essay);
    console.log('🤖→👤 Applied humanization');
    
    essay = applyCsvHumanizingPass(essay);
    console.log('📝 Applied CSV humanizing techniques');

    // Run AI detection
    let aiDetectionScore = '0.0';
    if (saplingApiKey) {
      const detection = await checkAIDetection(essay, saplingApiKey);
      aiDetectionScore = (detection.score * 100).toFixed(1);
      console.log(`📊 Final AI Detection: ${aiDetectionScore}%`);
    }

    // Calculate word count
    const wordCount = essay.trim().split(/\s+/).filter((w: string) => w.length > 0).length;

    return NextResponse.json({
      success: true,
      essay: essay,
      wordCount: wordCount,
      aiDetectionScore: aiDetectionScore,
      documentsProcessed: documents.length
    });

  } catch (error) {
    console.error('Essay generation error:', error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

