import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const SUPPORTER_PACKS: Record<string, { priceUsd: number; bones: number; adFree: boolean; tier: string }> = {
  pack_starter_bones: { priceUsd: 1.99, bones: 600, adFree: false, tier: 'supporter' },
  pack_adfree_vip: { priceUsd: 4.99, bones: 1500, adFree: true, tier: 'vip' },
  pack_champion_chest: { priceUsd: 9.99, bones: 4500, adFree: true, tier: 'champion' },
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Periodic rotating missions & live seasonal events feed
  app.get('/api/live-challenges', (_req, res) => {
    const now = new Date();
    const dayOfYear = Math.floor(
      (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24)
    );
    const weekNumber = Math.ceil(dayOfYear / 7);

    const seasonalThemes = [
      { id: 'park_sprint', titleKey: 'event_park_sprint', rewardBones: 250, targetScore: 1200, biome: 'park' },
      { id: 'canyon_leap', titleKey: 'event_canyon_leap', rewardBones: 400, targetObstacles: 35, biome: 'canyon' },
      { id: 'midnight_dash', titleKey: 'event_midnight_dash', rewardBones: 600, targetDistance: 800, biome: 'night' },
    ];
    const activeEvent = seasonalThemes[weekNumber % seasonalThemes.length];

    res.json({
      patchVersion: `2026.${String(now.getMonth() + 1).padStart(2, '0')}.${weekNumber}`,
      weekNumber,
      activeEvent,
      nextRotationIso: new Date(now.getTime() + 1000 * 60 * 60 * 24).toISOString(),
    });
  });

  // Gemini Decision 1: Support ticket categorization, severity rubric scoring & escalation checks
  app.post('/api/support/triage', async (req, res) => {
    try {
      const { subject, message, platformInfo } = req.body ?? {};
      if (typeof subject !== 'string' || typeof message !== 'string' || subject.trim().length < 2 || message.trim().length < 4) {
        res.status(400).json({ error: 'Invalid support ticket payload. Provide subject and message.' });
        return;
      }

      const decisionsAi = getDecisionsClient();
      const severityCriteria = [
        'Cosmetic or general question with no impact on gameplay.',
        'Minor annoyance or UI translation issue with an easy workaround.',
        'Gameplay bug, audio glitch, or cloud sync delay impacting enjoyment.',
        'Critical blocker: lost progress, payment/billing failure, or crash preventing play.',
      ];

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [
          {
            type: 'text',
            text: JSON.stringify({
              subject: subject.slice(0, 120),
              message: message.slice(0, 1000),
              platformInfo: typeof platformInfo === 'string' ? platformInfo.slice(0, 120) : 'web',
            }),
          },
        ],
        questions: {
          department: {
            type: 'choice',
            instructions: 'Which support category best matches this PawDash game support ticket?',
            criteria: {
              billing: 'In-app purchases, supporter packs, refunds, or missing bones after checkout.',
              sync: 'Cloud sync across devices, Google sign-in, or lost saved progress.',
              gameplay: 'Controls, jumping physics, difficulty balance, shop items, or missions.',
              technical: 'Performance, FPS lag, audio glitches, offline PWA caching, or crashes.',
              other: 'General feedback, feature ideas, or anything outside those four categories.',
            },
          },
          severity: {
            type: 'score',
            instructions: 'How severe is this player issue on the ordered support rubric?',
            criteria: severityCriteria,
          },
          urgent_escalation: {
            type: 'noul',
            instructions: 'Does this ticket describe an urgent blocker, payment error, or lost progress needing immediate priority?',
            criteria: {
              true_description: 'Payment failure, missing purchased items, crash, or lost cloud progress.',
              false_description: 'General inquiry, suggestion, cosmetic bug, or minor gameplay question.',
            },
          },
          refund_or_compensation: {
            type: 'noul',
            instructions: 'Is the player reporting a failed purchase or requesting a refund or missing virtual currency compensation?',
          },
        },
      });

      const answers = result.answers;
      if (!answers) {
        res.status(400).json({
          error: 'Support triage request was blocked or returned no decision answers.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      const deptAns = answers.department;
      const sevAns = answers.severity;
      const urgentAns = answers.urgent_escalation;
      const refundAns = answers.refund_or_compensation;

      const category = deptAns?.type === 'choice' ? deptAns.choice : 'other';
      const severityScore = sevAns?.type === 'score' ? sevAns.score : 1;
      const severityLevel =
        severityScore >= 2.5 ? 'critical' : severityScore >= 1.75 ? 'high' : severityScore >= 0.9 ? 'medium' : 'low';
      const urgentEscalation = urgentAns?.type === 'noul' ? urgentAns.noul > 0.65 : false;
      const refundFlag = refundAns?.type === 'noul' ? refundAns.noul > 0.65 : false;

      res.json({
        category,
        categoryConfidence: deptAns?.type === 'choice' ? deptAns.confidence : 0,
        severity: severityLevel,
        severityScore,
        severityLegend: sevAns?.type === 'score' ? sevAns.legend : undefined,
        urgentEscalation,
        urgentProbability: urgentAns?.type === 'noul' ? urgentAns.noul : 0,
        refundOrCompensation: refundFlag,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown support triage error';
      const status = msg.includes('GEMINI_API_KEY') ? 500 : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Gemini Decision 1: Public Leaderboard playerName & shareQuote moderation gate
  app.post('/api/leaderboard/moderate', async (req, res) => {
    try {
      const { playerName, shareQuote } = req.body ?? {};
      if (typeof playerName !== 'string' || playerName.trim().length < 1) {
        res.status(400).json({ error: 'Player name is required.' });
        return;
      }

      const decisionsAi = getDecisionsClient();
      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [
          {
            type: 'text',
            text: JSON.stringify({
              playerName: playerName.slice(0, 32),
              shareQuote: typeof shareQuote === 'string' ? shareQuote.slice(0, 120) : '',
            }),
          },
        ],
        questions: {
          is_safe_for_public: {
            type: 'noul',
            instructions: 'Are both `playerName` and `shareQuote` clean, family-friendly, and free of profanity, hate speech, harassment, or spam URLs?',
            criteria: {
              true_description: 'Clean gaming nickname and friendly score quote in any language.',
              false_description: 'Profanity, slurs, sexual content, harassment, or spam links.',
            },
          },
          tone: {
            type: 'choice',
            instructions: 'Classify the tone of this public leaderboard entry.',
            criteria: {
              friendly: 'Playful, cheerful, or neutral nickname and message.',
              competitive: 'Friendly gaming rivalry or high-score brag.',
              spam: 'Promotional links, ads, or gibberish spam.',
              inappropriate: 'Offensive, abusive, or unsafe content.',
            },
          },
        },
      });

      const answers = result.answers;
      if (!answers) {
        res.status(400).json({
          error: 'Moderation check blocked by safety filter.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      const safeAns = answers.is_safe_for_public;
      const toneAns = answers.tone;
      const isSafe = safeAns?.type === 'noul' ? safeAns.noul >= 0.6 : false;
      const tone = toneAns?.type === 'choice' ? toneAns.choice : 'friendly';

      res.json({
        approved: isSafe && tone !== 'inappropriate' && tone !== 'spam',
        safetyProbability: safeAns?.type === 'noul' ? safeAns.noul : 0,
        tone,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Moderation service error';
      const status = msg.includes('GEMINI_API_KEY') ? 500 : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Sandboxed In-App Payment Checkout Verification
  app.post('/api/payments/checkout', (req, res) => {
    const { packId, paymentMethod, cardLast4 } = req.body ?? {};
    if (typeof packId !== 'string' || !SUPPORTER_PACKS[packId]) {
      res.status(400).json({ error: 'Unknown supporter pack.' });
      return;
    }
    const allowedMethods = ['card', 'apple_pay', 'google_pay', 'mada'];
    const method = typeof paymentMethod === 'string' && allowedMethods.includes(paymentMethod) ? paymentMethod : 'card';
    const pack = SUPPORTER_PACKS[packId];
    const receiptId = `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    res.json({
      receiptId,
      packId,
      amountUsd: pack.priceUsd,
      bonesGranted: pack.bones,
      adFreeUnlocked: pack.adFree,
      supporterTier: pack.tier,
      paymentMethod: method,
      cardLast4: typeof cardLast4 === 'string' ? cardLast4.slice(0, 4) : '4242',
      verifiedAt: new Date().toISOString(),
    });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patched = result.code.replace(
            'const createWebSocketModuleRunnerTransport = (options) => {',
            'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} });\nconst _unusedCreateWebSocketModuleRunnerTransport = (options) => {'
          );
          res.type('application/javascript').send(patched);
          return;
        }
      } catch {
        // fall through to vite.middlewares
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PawDash server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
