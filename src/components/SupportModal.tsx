import React, { useEffect, useState } from 'react';
import { LifeBuoy, Send, X } from 'lucide-react';
import { createSupportTicketDoc, fetchMySupportTickets } from '../firebase';
import { t } from '../i18n/translations';
import type { LanguageCode, SupportTicket } from '../types/game';
import { BackButton } from './BackButton';

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
  lang: LanguageCode;
  userId: string | null;
  isOnline: boolean;
  onSignInRequest: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({
  open,
  onClose,
  lang,
  userId,
  isOnline,
  onSignInRequest,
}) => {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestTriage, setLatestTriage] = useState<{
    category: string;
    severity: string;
    urgentEscalation: boolean;
    refundOrCompensation: boolean;
  } | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    if (!open || !userId || !isOnline) return;
    fetchMySupportTickets(userId)
      .then(setTickets)
      .catch(() => {});
  }, [open, userId, isOnline]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setLatestTriage(null);
    try {
      const res = await fetch('/api/support/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: subject.trim(),
          message: message.trim(),
          platformInfo: navigator.userAgent.slice(0, 100),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Support triage request failed');
      }

      setLatestTriage({
        category: data.category,
        severity: data.severity,
        urgentEscalation: Boolean(data.urgentEscalation),
        refundOrCompensation: Boolean(data.refundOrCompensation),
      });

      const summary = `${data.category.toUpperCase()} · ${data.severity.toUpperCase()}${
        data.urgentEscalation ? ' · URGENT' : ''
      }`;

      if (userId) {
        await createSupportTicketDoc(userId, {
          subject: subject.trim(),
          message: message.trim(),
          category: data.category,
          severity: data.severity,
          urgentEscalation: Boolean(data.urgentEscalation),
          triageSummary: summary,
        });
        const refreshed = await fetchMySupportTickets(userId);
        setTickets(refreshed);
      }

      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Support request error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-2xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <LifeBuoy className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-white truncate">{t(lang, 'supportTitle')}</h2>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <p className="text-sm text-slate-400">{t(lang, 'supportDesc')}</p>

          {!userId && (
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-300">{t(lang, 'signInToPublish')}</span>
              {isOnline && (
                <button
                  onClick={onSignInRequest}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white whitespace-nowrap"
                >
                  {t(lang, 'signInGoogle')}
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">{t(lang, 'subjectLabel')}</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">{t(lang, 'messageLabel')}</label>
              <textarea
                required
                minLength={4}
                maxLength={1000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
                {error}
              </div>
            )}

            {latestTriage && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35 space-y-1.5">
                <div className="text-xs font-bold text-emerald-300">{t(lang, 'triageResult')}</div>
                <div className="text-sm text-white">
                  {latestTriage.category.toUpperCase()} · {latestTriage.severity.toUpperCase()}
                  {latestTriage.urgentEscalation ? ` · ${t(lang, 'urgentBadge')}` : ''}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isOnline}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {submitting ? t(lang, 'submitting') : t(lang, 'submitTicket')}
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-sm font-bold text-white">{t(lang, 'myTickets')}</h3>
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950/40 overflow-hidden">
                {tickets.map((tk) => (
                  <div key={tk.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{tk.subject}</div>
                      <div className="text-xs text-slate-400 truncate">{tk.triageSummary}</div>
                    </div>
                    <span className="text-xs font-mono-num text-amber-400 shrink-0">{tk.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
