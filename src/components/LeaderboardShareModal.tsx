import React, { useEffect, useState } from 'react';
import { Copy, Download, Share2, Trophy, X } from 'lucide-react';
import { fetchLeaderboardEntries, publishLeaderboardEntry } from '../firebase';
import { t } from '../i18n/translations';
import { loadOfflineLeaderboard } from '../utils/storage';
import { BackButton } from './BackButton';
import type { DifficultyLevel, LanguageCode, LeaderboardEntry, PlayerProgress } from '../types/game';

interface LeaderboardShareModalProps {
  open: boolean;
  onClose: () => void;
  lang: LanguageCode;
  progress: PlayerProgress;
  currentDifficulty: DifficultyLevel;
  userId: string | null;
  isOnline: boolean;
  onSignInRequest: () => void;
}

export const LeaderboardShareModal: React.FC<LeaderboardShareModalProps> = ({
  open,
  onClose,
  lang,
  progress,
  currentDifficulty,
  userId,
  isOnline,
  onSignInRequest,
}) => {
  const [filter, setFilter] = useState<DifficultyLevel | 'all'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [playerName, setPlayerName] = useState(progress.displayName);
  const [shareQuote, setShareQuote] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [pubMsg, setPubMsg] = useState<string | null>(null);
  const [pubErr, setPubErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPlayerName(progress.displayName);
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      const localList = loadOfflineLeaderboard();
      if (!isOnline) {
        if (!cancelled) {
          setEntries(
            filter === 'all' ? localList : localList.filter((e) => e.difficulty === filter)
          );
          setLoading(false);
        }
        return;
      }
      try {
        const cloudList = await fetchLeaderboardEntries(filter);
        if (!cancelled) {
          setEntries(cloudList.length > 0 ? cloudList : localList);
        }
      } catch {
        if (!cancelled) {
          setEntries(
            filter === 'all' ? localList : localList.filter((e) => e.difficulty === filter)
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [open, filter, isOnline, progress.displayName]);

  if (!open) return null;

  const shareText = `${t(lang, 'appTitle')}: ${progress.bestScore} ${t(lang, 'score')} · ${progress.bestDistance}m (${t(lang, `diff_${currentDifficulty}`)})!`;

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: t(lang, 'appTitle'),
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    handleCopy();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadScoreCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 500);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 500);

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, 912, 452);

    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 48px Outfit, Cairo, sans-serif';
    ctx.fillText('PawDash · وثبة باو', 64, 108);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 64px Outfit, Cairo, sans-serif';
    ctx.fillText(`${progress.bestScore.toLocaleString()} PTS`, 64, 220);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px Plus Jakarta Sans, Cairo, sans-serif';
    ctx.fillText(
      `${progress.displayName}  ·  ${progress.bestDistance}m  ·  ${progress.selectedBreed.toUpperCase()}`,
      64,
      290
    );

    if (shareQuote.trim()) {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'italic 24px Plus Jakarta Sans, Cairo, sans-serif';
      ctx.fillText(`"${shareQuote.trim().slice(0, 60)}"`, 64, 360);
    }

    const link = document.createElement('a');
    link.download = `pawdash-score-${progress.bestScore}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setPublishing(true);
    setPubMsg(null);
    setPubErr(null);
    try {
      // Gemini Decision 1 public moderation check
      const modRes = await fetch('/api/leaderboard/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: playerName.trim(),
          shareQuote: shareQuote.trim(),
        }),
      });
      const modData = await modRes.json();
      if (!modRes.ok) {
        throw new Error(modData.error || 'Moderation failed');
      }
      if (!modData.approved) {
        setPubErr(t(lang, 'moderatedReject'));
        setPublishing(false);
        return;
      }

      await publishLeaderboardEntry(userId, {
        playerName: playerName.trim(),
        score: progress.bestScore,
        distance: progress.bestDistance,
        difficulty: currentDifficulty,
        breed: progress.selectedBreed,
        accessory: progress.selectedAccessory,
        shareQuote: shareQuote.trim(),
      });

      const refreshed = await fetchLeaderboardEntries(filter);
      setEntries(refreshed);
      setPubMsg(t(lang, 'newRecord'));
    } catch (err) {
      setPubErr(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-3xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-white truncate">{t(lang, 'leaderboardTitle')}</h2>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Social Sharing Row */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-white">{t(lang, 'shareRun')}</div>
              <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                {t(lang, 'best')}: {progress.bestScore} · {progress.bestDistance}m
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleNativeShare}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" /> {t(lang, 'shareRun')}
              </button>
              <button
                onClick={handleCopy}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" /> {copied ? t(lang, 'copied') : t(lang, 'copyBrag')}
              </button>
              <button
                onClick={handleDownloadScoreCard}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> {t(lang, 'downloadCard')}
              </button>
            </div>
          </div>

          {/* Publish High Score */}
          {userId && isOnline ? (
            <form onSubmit={handlePublish} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t(lang, 'playerNameLabel')}</label>
                  <input
                    type="text"
                    maxLength={32}
                    required
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t(lang, 'shareQuoteLabel')}</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={shareQuote}
                    onChange={(e) => setShareQuote(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>
              {pubErr && <div className="text-xs text-rose-400">{pubErr}</div>}
              {pubMsg && <div className="text-xs text-emerald-400">{pubMsg}</div>}
              <button
                type="submit"
                disabled={publishing || progress.bestScore <= 0}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                {publishing ? t(lang, 'publishing') : t(lang, 'publishScore')}
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-300">{t(lang, 'signInToPublish')}</span>
              {isOnline && (
                <button
                  onClick={onSignInRequest}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {t(lang, 'signInGoogle')}
                </button>
              )}
            </div>
          )}

          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
            {(['all', 'easy', 'normal', 'hard', 'extreme'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  filter === f ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {f === 'all' ? t(lang, 'filterAll') : t(lang, `diff_${f}`)}
              </button>
            ))}
          </div>

          {/* Entries List */}
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-400">...</div>
          ) : entries.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">{t(lang, 'noScoresYet')}</div>
          ) : (
            <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl overflow-hidden bg-slate-950/40">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 text-sm font-mono-num font-bold text-amber-400 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{entry.playerName}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {t(lang, `breed_${entry.breed}`)} · {t(lang, `diff_${entry.difficulty}`)}
                        {entry.shareQuote ? ` · "${entry.shareQuote}"` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="text-sm font-mono-num font-bold text-white tabular-nums">
                      {entry.score.toLocaleString()}
                    </div>
                    <div className="text-xs font-mono-num text-slate-400 tabular-nums">{entry.distance}m</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
