import React, { useState } from 'react';
import { Cloud, Download, Globe, Monitor, RefreshCw, Volume2, Wifi, WifiOff, X } from 'lucide-react';
import { t } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppSettings, GraphicsQuality, LanguageCode, PlayerProgress } from '../types/game';
import { BackButton } from './BackButton';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  progress: PlayerProgress;
  userEmail: string | null;
  userId: string | null;
  isOnline: boolean;
  syncing: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  progress,
  userEmail,
  userId,
  isOnline,
  syncing,
  onSignIn,
  onSignOut,
  onSyncNow,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!open) return null;

  const lang = settings.language;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-2xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <h2 className="text-lg sm:text-xl font-bold text-white truncate">{t(lang, 'settingsTitle')}</h2>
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
          {/* Language */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Globe className="w-4 h-4 text-amber-400" />
              <span>{t(lang, 'languageLabel')}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['ar', 'العربية'],
                  ['en', 'English'],
                  ['fr', 'Français'],
                  ['es', 'Español'],
                ] as [LanguageCode, string][]
              ).map(([code, label]) => (
                <button
                  key={code}
                  onClick={() => onUpdateSettings((prev) => ({ ...prev, language: code }))}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    settings.language === code
                      ? 'border-amber-500 bg-amber-500 text-slate-950'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Audio */}
          <section className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Volume2 className="w-4 h-4 text-amber-400" />
                <span>{t(lang, 'audioSection')}</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.muted}
                  onChange={(e) => onUpdateSettings((p) => ({ ...p, muted: e.target.checked }))}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>{t(lang, 'muteAll')}</span>
              </label>
            </div>

            {(
              [
                ['masterVolume', 'masterVol'],
                ['sfxVolume', 'sfxVol'],
                ['musicVolume', 'musicVol'],
              ] as const
            ).map(([field, labelKey]) => (
              <div key={field} className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>{t(lang, labelKey)}</span>
                  <span className="font-mono-num tabular-nums">{Math.round(settings[field] * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[field]}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({ ...p, [field]: Number(e.target.value) }))
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            ))}
          </section>

          {/* Graphics */}
          <section className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Monitor className="w-4 h-4 text-amber-400" />
              <span>{t(lang, 'graphicsSection')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['low', t(lang, 'gfxLow')],
                  ['medium', t(lang, 'gfxMedium')],
                  ['high', t(lang, 'gfxHigh')],
                ] as [GraphicsQuality, string][]
              ).map(([q, label]) => (
                <button
                  key={q}
                  onClick={() => onUpdateSettings((p) => ({ ...p, graphicsQuality: q }))}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                    settings.graphicsQuality === q
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-slate-900 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.reducedMotion}
                  onChange={(e) => onUpdateSettings((p) => ({ ...p, reducedMotion: e.target.checked }))}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>{t(lang, 'reducedMotion')}</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoRestartOnLoss}
                  onChange={(e) => onUpdateSettings((p) => ({ ...p, autoRestartOnLoss: e.target.checked }))}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>{t(lang, 'autoRestartOnLoss')}</span>
              </label>
            </div>
          </section>

          {/* Cloud Sync & Offline PWA */}
          <section className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Cloud className="w-4 h-4 text-sky-400" />
                <span>{t(lang, 'cloudSyncSection')}</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                {isOnline ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
                {isOnline ? t(lang, 'onlineStatus') : t(lang, 'offlineStatus')}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">{t(lang, 'offlineModeReady')}</p>

            <div className="flex flex-wrap items-center gap-2.5">
              {userId ? (
                <>
                  <button
                    onClick={onSyncNow}
                    disabled={!isOnline || syncing}
                    className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {t(lang, 'syncNow')}
                  </button>
                  <button
                    onClick={onSignOut}
                    className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    {t(lang, 'signOut')} ({userEmail})
                  </button>
                </>
              ) : (
                <button
                  onClick={onSignIn}
                  disabled={!isOnline}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
                >
                  {t(lang, 'signInGoogle')}
                </button>
              )}

              {!isInstalled && isInstallable && (
                <button
                  onClick={install}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t(lang, 'installApp')}
                </button>
              )}

              {!isInstalled && !isInstallable && isIOS && (
                <button
                  onClick={() => setShowIOSGuide((v) => !v)}
                  className="px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  {t(lang, 'installApp')}
                </button>
              )}
            </div>

            {showIOSGuide && (
              <p className="text-xs text-slate-300 p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                Safari: Tap Share then Add to Home Screen.
              </p>
            )}

            {progress.lastSyncedAt && (
              <div className="text-[11px] text-slate-500 font-mono-num">
                {t(lang, 'syncedAt')}: {new Date(progress.lastSyncedAt).toLocaleString()}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
