import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'expolead-server' });
});

app.post('/api/ai/draft-followup', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { leadName, company, position, eventName, boothNumber, interests, requestedResources, channel, notes } = req.body as {
      leadName?: string;
      company?: string;
      position?: string;
      eventName?: string;
      boothNumber?: string;
      interests?: string[];
      requestedResources?: string[];
      channel?: 'whatsapp' | 'email';
      notes?: string;
    };

    const targetChannel = channel === 'email' ? 'email' : 'whatsapp';

    const prompt = `Draft a concise, warm, business-professional ${targetChannel} follow-up message for an exhibition lead.
Visitor: ${leadName || 'Visitor'} (${position || 'Representative'} at ${company || 'their company'})
Event: ${eventName || 'Trade Exhibition'} ${boothNumber ? `(Booth ${boothNumber})` : ''}
Interests: ${(interests || []).join(', ') || 'General inquiry'}
Requested Resources: ${(requestedResources || []).join(', ') || 'Company overview'}
Team Notes: ${notes || 'Met at stand'}

Rules:
- Keep WhatsApp under 90 words; keep Email under 140 words.
- Reference the event and requested resources naturally.
- Include a clear next step (short call or demo).
- Never use emojis or gimmicky hype.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subject: { type: Type.STRING, description: 'Email subject line or short WhatsApp header' },
            message: { type: Type.STRING, description: 'Ready-to-review follow-up message body' },
          },
          required: ['subject', 'message'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json({
      subject: parsed.subject || `Following up from ${eventName || 'our booth'}`,
      message: parsed.message || '',
      channel: targetChannel,
      requiresApproval: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate follow-up draft';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/ai/suggest-copy', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { companyName, industry, eventName, offerGoal } = req.body as {
      companyName?: string;
      industry?: string;
      eventName?: string;
      offerGoal?: string;
    };

    const prompt = `Generate crisp B2B exhibition mobile visitor page copy for:
Company: ${companyName || 'Exhibitor'}
Industry: ${industry || 'B2B Services'}
Event: ${eventName || 'Trade Expo'}
Primary Offer Goal: ${offerGoal || 'Instant brochure & quote delivery'}

Provide an offer label (max 4 words), headline (max 9 words), short description (max 24 words), CTA button label (max 4 words), and 3 smart qualifying questions visitors can answer quickly on mobile.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            offerLabel: { type: Type.STRING },
            headline: { type: Type.STRING },
            description: { type: Type.STRING },
            buttonText: { type: Type.STRING },
            qualifyingQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['offerLabel', 'headline', 'description', 'buttonText', 'qualifyingQuestions'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to suggest visitor page copy';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/ai/summarize-lead', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { leadName, company, position, interests, requestedResources, notes, scoreCategory } = req.body as {
      leadName?: string;
      company?: string;
      position?: string;
      interests?: string[];
      requestedResources?: string[];
      notes?: string[];
      scoreCategory?: string;
    };

    const prompt = `Summarize this exhibition lead for a sales manager in 2 crisp sentences and recommend 1 concrete next sales action.
Lead: ${leadName || 'Visitor'}, ${position || 'Unknown role'} at ${company || 'Unknown company'}
Score tier: ${scoreCategory || 'warm'}
Interests: ${(interests || []).join(', ')}
Requested: ${(requestedResources || []).join(', ')}
Notes: ${(notes || []).join(' | ') || 'No manual notes yet'}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            nextAction: { type: Type.STRING },
          },
          required: ['summary', 'nextAction'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to summarize lead';
    return res.status(500).json({ error: message });
  }
});

app.post('/api/ai/event-summary', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    const { eventName, metrics, question } = req.body as {
      eventName?: string;
      metrics?: Record<string, unknown>;
      question?: string;
    };

    const prompt = `You are an exhibition commercial analyst. Analyze these aggregated exhibition metrics for "${eventName || 'Current Event'}" (no PII).
Metrics JSON: ${JSON.stringify(metrics || {})}
User question: ${question || 'Provide an executive performance summary highlighting conversion strengths, underperforming QR placements, and 2 actionable recommendations.'}
Be concise, quantitative, and practical.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });

    return res.json({ answer: response.text ?? '' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to analyze event metrics';
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  const httpServer = createHttpServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ExpoLead server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
