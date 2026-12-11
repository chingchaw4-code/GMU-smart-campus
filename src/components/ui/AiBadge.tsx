import { ThumbsUp, ThumbsDown, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { apiRequest } from '../../lib/api';

interface AiBadgeProps {
  modeUsed?: 'gemini' | 'offline' | string;
  auditLogId?: number | null;
  fallbackNotice?: string;
  compact?: boolean;
}

/**
 * Mandatory Responsible AI label attached to every AI-generated output across all modules.
 */
export function AiBadge({ modeUsed = 'offline', auditLogId, fallbackNotice, compact = false }: AiBadgeProps) {
  const [vote, setVote] = useState<'up' | 'down' | null>(null);

  async function handleVote(nextVote: 'up' | 'down') {
    if (!auditLogId) return;
    setVote(nextVote);
    try {
      await apiRequest(`/responsible-ai/audit/${auditLogId}/vote`, {
        method: 'POST',
        body: { vote: nextVote },
      });
    } catch {
      // ignore silent vote error
    }
  }

  const modeLabel = modeUsed === 'gemini' ? 'Live Gemini' : 'Offline Fallback';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-[#D8A25E] dark:border-[#9E7334] bg-[#FBF6EE] dark:bg-[#2A1D0F] text-[#7A4E11] dark:text-[#E5B778] font-medium whitespace-nowrap">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#9A6B22] dark:text-[#E5B778]" />
          AI-generated · {modeLabel}
        </span>
        {!compact && (
          <span className="text-stone-500 dark:text-stone-400">
            Verify critical academic or policy figures before action
          </span>
        )}
        {fallbackNotice && (
          <span className="text-amber-700 dark:text-amber-400">{fallbackNotice}</span>
        )}
      </div>

      {auditLogId ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleVote('up')}
            aria-label="Mark AI output helpful"
            className={`p-1.5 rounded border transition-colors ${
              vote === 'up'
                ? 'border-[#5B1419] bg-[#5B1419] dark:border-[#D8A25E] dark:bg-[#821E26] text-white'
                : 'border-stone-200 dark:border-[#4A2529] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleVote('down')}
            aria-label="Mark AI output unhelpful"
            className={`p-1.5 rounded border transition-colors ${
              vote === 'down'
                ? 'border-rose-600 bg-rose-600 text-white'
                : 'border-stone-200 dark:border-[#4A2529] text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
