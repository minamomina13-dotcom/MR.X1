import React, { useEffect, useState } from 'react';
import { Check, Lock, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import {
  DOG_BREEDS,
  POWERUP_UPGRADES,
  SHOP_ITEMS,
  SUPPORTER_PACKS,
  getAffordableUpgradesCount,
  getPowerupLevel,
  getUpgradeToken,
} from '../data/catalog';
import { t } from '../i18n/translations';
import { soundEngine } from '../audio/soundEngine';
import { recordPurchaseReceiptDoc } from '../firebase';
import type {
  DogBreedId,
  LanguageCode,
  PlayerProgress,
  PowerupUpgradeId,
  ShopCategory,
} from '../types/game';
import { DogPreviewSVG } from './DogPreviewSVG';
import { BackButton } from './BackButton';
import { PowerupUpgradesTab } from './PowerupUpgradesTab';

export type ShopTabId = ShopCategory | 'upgrades' | 'payments';

interface CustomizeShopModalProps {
  open: boolean;
  onClose: () => void;
  lang: LanguageCode;
  progress: PlayerProgress;
  userId: string | null;
  initialTab?: ShopTabId;
  onUpdateProgress: (updater: (prev: PlayerProgress) => PlayerProgress) => void;
}

export const CustomizeShopModal: React.FC<CustomizeShopModalProps> = ({
  open,
  onClose,
  lang,
  progress,
  userId,
  initialTab = 'breed',
  onUpdateProgress,
}) => {
  const [tab, setTab] = useState<ShopTabId>(initialTab);
  const [selectedPackId, setSelectedPackId] = useState<string>(SUPPORTER_PACKS[1].id);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'apple_pay' | 'google_pay' | 'mada'>('card');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);
  const [cardLast4, setCardLast4] = useState('4242');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutMsg, setCheckoutMsg] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  if (!open) return null;

  const handleSelectOrBuyBreed = (breedId: DogBreedId, price: number) => {
    const isUnlocked = progress.unlockedItems.includes(breedId);
    if (isUnlocked) {
      soundEngine.playClick();
      onUpdateProgress((prev) => ({ ...prev, selectedBreed: breedId }));
      return;
    }
    if (progress.bones < price) return;
    soundEngine.playReward();
    onUpdateProgress((prev) => ({
      ...prev,
      bones: prev.bones - price,
      unlockedItems: [...prev.unlockedItems, breedId],
      selectedBreed: breedId,
    }));
  };

  const handleSelectOrBuyItem = (itemId: string, category: ShopCategory, price: number) => {
    const isUnlocked = progress.unlockedItems.includes(itemId);
    if (isUnlocked) {
      soundEngine.playClick();
      onUpdateProgress((prev) => ({
        ...prev,
        selectedCollar: category === 'collar' ? itemId : prev.selectedCollar,
        selectedAccessory: category === 'accessory' ? itemId : prev.selectedAccessory,
        selectedTrail: category === 'trail' ? itemId : prev.selectedTrail,
      }));
      return;
    }
    if (progress.bones < price) return;
    soundEngine.playReward();
    onUpdateProgress((prev) => ({
      ...prev,
      bones: prev.bones - price,
      unlockedItems: [...prev.unlockedItems, itemId],
      selectedCollar: category === 'collar' ? itemId : prev.selectedCollar,
      selectedAccessory: category === 'accessory' ? itemId : prev.selectedAccessory,
      selectedTrail: category === 'trail' ? itemId : prev.selectedTrail,
    }));
  };

  const handleUpgradePowerup = (id: PowerupUpgradeId) => {
    const def = POWERUP_UPGRADES.find((u) => u.id === id);
    if (!def) return;
    const currentLv = getPowerupLevel(progress.unlockedItems, id);
    if (currentLv >= def.maxLevel) return;
    const cost = def.costs[currentLv];
    if (progress.bones < cost) return;
    const token = getUpgradeToken(id, currentLv + 1);
    soundEngine.playReward();
    onUpdateProgress((prev) => ({
      ...prev,
      bones: prev.bones - cost,
      unlockedItems: prev.unlockedItems.includes(token)
        ? prev.unlockedItems
        : [...prev.unlockedItems, token],
    }));
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutBusy(true);
    setCheckoutError(null);
    setCheckoutMsg(null);
    try {
      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packId: selectedPackId,
          paymentMethod,
          cardLast4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Checkout failed');
      }
      if (userId) {
        await recordPurchaseReceiptDoc(userId, {
          packId: data.packId,
          amountUsd: data.amountUsd,
          bonesGranted: data.bonesGranted,
          paymentMethod: data.paymentMethod,
        }).catch(() => {});
      }
      soundEngine.playReward();
      onUpdateProgress((prev) => ({
        ...prev,
        bones: prev.bones + Number(data.bonesGranted || 0),
        adFreeUnlocked: prev.adFreeUnlocked || Boolean(data.adFreeUnlocked),
        supporterTier: data.supporterTier || prev.supporterTier,
      }));
      setCheckoutMsg(`${t(lang, 'purchaseSuccess')} (#${data.receiptId})`);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Payment error');
    } finally {
      setCheckoutBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-4xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white truncate">{t(lang, 'navShop')}</h2>
              <p className="text-xs sm:text-sm text-slate-400 tabular-nums">
                {t(lang, 'bones')}: <span className="font-mono-num text-amber-400 font-semibold">{progress.bones}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          {/* Live Preview Stage (hidden on full-width upgrades workshop tab) */}
          {tab !== 'upgrades' && (
            <div className="lg:col-span-4 rounded-xl bg-slate-950/70 border border-slate-800 p-5 flex flex-col items-center justify-center text-center">
              <DogPreviewSVG
                breedId={progress.selectedBreed}
                collarId={progress.selectedCollar}
                accessoryId={progress.selectedAccessory}
                className="w-44 h-40"
              />
              <div className="mt-3 text-base font-semibold text-white">
                {t(lang, `breed_${progress.selectedBreed}`)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {t(lang, `item_${progress.selectedCollar}`)} · {t(lang, `item_${progress.selectedAccessory}`)}
              </div>
              <div className="mt-1 text-xs text-amber-400">
                {t(lang, `item_${progress.selectedTrail}`)}
              </div>
            </div>
          )}

          {/* Shop Tabs & Items */}
          <div className={`${tab === 'upgrades' ? 'lg:col-span-12' : 'lg:col-span-8'} flex flex-col gap-4`}>
            {(() => {
              const affordableUpgrades = getAffordableUpgradesCount(progress.unlockedItems, progress.bones);
              return (
                <div className="flex flex-wrap gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
                  {(
                    [
                      ['breed', t(lang, 'tabBreeds')],
                      ['collar', t(lang, 'tabCollars')],
                      ['accessory', t(lang, 'tabAccessories')],
                      ['trail', t(lang, 'tabTrails')],
                      ['upgrades', t(lang, 'tabUpgrades')],
                      ['payments', t(lang, 'tabPayments')],
                    ] as [ShopTabId, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => {
                        soundEngine.playClick();
                        setTab(id);
                      }}
                      className={`relative px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                        tab === id
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      {id === 'upgrades' && (
                        <Zap className={`w-3.5 h-3.5 ${tab === id ? 'text-slate-950' : 'text-amber-400'}`} />
                      )}
                      <span>{label}</span>
                      {id === 'upgrades' && affordableUpgrades > 0 && (
                        <span
                          className={`min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-extrabold inline-flex items-center justify-center ${
                            tab === id ? 'bg-slate-950 text-amber-400' : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {affordableUpgrades}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              );
            })()}

            {tab === 'breed' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DOG_BREEDS.map((b) => {
                  const unlocked = progress.unlockedItems.includes(b.id);
                  const equipped = progress.selectedBreed === b.id;
                  const canAfford = progress.bones >= b.price;
                  return (
                    <div
                      key={b.id}
                      className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                        equipped
                          ? 'border-amber-500/70 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-lg border border-slate-700 shrink-0"
                          style={{ background: `linear-gradient(135deg, ${b.coat}, ${b.belly})` }}
                        />
                        <div>
                          <div className="text-sm font-semibold text-white">{t(lang, `breed_${b.id}`)}</div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {unlocked ? (equipped ? t(lang, 'equipped') : t(lang, 'equip')) : `${b.price} ${t(lang, 'bones')}`}
                          </div>
                        </div>
                      </div>
                      <button
                        disabled={!unlocked && !canAfford}
                        onClick={() => handleSelectOrBuyBreed(b.id, b.price)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          equipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : unlocked
                              ? 'bg-slate-800 text-white hover:bg-slate-700'
                              : canAfford
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {equipped ? (
                          <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" /> {t(lang, 'equipped')}</span>
                        ) : unlocked ? (
                          t(lang, 'equip')
                        ) : canAfford ? (
                          t(lang, 'buy')
                        ) : (
                          <span className="inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> {b.price}</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {(tab === 'collar' || tab === 'accessory' || tab === 'trail') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHOP_ITEMS.filter((item) => item.category === tab).map((item) => {
                  const unlocked = progress.unlockedItems.includes(item.id);
                  const equipped =
                    progress.selectedCollar === item.id ||
                    progress.selectedAccessory === item.id ||
                    progress.selectedTrail === item.id;
                  const canAfford = progress.bones >= item.price;

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                        equipped
                          ? 'border-amber-500/70 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-lg border border-slate-700 shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <div>
                          <div className="text-sm font-semibold text-white">{t(lang, `item_${item.id}`)}</div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {unlocked ? (equipped ? t(lang, 'equipped') : t(lang, 'equip')) : `${item.price} ${t(lang, 'bones')}`}
                          </div>
                        </div>
                      </div>
                      <button
                        disabled={!unlocked && !canAfford}
                        onClick={() => handleSelectOrBuyItem(item.id, item.category, item.price)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          equipped
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : unlocked
                              ? 'bg-slate-800 text-white hover:bg-slate-700'
                              : canAfford
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {equipped ? t(lang, 'equipped') : unlocked ? t(lang, 'equip') : `${t(lang, 'buy')} (${item.price})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'upgrades' && (
              <PowerupUpgradesTab
                lang={lang}
                progress={progress}
                onUpgrade={handleUpgradePowerup}
              />
            )}

            {tab === 'payments' && (
              <form onSubmit={handleCheckout} className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>{t(lang, 'secureCheckoutTitle')}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t(lang, 'secureCheckoutDesc')}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {SUPPORTER_PACKS.map((pack) => {
                    const active = selectedPackId === pack.id;
                    return (
                      <button
                        type="button"
                        key={pack.id}
                        onClick={() => setSelectedPackId(pack.id)}
                        className={`p-4 rounded-xl border text-start transition-colors ${
                          active
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-bold text-white">{t(lang, pack.id)}</div>
                        <div className="mt-1 text-lg font-mono-num font-bold text-amber-400">
                          +{pack.bones} {t(lang, 'bones')}
                        </div>
                        {pack.adFree && (
                          <div className="mt-1 text-xs text-emerald-400 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" /> {t(lang, 'adFreeIncluded')}
                          </div>
                        )}
                        <div className="mt-2 text-xs font-mono-num text-slate-300">${pack.priceUsd.toFixed(2)}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">{t(lang, 'paymentMethod')}</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-white"
                    >
                      <option value="card">Visa / Mastercard</option>
                      <option value="mada">Mada</option>
                      <option value="apple_pay">Apple Pay</option>
                      <option value="google_pay">Google Pay</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">{t(lang, 'cardNumberLabel')}</label>
                    <input
                      type="text"
                      maxLength={4}
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono-num text-white"
                    />
                  </div>
                </div>

                {checkoutMsg && (
                  <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300">
                    {checkoutMsg}
                  </div>
                )}
                {checkoutError && (
                  <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
                    {checkoutError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors disabled:opacity-60"
                >
                  {checkoutBusy ? '...' : t(lang, 'completePurchase')}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
