import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Eye,
  Gem,
  Lock,
  Plane,
  Rocket,
  RotateCcw,
  ShoppingBag,
  Store,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { PILOT_RANKS } from '../../data';
import {
  DEFAULT_EQUIPPED_GEAR,
  PILOT_GEAR_BY_ID,
  PILOT_GEAR_RARITY_META,
  PILOT_GEAR_SLOT_LABELS,
  type EquippedPilotGear,
} from '../../data/pilotGearCatalog';
import type { PilotMarketListingDoc } from '../../types';
import { playAircraftFlyby, playLevelFanfare, playTileClick } from '../../utils/gameSfx';
import { type RankedLeaderboardEntry } from './LeaderboardPilotModal';
import { Pilot3DCanvas, type HangarCameraPresetId } from './Pilot3DCanvas';

interface PlayerStallModalProps {
  seller: RankedLeaderboardEntry | null;
  onClose: () => void;
  onRequireLogin?: () => void;
  onOpenPilot3D?: (entry: RankedLeaderboardEntry) => void;
}

export function PlayerStallModal({
  seller,
  onClose,
  onRequireLogin,
  onOpenPilot3D,
}: PlayerStallModalProps) {
  const {
    profile,
    firebaseUser,
    hangarState,
    gemBreakdown,
    activeMarketListings,
    buyFromPlayerStall,
    cancelMyStallListing,
  } = useApp();

  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [celebrateTrigger, setCelebrateTrigger] = useState(0);
  const [requestedPreset, setRequestedPreset] = useState<HangarCameraPresetId>('full');

  const sellerListings = useMemo(() => {
    if (!seller) return [];
    return activeMarketListings.filter((l) => l.sellerUid === seller.uid && l.status === 'active');
  }, [activeMarketListings, seller]);

  useEffect(() => {
    if (!seller) return;
    setConfirmBuyId(null);
    setBusyListingId(null);
    setCelebrateTrigger(0);
    setRequestedPreset('full');
    setSelectedListingId(null);
  }, [seller?.uid]);

  useEffect(() => {
    if (!seller) return;
    if (sellerListings.length === 0) {
      setSelectedListingId(null);
      return;
    }
    const stillExists = sellerListings.some((l) => l.listingId === selectedListingId);
    if (!stillExists) {
      const first = sellerListings[0];
      setSelectedListingId(first.listingId);
      setRequestedPreset(first.slot === 'aircraft' ? 'aircraft' : 'full');
    }
  }, [seller, sellerListings, selectedListingId]);

  useEffect(() => {
    if (!seller) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyListingId) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [seller, busyListingId, onClose]);

  const currentUid = profile?.uid || firebaseUser?.uid || null;
  const isOwnStall = Boolean(seller && currentUid && seller.uid === currentUid);
  const ownedSet = useMemo(() => new Set(hangarState.ownedItemIds), [hangarState.ownedItemIds]);

  const selectedListing = useMemo(
    () => sellerListings.find((l) => l.listingId === selectedListingId) ?? sellerListings[0] ?? null,
    [sellerListings, selectedListingId]
  );

  const previewEquipped = useMemo<EquippedPilotGear>(() => {
    const base: EquippedPilotGear = currentUid
      ? {
          ...hangarState.equipped,
          gender: hangarState.pilotGender ?? hangarState.equipped.gender ?? 'male',
        }
      : {
          gender: seller?.pilotEquipped?.gender === 'female' ? 'female' : 'male',
          helmet: seller?.pilotEquipped?.helmet || DEFAULT_EQUIPPED_GEAR.helmet,
          goggles: seller?.pilotEquipped?.goggles || DEFAULT_EQUIPPED_GEAR.goggles,
          suit: seller?.pilotEquipped?.suit || DEFAULT_EQUIPPED_GEAR.suit,
          scarf: seller?.pilotEquipped?.scarf || DEFAULT_EQUIPPED_GEAR.scarf,
          backpack: seller?.pilotEquipped?.backpack || DEFAULT_EQUIPPED_GEAR.backpack,
          companion: seller?.pilotEquipped?.companion || DEFAULT_EQUIPPED_GEAR.companion,
          aircraft: seller?.pilotEquipped?.aircraft || DEFAULT_EQUIPPED_GEAR.aircraft,
        };

    if (!selectedListing) return base;
    return {
      ...base,
      [selectedListing.slot]: selectedListing.itemId,
    };
  }, [currentUid, hangarState.equipped, hangarState.pilotGender, seller?.pilotEquipped, selectedListing]);

  if (!seller || typeof document === 'undefined') return null;

  const pilotRank = PILOT_RANKS[seller.currentLevel] || PILOT_RANKS.A1;

  const handleSelectPreview = (listing: PilotMarketListingDoc) => {
    playTileClick();
    setSelectedListingId(listing.listingId);
    setRequestedPreset(listing.slot === 'aircraft' ? 'aircraft' : 'full');
  };

  const handleConfirmPurchase = async (listing: PilotMarketListingDoc) => {
    if (busyListingId) return;
    setBusyListingId(listing.listingId);
    try {
      const ok = await buyFromPlayerStall(listing.listingId);
      if (ok) {
        if (listing.slot === 'aircraft') {
          playAircraftFlyby();
        } else {
          playLevelFanfare();
        }
        setConfirmBuyId(null);
        setCelebrateTrigger((c) => c + 1);
      }
    } finally {
      setBusyListingId(null);
    }
  };

  const handleReclaimOwn = async (listing: PilotMarketListingDoc) => {
    if (busyListingId) return;
    setBusyListingId(listing.listingId);
    try {
      const ok = await cancelMyStallListing(listing.listingId);
      if (ok) {
        playTileClick();
      }
    } finally {
      setBusyListingId(null);
    }
  };

  const selectedCatalogItem = selectedListing ? PILOT_GEAR_BY_ID[selectedListing.itemId] : null;
  const previewBannerText = selectedListing
    ? `Đang xem thử 3D: ${selectedCatalogItem?.nameVi || selectedListing.itemNameVi} (${selectedListing.askingPriceGems.toLocaleString('vi-VN')} Ngọc)`
    : null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/80 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-stall-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyListingId) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-5xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-950/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-extrabold text-emerald-600 dark:text-emerald-400">
                <Store className="w-3.5 h-3.5" />
                Gian hàng học viên
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-[#D94E00] dark:text-[#FF8524] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                Hạng #{seller.globalRank}
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {pilotRank.rankVi} · CEFR {seller.currentLevel}
              </span>
            </div>
            <h3
              id="player-stall-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate mt-0.5"
            >
              Gian hàng của {seller.displayName}
              {isOwnStall && (
                <span className="ml-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF8524]">
                  (Của bạn)
                </span>
              )}
            </h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUid && (
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800/80 bg-sky-50/80 dark:bg-sky-950/40 text-xs font-extrabold text-sky-700 dark:text-sky-300 tabular-nums">
                <Gem className="w-3.5 h-3.5 text-sky-500" />
                <span>{gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc</span>
              </div>
            )}
            {onOpenPilot3D && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPilot3D(seller);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800/80 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>My Pilot</span>
              </button>
            )}
            <button
              type="button"
              disabled={busyListingId !== null}
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Đóng gian hàng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Content */}
        <div className="min-h-0 flex-1 flex flex-col lg:grid lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left: Live 3D Try-On Canvas */}
          <div className="lg:col-span-5 p-3.5 sm:p-5 bg-slate-950/95 flex flex-col gap-2.5 shrink-0 lg:shrink lg:min-h-0">
            <Pilot3DCanvas
              equipped={previewEquipped}
              celebrateTrigger={celebrateTrigger}
              requestedPreset={requestedPreset}
              previewBadgeText={previewBannerText}
              className="h-[310px] min-h-[310px] sm:h-[340px] sm:min-h-[340px] lg:h-full lg:min-h-[400px] w-full shrink-0 lg:shrink lg:flex-1"
            />
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                {currentUid
                  ? 'Ướm thử trực tiếp lên Phi công 3D của bạn'
                  : 'Kéo để xoay 360° xem chi tiết vật phẩm'}
              </span>
              {selectedListing?.slot === 'aircraft' && (
                <button
                  type="button"
                  onClick={() =>
                    setRequestedPreset((prev) => (prev === 'aircraft' ? 'full' : 'aircraft'))
                  }
                  className="inline-flex items-center gap-1 font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                >
                  <Plane className="w-3.5 h-3.5" />
                  <span>{requestedPreset === 'aircraft' ? 'Góc toàn cảnh' : 'Soi máy bay'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Active Stall Listings */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col gap-4 shrink-0 lg:shrink lg:min-h-0 lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                  Vật phẩm đang bày bán ({sellerListings.length})
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isOwnStall
                    ? 'Đây là các vật phẩm bạn đang niêm yết trên Gian hàng công khai.'
                    : 'Mua ngay bằng Ngọc của bạn — vật phẩm sẽ chuyển thẳng vào kho Phi Công 3D.'}
                </p>
              </div>
              {currentUid && (
                <div className="flex sm:hidden items-center gap-1 text-xs font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                  <Gem className="w-3.5 h-3.5" />
                  {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc
                </div>
              )}
            </div>

            {sellerListings.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
                <Store className="w-9 h-9 text-slate-300 dark:text-slate-600 mb-3" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Gian hàng hiện đang trống
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
                  {isOwnStall
                    ? 'Bạn chưa đăng bán vật phẩm nào. Vào mục Phi Công 3D → Gian hàng để chọn vật phẩm đã mua và đặt giá bán mong muốn.'
                    : `${seller.displayName} hiện chưa đăng bán vật phẩm Phi công 3D nào. Hãy quay lại sau nhé!`}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sellerListings.map((listing) => {
                  const catalogItem = PILOT_GEAR_BY_ID[listing.itemId];
                  const rarityMeta = PILOT_GEAR_RARITY_META[listing.rarity];
                  const slotLabel = PILOT_GEAR_SLOT_LABELS[listing.slot];
                  const isPreviewing = selectedListing?.listingId === listing.listingId;
                  const alreadyOwned = Boolean(currentUid && ownedSet.has(listing.itemId));
                  const canAfford = gemBreakdown.availableGems >= listing.askingPriceGems;
                  const missingGems = Math.max(
                    0,
                    listing.askingPriceGems - gemBreakdown.availableGems
                  );
                  const isConfirming = confirmBuyId === listing.listingId;
                  const isBusy = busyListingId === listing.listingId;
                  const priceDiff = listing.originalPriceGems - listing.askingPriceGems;
                  const discountPct =
                    listing.originalPriceGems > 0
                      ? Math.round((priceDiff / listing.originalPriceGems) * 100)
                      : 0;
                  const isAircraft = listing.slot === 'aircraft';

                  return (
                    <div
                      key={listing.listingId}
                      className={`rounded-xl border p-3.5 transition-all ${
                        isPreviewing
                          ? 'border-[#FF6B00] bg-[#FF6B00]/[0.05] dark:bg-[#FF6B00]/10'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Material swatch */}
                        <div
                          className="w-11 h-11 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700 relative overflow-hidden flex items-center justify-center"
                          style={{
                            background: catalogItem
                              ? `linear-gradient(135deg, ${catalogItem.swatchHex} 0%, ${catalogItem.swatchHex} 58%, ${catalogItem.accentHex} 58%, ${catalogItem.accentHex} 100%)`
                              : '#334155',
                          }}
                        >
                          {isAircraft && (
                            <span className="w-6 h-6 rounded-md bg-slate-950/65 text-white flex items-center justify-center">
                              {catalogItem?.aircraftCategory === 'spacecraft' ? (
                                <Rocket className="w-3.5 h-3.5" />
                              ) : (
                                <Plane className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h5 className="text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                                {catalogItem?.nameVi || listing.itemNameVi}
                              </h5>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                                <span className={`font-semibold ${rarityMeta.textClass}`}>
                                  {rarityMeta.labelVi}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {slotLabel}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  Giá gốc {listing.originalPriceGems.toLocaleString('vi-VN')} Ngọc
                                </span>
                              </div>
                            </div>

                            <div className="text-right shrink-0 tabular-nums">
                              <div className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-600 dark:text-sky-400">
                                <Gem className="w-3.5 h-3.5" />
                                {listing.askingPriceGems.toLocaleString('vi-VN')}
                              </div>
                              <div
                                className={`text-[11px] font-semibold ${
                                  discountPct > 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : discountPct < 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {discountPct > 0
                                  ? `Rẻ hơn shop ${discountPct}%`
                                  : discountPct < 0
                                    ? `Cao hơn shop ${Math.abs(discountPct)}%`
                                    : 'Bằng giá shop'}
                              </div>
                            </div>
                          </div>

                          {catalogItem?.descriptionVi && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {catalogItem.descriptionVi}
                            </p>
                          )}

                          {/* Action row */}
                          <div className="pt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelectPreview(listing)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                isPreviewing
                                  ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{isPreviewing ? 'Đang xem 3D' : 'Thử 3D'}</span>
                            </button>

                            {!currentUid ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onRequireLogin?.();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>Đăng nhập để mua</span>
                              </button>
                            ) : isOwnStall ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReclaimOwn(listing)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{isBusy ? 'Đang thu hồi...' : 'Thu hồi về kho'}</span>
                              </button>
                            ) : alreadyOwned ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                <Check className="w-3.5 h-3.5" />
                                <span>Bạn đã sở hữu</span>
                              </span>
                            ) : !canAfford ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-bold whitespace-nowrap tabular-nums">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Thiếu {missingGems.toLocaleString('vi-VN')} Ngọc</span>
                              </span>
                            ) : isConfirming ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleConfirmPurchase(listing)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 tabular-nums"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>
                                    {isBusy
                                      ? 'Đang giao dịch...'
                                      : `Xác nhận mua (-${listing.askingPriceGems.toLocaleString('vi-VN')} Ngọc)`}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmBuyId(null)}
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyListingId !== null}
                                onClick={() => {
                                  playTileClick();
                                  setConfirmBuyId(listing.listingId);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 tabular-nums"
                              >
                                <Gem className="w-3.5 h-3.5" />
                                <span>
                                  Mua ngay · {listing.askingPriceGems.toLocaleString('vi-VN')} Ngọc
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
