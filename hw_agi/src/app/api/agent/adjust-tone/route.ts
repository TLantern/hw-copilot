import { NextRequest, NextResponse } from "next/server";
import { currentUser as getCurrentUser } from "@clerk/nextjs/server";

// Helper functions from main agent
function removeEmDashes(text: string): string {
  return text
    .replace(/—/g, ' - ')
    .replace(/–/g, '-');
}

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
      'numerous': 'many'
    };
    
    for (const [formal, casual] of Object.entries(wordReplacements)) {
      const regex = new RegExp(`\\b${formal}\\b`, 'gi');
      sentence = sentence.replace(regex, casual);
    }
    
    processedSentences.push(sentence);
  }
  
  return processedSentences.join(' ');
}

function applyCsvHumanizingPass(text: string): string {
  if (!text) return text;
  let out = text;

  out = out.replace(/^(\s*)([A-Z][^\n]{40,120}?\.)/gm, (m, ws, sent) => {
    if (Math.random() > 0.12) return m;
    const addons = [" Here's the part that stuck with me.", " I didn't expect that at first."];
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

async function checkAIDetection(text: string, saplingApiKey: string): Promise<{ score: number; feedback: string[] }> {
  try {
    const response = await fetch('https://api.sapling.ai/api/v1/aidetect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: saplingApiKey,
        text: text,
        session: `hw-copilot-tone-${Date.now()}`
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

    // Paywall: Check limits for tone changes
    const unlimitedEmail = (currentUserData.email || '').toLowerCase() === 'teniowojori@gmail.com';
    const isPro = !!currentUserData.isPro;
    const essayCount = currentUserData.essayCount ?? 0;

    // Free users: limit to 2 essays
    if (!isPro && !unlimitedEmail && essayCount >= 2) {
      return NextResponse.json({
        success: false,
        error: 'Upgrade to Pro to continue adjusting tone',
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

    const { essayContent, tone, assignment } = await request.json();

    if (!essayContent || !tone) {
      return NextResponse.json({ error: 'Essay content and tone required' }, { status: 400 });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    const saplingApiKey = process.env.SAPLING_API_KEY || '';
    if (!apiKey) {
      return NextResponse.json({ error: 'OpenAI API not configured' }, { status: 500 });
    }

    // Create tone-specific prompts
    const tonePrompts: { [key: string]: string } = {
      informal: `Rewrite this essay in an informal, conversational tone. Use everyday language, contractions, first-person perspective where appropriate, shorter sentences, and a friendly voice. The essay should sound natural and approachable, like you're explaining ideas to a friend while still being thoughtful and coherent.`,
      balanced: `Rewrite this essay in a balanced, natural tone. Use clear, accessible language while maintaining academic credibility. Mix simple and complex sentences, use some contractions naturally, and write in a personable but professional voice.`,
      professional: `Rewrite this essay in a professional business tone. Use clear, confident language, industry-appropriate terminology, active voice, and direct communication. The writing should be polished, authoritative, and suitable for a corporate or professional setting.`
    };

    const systemPrompt = `You are an expert writing assistant. Your task is to rewrite essays while maintaining the same content, arguments, and structure, but adjusting only the writing tone and style.

CRITICAL RULES:
1. Keep ALL the same points, arguments, and evidence
2. Maintain the same structure and organization
3. Keep the same approximate length
4. Only change the writing style and tone
5. Do NOT add new information or remove existing content
6. Preserve all citations and references`;

    const userPrompt = `${tonePrompts[tone] || tonePrompts.balanced}

Original Essay:
${essayContent}

Assignment Context: ${assignment?.name || 'N/A'}

Rewrite the essay maintaining all content but adjusting ONLY the tone and style as specified above.`;

    console.log(`🎨 Adjusting tone to: ${tone}`);
    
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
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API Error:', response.status, errorText);
      return NextResponse.json({ error: 'Failed to adjust tone' }, { status: 500 });
    }

    const result = await response.json();
    let adjustedEssay = result.choices[0]?.message?.content || essayContent;

    console.log(`✅ Tone adjusted: ${adjustedEssay.length} characters`);

    // Apply humanization passes
    adjustedEssay = removeEmDashes(adjustedEssay);
    console.log('✂️ Removed em dashes');
    
    adjustedEssay = humanizeText(adjustedEssay);
    console.log('🤖→👤 Applied humanization');
    
    adjustedEssay = applyCsvHumanizingPass(adjustedEssay);
    console.log('📝 Applied CSV humanizing techniques');

    // Run AI detection
    let aiDetectionScore = '0.0';
    if (saplingApiKey) {
      const detection = await checkAIDetection(adjustedEssay, saplingApiKey);
      aiDetectionScore = (detection.score * 100).toFixed(1);
      console.log(`📊 Final AI Detection: ${aiDetectionScore}%`);
    }

    return NextResponse.json({
      success: true,
      adjustedEssay: adjustedEssay,
      output: adjustedEssay,
      tone: tone,
      aiDetectionScore: aiDetectionScore
    });

  } catch (error) {
    console.error('Tone adjustment error:', error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}

