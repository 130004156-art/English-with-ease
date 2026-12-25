import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  correctEnglishSpeech,
  createConversationSummary,
  mapGeminiHttpError,
  runConversationTurn,
  synthesizeSpeechWav,
  transcribeAudioClip,
  translateTamilToEnglish,
} from './server/gemini.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/aac',
  'audio/x-m4a',
]);

const TranslateBodySchema = z.object({
  transcript: z.string().trim().min(1).max(600),
  learningLevel: z.enum(['beginner', 'elementary', 'confident']).default('beginner'),
});

const GrammarBodySchema = z.object({
  transcript: z.string().trim().min(1).max(600),
  learningLevel: z.enum(['beginner', 'elementary', 'confident']).default('beginner'),
  commonMistakes: z.array(z.string().max(80)).max(8).default([]),
});

const ChatTurnSchema = z.object({
  role: z.enum(['assistant', 'user']),
  text: z.string().trim().min(1).max(600),
});

const ChatBodySchema = z.object({
  topic: z.string().trim().min(1).max(120),
  mode: z.enum(['tamil_supported', 'english_focused']).default('tamil_supported'),
  learningLevel: z.enum(['beginner', 'elementary', 'confident']).default('beginner'),
  commonMistakes: z.array(z.string().max(80)).max(8).default([]),
  history: z.array(ChatTurnSchema).max(30).default([]),
  userMessage: z.string().trim().max(600).optional(),
  isStart: z.boolean().default(false),
});

const SummaryBodySchema = z.object({
  topic: z.string().trim().min(1).max(120),
  history: z.array(ChatTurnSchema).min(1).max(40),
});

const TranscribeBodySchema = z.object({
  audioBase64: z.string().min(40).max(10_000_000),
  mimeType: z.string().trim().min(5).max(80),
  languageHint: z.enum(['ta-IN', 'en-IN', 'mixed']).default('mixed'),
});

const SpeakBodySchema = z.object({
  text: z.string().trim().min(1).max(500),
  language: z.enum(['en-US', 'en-IN', 'ta-IN']).default('en-US'),
  speed: z.number().min(0.6).max(1.3).default(0.9),
});

function normalizeMimeType(rawMime: string): string {
  return rawMime.split(';')[0].trim().toLowerCase();
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') });
});

app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
  const parsed = TranscribeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please send a valid short voice recording.' });
    return;
  }

  const baseMime = normalizeMimeType(parsed.data.mimeType);
  if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
    res.status(400).json({ error: 'Unsupported audio recording format on this device.' });
    return;
  }

  try {
    const transcript = await transcribeAudioClip(
      parsed.data.audioBase64,
      baseMime === 'audio/x-m4a' ? 'audio/mp4' : baseMime,
      parsed.data.languageHint,
    );
    if (!transcript) {
      res.status(422).json({ error: 'Could not hear clearly. Please speak a little closer to the microphone and try again.' });
      return;
    }
    res.json({ transcript, provider: 'gemini-3.5-transcribe' });
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/voice/speak', async (req: Request, res: Response) => {
  const parsed = SpeakBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide short text to read aloud.' });
    return;
  }

  try {
    const audioBase64 = await synthesizeSpeechWav(
      parsed.data.text,
      parsed.data.language,
      parsed.data.speed,
    );
    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/tutor/translate', async (req: Request, res: Response) => {
  const parsed = TranslateBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please speak or enter a short Tamil sentence.' });
    return;
  }

  try {
    const result = await translateTamilToEnglish(parsed.data.transcript, {
      learningLevel: parsed.data.learningLevel,
    });
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/tutor/correct', async (req: Request, res: Response) => {
  const parsed = GrammarBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please speak or enter a short English sentence.' });
    return;
  }

  try {
    const result = await correctEnglishSpeech(parsed.data.transcript, {
      learningLevel: parsed.data.learningLevel,
      commonMistakes: parsed.data.commonMistakes,
    });
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/tutor/chat', async (req: Request, res: Response) => {
  const parsed = ChatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid conversation request.' });
    return;
  }
  if (!parsed.data.isStart && (!parsed.data.userMessage || !parsed.data.userMessage.trim())) {
    res.status(400).json({ error: 'Please speak a reply first.' });
    return;
  }

  try {
    const result = await runConversationTurn(parsed.data);
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/tutor/summary', async (req: Request, res: Response) => {
  const parsed = SummaryBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Not enough conversation messages to summarize.' });
    return;
  }

  try {
    const result = await createConversationSummary(parsed.data.topic, parsed.data.history);
    res.json(result);
  } catch (err) {
    const mapped = mapGeminiHttpError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`English With Ease server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
