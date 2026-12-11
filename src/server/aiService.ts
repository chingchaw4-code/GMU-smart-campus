import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import type { DatabaseSync } from 'node:sqlite';
import { anonymizePromptText, validateAiPrompt } from '../lib/aiAlgorithms.ts';

export interface AiGenerationRequest {
  db: DatabaseSync;
  userId: number;
  userRole: string;
  module: string;
  systemPrompt: string;
  userPrompt: string;
  jsonMode?: boolean;
  responseSchema?: Schema;
  piiRecords?: Array<{ name?: string; usn?: string; email?: string }>;
  offlineBuilder: (sanitizedPrompt: string) => string;
}

export interface AiGenerationResult {
  text: string;
  modeUsed: 'gemini' | 'offline';
  auditLogId: number;
  anonymized: boolean;
  fallbackNotice?: string;
}

// Per-user sliding window rate limiter: 25 AI calls per 5 minutes
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_CALLS = 25;
const userCallTimestamps = new Map<number, number[]>();

export function getUserRateLimitStatus(userId: number): { used: number; limit: number; remaining: number } {
  const now = Date.now();
  const list = (userCallTimestamps.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  userCallTimestamps.set(userId, list);
  return {
    used: list.length,
    limit: RATE_MAX_CALLS,
    remaining: Math.max(0, RATE_MAX_CALLS - list.length),
  };
}

function consumeRateLimit(userId: number): boolean {
  const status = getUserRateLimitStatus(userId);
  if (status.remaining <= 0) return false;
  const list = userCallTimestamps.get(userId) ?? [];
  list.push(Date.now());
  userCallTimestamps.set(userId, list);
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getConfiguredAiMode(db: DatabaseSync): 'auto' | 'gemini' | 'offline' {
  const row = db.prepare("SELECT value FROM campus_settings WHERE key = 'ai_mode'").get() as { value: string } | undefined;
  const val = (row?.value || process.env.AI_MODE || 'auto').toLowerCase();
  if (val === 'offline' || val === 'gemini') return val;
  return 'auto';
}

export function hasLiveGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

/**
 * Provider-agnostic AI generation entrypoint with Responsible AI safeguards:
 * - Prompt injection & academic-integrity filtering
 * - Automatic PII anonymization prior to external API transmission
 * - Per-user rate limiting
 * - Automatic timeout & offline fallback
 * - Audit logging into `ai_audit_logs`
 */
export async function generateAI(req: AiGenerationRequest): Promise<AiGenerationResult> {
  const start = Date.now();
  const summary = req.userPrompt.replace(/\s+/g, ' ').trim().slice(0, 140);

  // 1. Safety & Academic Integrity guard
  const safety = validateAiPrompt(req.userPrompt);
  if (!safety.allowed) {
    const info = req.db
      .prepare(
        `INSERT INTO ai_audit_logs (user_id, user_role, module, prompt_summary, mode_used, anonymized, blocked_reason, latency_ms, created_at)
         VALUES (?, ?, ?, ?, 'offline', 1, ?, ?, ?)`
      )
      .run(req.userId, req.userRole, req.module, summary, safety.reason || 'Blocked', Date.now() - start, new Date().toISOString());
    const err = new Error(safety.reason || 'Request blocked by Responsible AI policy.');
    (err as Error & { statusCode?: number; auditLogId?: number }).statusCode = 400;
    (err as Error & { auditLogId?: number }).auditLogId = Number(info.lastInsertRowid);
    throw err;
  }

  // 2. Per-user rate limiting
  if (!consumeRateLimit(req.userId)) {
    const err = new Error('AI rate limit reached (25 requests per 5 minutes). Please wait a moment and try again.');
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  // 3. Anonymize PII before any external call
  const sanitizedPrompt = anonymizePromptText(req.userPrompt, req.piiRecords ?? []);
  const configuredMode = getConfiguredAiMode(req.db);
  const client = configuredMode === 'offline' ? null : getGeminiClient();

  let modeUsed: 'gemini' | 'offline' = 'offline';
  let outputText = '';
  let fallbackNotice: string | undefined;

  if (client) {
    try {
      const geminiPromise = client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: sanitizedPrompt,
        config: {
          systemInstruction:
            `${req.systemPrompt}\n\nSafety rule: Refuse academic dishonesty (e.g. writing full graded exam answers). Never invent university policies.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
          ...(req.responseSchema ? { responseSchema: req.responseSchema } : {}),
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini API timeout after 14s')), 14000)
      );

      const response = await Promise.race([geminiPromise, timeoutPromise]);
      const text = (response.text ?? '').trim();
      if (text) {
        outputText = text;
        modeUsed = 'gemini';
      } else {
        throw new Error('Empty response from Gemini');
      }
    } catch (err) {
      fallbackNotice =
        err instanceof Error
          ? `Switched to Offline Fallback Mode (${err.message.slice(0, 70)}).`
          : 'Switched to Offline Fallback Mode.';
      outputText = req.offlineBuilder(sanitizedPrompt);
      modeUsed = 'offline';
    }
  } else {
    outputText = req.offlineBuilder(sanitizedPrompt);
    modeUsed = 'offline';
  }

  const latencyMs = Date.now() - start;
  const auditInfo = req.db
    .prepare(
      `INSERT INTO ai_audit_logs (user_id, user_role, module, prompt_summary, mode_used, anonymized, blocked_reason, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, 1, '', ?, ?)`
    )
    .run(req.userId, req.userRole, req.module, summary, modeUsed, latencyMs, new Date().toISOString());

  return {
    text: outputText,
    modeUsed,
    auditLogId: Number(auditInfo.lastInsertRowid),
    anonymized: true,
    fallbackNotice,
  };
}
