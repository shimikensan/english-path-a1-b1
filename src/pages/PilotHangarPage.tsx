import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  AnimatedTabPanel,
  TabActiveIndicator,
  useTabDirection,
} from '../components/MotionTabTransition';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Gem,
  GraduationCap,
  Heart,
  HeartCrack,
  HeartHandshake,
  Lock,
  Pencil,
  Plane,
  Rocket,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Store,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import { LuckyWheelModal } from '../components/LuckyWheelModal';
import { AircraftPurchaseAnimation } from '../components/pilot3d/AircraftPurchaseAnimation';
import { HangarLofiPlayer } from '../components/pilot3d/HangarLofiPlayer';
import {
  Pilot3DCanvas,
  type HangarCameraPresetId,
} from '../components/pilot3d/Pilot3DCanvas';
import { useApp } from '../context/AppContext';
import { getLuckyWheelAvailability } from '../data/luckyWheel';
import {
  AIRCRAFT_CATEGORY_LABELS,
  getLessonGemReward,
  getPilotGearQuickSellGems,
  isPilotGearSellable,
  PILOT_AIRCRAFT_CATALOG,
  PILOT_GEAR_BY_ID,
  PILOT_GEAR_CATALOG,
  PILOT_GEAR_RARITY_META,
  PILOT_GEAR_SLOT_LABELS,
  PILOT_GENDER_CHANGE_COST_GEMS,
  PILOT_GENDER_META,
  PILOT_MARKET_MAX_PRICE_GEMS,
  PILOT_MARKET_MIN_PRICE_GEMS,
  STUDY_TIME_MILESTONES,
  type AircraftCategory,
  type EquippedPilotGear,
  type PilotGearItem,
  type PilotGearSlot,
  type PilotGender,
} from '../data/pilotGearCatalog';
import {
  DIVORCE_COST_GEMS,
  openDivorceConfirm,
  openMarriageHub,
  WEDDING_COST_GEMS,
  WEDDING_MIN_GEMS_REQUIRED,
} from '../services/marriageService';
import type { AppRoute, PilotMarketListingDoc } from '../types';
import {
  playAircraftFlyby,
  playCorrectChime,
  playLevelFanfare,
  playTileClick,
} from '../utils/gameSfx';
import { getLessonExpReward } from '../utils/experiencePoints';
import { formatAccessDurationVi, formatTimestampVi } from '../utils/helpers';

interface PilotHangarPageProps {
  onOpenLesson: (lessonId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

type ShopSection = 'gear' | 'aircraft' | 'stall';
type StallSubTab = 'active' | 'inventory' | 'sold';
type AircraftFilter = 'ALL' | AircraftCategory;

const PERSONAL_SLOT_ORDER: Exclude<PilotGearSlot, 'aircraft'>[] = [
  'helmet',
  'goggles',
  'suit',
  'scarf',
  'backpack',
  'companion',
];

const ALL_SLOT_ORDER: PilotGearSlot[] = [...PERSONAL_SLOT_ORDER, 'aircraft'];

const AIRCRAFT_CATEGORY_ORDER: AircraftCategory[] = [
  'helicopter',
  'uav',
  'civilian',
  'fighter',
  'bomber',
  'spacecraft',
];

export function PilotHangarPage({ onOpenLesson, onNavigate }: PilotHangarPageProps) {
  const {
    profile,
    leaderboard,
    lessons,
    progressMap,
    hangarState,
    gemBreakdown,
    expBreakdown,
    pilotExpLevel,
    selectPilotGender,
    purchasePilotGear,
    equipPilotGear,
    myMarketListings,
    quickSellPilotGear,
    listPilotGearOnStall,
    updateMyStallListingPrice,
    cancelMyStallListing,
    myActiveEngagement,
    myMarriage,
    pendingIncomingProposalsCount,
    organizeWedding,
    addToast,
  } = useApp();

  const [shopSection, setShopSection] = useState<ShopSection>('gear');
  const shopSectionDirection = useTabDirection(shopSection, ['gear', 'aircraft', 'stall'] as const);
  const [stallSubTab, setStallSubTab] = useState<StallSubTab>('active');
  const stallSubTabDirection = useTabDirection(stallSubTab, ['active', 'inventory', 'sold'] as const);
  const [activeSlot, setActiveSlot] = useState<Exclude<PilotGearSlot, 'aircraft'>>('helmet');
  const [aircraftFilter, setAircraftFilter] = useState<AircraftFilter>('ALL');
  const [previewGear, setPreviewGear] = useState<Partial<EquippedPilotGear>>({});
  const [celebrateCounter, setCelebrateCounter] = useState(0);
  const [requestedPreset, setRequestedPreset] = useState<HangarCameraPresetId | undefined>(undefined);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [switchingGender, setSwitchingGender] = useState<PilotGender | null>(null);
  const [pendingGenderChange, setPendingGenderChange] = useState<PilotGender | null>(null);
  const [pendingQuickSellItem, setPendingQuickSellItem] = useState<PilotGearItem | null>(null);
  const [quickSelling, setQuickSelling] = useState(false);
  const [stallPriceModal, setStallPriceModal] = useState<
    | { mode: 'create'; item: PilotGearItem }
    | { mode: 'edit'; listing: PilotMarketListingDoc; item: PilotGearItem }
    | null
  >(null);
  const [stallPriceInput, setStallPriceInput] = useState('');
  const [stallSubmitting, setStallSubmitting] = useState(false);
  const [cancellingListingId, setCancellingListingId] = useState<string | null>(null);
  const [purchasedAircraftEvent, setPurchasedAircraftEvent] = useState<{
    item: PilotGearItem;
    key: number;
  } | null>(null);
  const [questLevelFilter, setQuestLevelFilter] = useState<string>('ALL');
  const [luckyWheelOpen, setLuckyWheelOpen] = useState(false);
  const [confirmWeddingOpen, setConfirmWeddingOpen] = useState(false);
  const [organizingWedding, setOrganizingWedding] = useState(false);

  const wheelAvailability = useMemo(
    () => getLuckyWheelAvailability(hangarState.luckyWheel),
    [hangarState.luckyWheel]
  );

  const myActiveListings = useMemo(
    () => myMarketListings.filter((l) => l.status === 'active'),
    [myMarketListings]
  );
  const mySoldListings = useMemo(
    () => myMarketListings.filter((l) => l.status === 'sold'),
    [myMarketListings]
  );
  const myActiveListingByItemId = useMemo(() => {
    const map = new Map<string, PilotMarketListingDoc>();
    myActiveListings.forEach((l) => map.set(l.itemId, l));
    return map;
  }, [myActiveListings]);
  const myStallRevenueGems = useMemo(
    () => mySoldListings.reduce((sum, l) => sum + l.askingPriceGems, 0),
    [mySoldListings]
  );

  const clearPurchaseAnimation = useCallback(() => {
    setPurchasedAircraftEvent(null);
  }, []);

  const ownedSet = useMemo(() => new Set(hangarState.ownedItemIds), [hangarState.ownedItemIds]);
  const activePilotGender: PilotGender =
    hangarState.pilotGender === 'female' || hangarState.equipped.gender === 'female'
      ? 'female'
      : 'male';
  const hasLockedInitialGender = hangarState.pilotGender !== null;
  const isPreviewingOtherGender = Boolean(
    previewGear.gender && previewGear.gender !== activePilotGender
  );

  const handleRequestPilotGenderChange = (targetGender: PilotGender) => {
    if (switchingGender) return;
    if (!hasLockedInitialGender) {
      playTileClick();
      void handleConfirmPilotGenderChange(targetGender);
      return;
    }
    if (targetGender === activePilotGender) {
      if (previewGear.gender) {
        playTileClick();
        setPreviewGear((prev) => {
          const next = { ...prev };
          delete next.gender;
          return next;
        });
      }
      return;
    }
    playTileClick();
    setPendingGenderChange(targetGender);
  };

  const handleConfirmPilotGenderChange = async (targetGender: PilotGender) => {
    if (switchingGender) return;
    setSwitchingGender(targetGender);
    try {
      const ok = await selectPilotGender(targetGender);
      if (ok) {
        playCorrectChime();
        setPreviewGear((prev) => {
          const next = { ...prev };
          delete next.gender;
          return next;
        });
        setPendingGenderChange(null);
        setCelebrateCounter((c) => c + 1);
      }
    } finally {
      setSwitchingGender(null);
    }
  };

  const handlePreviewOppositeGender = (targetGender: PilotGender) => {
    playTileClick();
    setPendingGenderChange(null);
    setPreviewGear((prev) => ({ ...prev, gender: targetGender }));
    setCelebrateCounter((c) => c + 1);
  };

  const isEngagedGroom = Boolean(
    myActiveEngagement &&
      profile?.uid &&
      myActiveEngagement.groomUid === profile.uid &&
      activePilotGender === 'male'
  );
  const availableGemsInt = Math.max(0, Math.floor(gemBreakdown.availableGems));
  const canOrganizeWedding = availableGemsInt >= WEDDING_MIN_GEMS_REQUIRED;
  const missingWeddingGems = Math.max(0, WEDDING_MIN_GEMS_REQUIRED - availableGemsInt);

  const handleConfirmOrganizeWedding = async () => {
    if (!myActiveEngagement || organizingWedding) return;
    setOrganizingWedding(true);
    try {
      const ok = await organizeWedding(myActiveEngagement);
      if (ok) {
        playLevelFanfare();
        setConfirmWeddingOpen(false);
        setCelebrateCounter((c) => c + 1);
      }
    } finally {
      setOrganizingWedding(false);
    }
  };

  const effectiveEquipped = useMemo<EquippedPilotGear>(
    () => ({
      ...hangarState.equipped,
      ...previewGear,
      gender: previewGear.gender ?? activePilotGender,
    }),
    [hangarState.equipped, previewGear, activePilotGender]
  );

  const previewedUnownedItems = useMemo(() => {
    const list: PilotGearItem[] = [];
    for (const slot of ALL_SLOT_ORDER) {
      const id = previewGear[slot];
      if (!id || ownedSet.has(id)) continue;
      const item = PILOT_GEAR_CATALOG.find((g) => g.id === id);
      if (item) list.push(item);
    }
    return list;
  }, [previewGear, ownedSet]);

  const activePreviewItem = useMemo(() => {
    const targetSlot: PilotGearSlot = shopSection === 'aircraft' ? 'aircraft' : activeSlot;
    const previewId = previewGear[targetSlot];
    if (previewId) {
      const found = PILOT_GEAR_CATALOG.find((g) => g.id === previewId);
      if (found && !ownedSet.has(found.id)) return found;
    }
    return previewedUnownedItems[0] ?? null;
  }, [shopSection, activeSlot, previewGear, ownedSet, previewedUnownedItems]);

  const itemsInSlot = useMemo(
    () => PILOT_GEAR_CATALOG.filter((item) => item.slot === activeSlot),
    [activeSlot]
  );

  const filteredAircrafts = useMemo(() => {
    if (aircraftFilter === 'ALL') return PILOT_AIRCRAFT_CATALOG;
    return PILOT_AIRCRAFT_CATALOG.filter(
      (item) => item.id === 'aircraft_none' || item.aircraftCategory === aircraftFilter
    );
  }, [aircraftFilter]);

  const unlockedGearCount = useMemo(
    () => PILOT_GEAR_CATALOG.filter((item) => item.slot !== 'aircraft' && ownedSet.has(item.id)).length,
    [ownedSet]
  );
  const totalGearCount = useMemo(
    () => PILOT_GEAR_CATALOG.filter((item) => item.slot !== 'aircraft').length,
    []
  );
  const unlockedAircraftCount = useMemo(
    () =>
      PILOT_AIRCRAFT_CATALOG.filter(
        (item) => item.id !== 'aircraft_none' && ownedSet.has(item.id)
      ).length,
    [ownedSet]
  );
  const totalAircraftCount = PILOT_AIRCRAFT_CATALOG.length - 1;

  const sellableOwnedItems = useMemo(
    () =>
      PILOT_GEAR_CATALOG.filter((item) => ownedSet.has(item.id) && isPilotGearSellable(item)).sort(
        (a, b) => b.priceGems - a.priceGems
      ),
    [ownedSet]
  );

  const openListOnStallModal = (item: PilotGearItem) => {
    playTileClick();
    const suggestedPrice = Math.max(
      PILOT_MARKET_MIN_PRICE_GEMS,
      Math.round(item.priceGems * 0.85)
    );
    setStallPriceInput(String(suggestedPrice));
    setStallPriceModal({ mode: 'create', item });
  };

  const openEditStallPriceModal = (listing: PilotMarketListingDoc) => {
    const item = PILOT_GEAR_BY_ID[listing.itemId];
    if (!item) return;
    playTileClick();
    setStallPriceInput(String(listing.askingPriceGems));
    setStallPriceModal({ mode: 'edit', listing, item });
  };

  const handleConfirmQuickSell = async () => {
    if (!pendingQuickSellItem || quickSelling) return;
    setQuickSelling(true);
    try {
      const ok = await quickSellPilotGear(pendingQuickSellItem.id);
      if (ok) {
        playCorrectChime();
        setPendingQuickSellItem(null);
      }
    } finally {
      setQuickSelling(false);
    }
  };

  const handleSubmitStallPrice = async () => {
    if (!stallPriceModal || stallSubmitting) return;
    const parsedPrice = Math.floor(Number(stallPriceInput));
    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice < PILOT_MARKET_MIN_PRICE_GEMS ||
      parsedPrice > PILOT_MARKET_MAX_PRICE_GEMS
    ) {
      return;
    }
    setStallSubmitting(true);
    try {
      if (stallPriceModal.mode === 'create') {
        const ok = await listPilotGearOnStall(stallPriceModal.item.id, parsedPrice);
        if (ok) {
          playCorrectChime();
          setStallPriceModal(null);
          setShopSection('stall');
          setStallSubTab('active');
        }
      } else {
        const ok = await updateMyStallListingPrice(stallPriceModal.listing.listingId, parsedPrice);
        if (ok) {
          playCorrectChime();
          setStallPriceModal(null);
        }
      }
    } finally {
      setStallSubmitting(false);
    }
  };

  const handleCancelListing = async (listingId: string) => {
    if (cancellingListingId) return;
    setCancellingListingId(listingId);
    try {
      const ok = await cancelMyStallListing(listingId);
      if (ok) {
        playTileClick();
      }
    } finally {
      setCancellingListingId(null);
    }
  };

  const handleSwitchShopSection = (section: ShopSection) => {
    playTileClick();
    setShopSection(section);
    if (section === 'aircraft') {
      setRequestedPreset(
        effectiveEquipped.aircraft && effectiveEquipped.aircraft !== 'aircraft_none'
          ? 'aircraft'
          : 'full'
      );
    } else {
      setRequestedPreset('full');
    }
  };

  const handlePreviewItem = (item: PilotGearItem) => {
    playTileClick();
    setPreviewGear((prev) => ({
      ...prev,
      [item.slot]: item.id,
    }));
    if (item.slot === 'aircraft' && item.id !== 'aircraft_none') {
      setRequestedPreset('aircraft');
    }
  };

  const handleClearPreview = () => {
    playTileClick();
    setPreviewGear({});
  };

  const handleEquipOwned = async (item: PilotGearItem) => {
    playCorrectChime();
    setPreviewGear((prev) => {
      const next = { ...prev };
      delete next[item.slot];
      return next;
    });
    await equipPilotGear(item.slot, item.id);
    if (item.slot === 'aircraft') {
      setRequestedPreset(item.id === 'aircraft_none' ? 'full' : 'aircraft');
    }
    setCelebrateCounter((c) => c + 1);
  };

  const handlePurchase = async (item: PilotGearItem) => {
    if (purchasingId) return;
    setPurchasingId(item.id);
    try {
      const ok = await purchasePilotGear(item.id);
      if (ok) {
        setPreviewGear((prev) => {
          const next = { ...prev };
          delete next[item.slot];
          return next;
        });
        if (item.slot === 'aircraft' && item.id !== 'aircraft_none') {
          playAircraftFlyby();
          setRequestedPreset('aircraft');
          setPurchasedAircraftEvent({ item, key: Date.now() });
        } else {
          playLevelFanfare();
        }
        setCelebrateCounter((c) => c + 1);
      }
    } finally {
      setPurchasingId(null);
    }
  };

  const lessonQuests = useMemo(() => {
    return lessons
      .filter((l) => (questLevelFilter === 'ALL' ? true : l.levelId === questLevelFilter))
      .map((lesson) => ({
        lesson,
        gems: getLessonGemReward(lesson),
        exp: getLessonExpReward(lesson),
        completed: Boolean(progressMap[lesson.lessonId]?.lessonCompleted),
      }))
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return b.gems - a.gems;
      })
      .slice(0, 8);
  }, [lessons, progressMap, questLevelFilter]);

  const nextMilestoneProgressPct = useMemo(() => {
    if (!gemBreakdown.nextMilestoneMinutes) return 100;
    const prevMilestone =
      STUDY_TIME_MILESTONES.filter((m) => m.minutes < gemBreakdown.nextMilestoneMinutes!).slice(-1)[0]
        ?.minutes ?? 0;
    const span = Math.max(1, gemBreakdown.nextMilestoneMinutes - prevMilestone);
    const done = Math.max(0, gemBreakdown.studyMinutes - prevMilestone);
    return Math.min(100, Math.round((done / span) * 100));
  }, [gemBreakdown.nextMilestoneMinutes, gemBreakdown.studyMinutes]);

  const previewBannerText = useMemo(() => {
    if (previewedUnownedItems.length === 0 && !isPreviewingOtherGender) return null;
    if (previewedUnownedItems.length === 0 && previewGear.gender) {
      return `Đang xem thử 3D: ${PILOT_GENDER_META[previewGear.gender].labelVi} (Đổi tốn ${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)`;
    }
    if (previewedUnownedItems.length === 1 && !isPreviewingOtherGender) {
      const only = previewedUnownedItems[0];
      return `Đang xem thử 3D: ${only.nameVi} (${only.priceGems.toLocaleString('vi-VN')} Ngọc)`;
    }
    const itemTotalPrice = previewedUnownedItems.reduce((sum, i) => sum + i.priceGems, 0);
    const totalCount = previewedUnownedItems.length + (isPreviewingOtherGender ? 1 : 0);
    const totalPrice =
      itemTotalPrice + (isPreviewingOtherGender ? PILOT_GENDER_CHANGE_COST_GEMS : 0);
    return `Đang phối thử ${totalCount} thay đổi (Tổng ${totalPrice.toLocaleString('vi-VN')} Ngọc)`;
  }, [previewedUnownedItems, isPreviewingOtherGender, previewGear.gender]);

  const gemSources = [
    {
      label: 'Hoàn thành bài học (tùy độ khó & độ dài bài)',
      value: gemBreakdown.fromLessons,
      detail: `${gemBreakdown.completedLessonsCount} bài đã hoàn thành`,
      icon: GraduationCap,
      accent: 'text-[#D94E00] dark:text-[#FF8524]',
    },
    {
      label: 'Thời gian học tích lũy (+2 Ngọc/phút + quà tân binh)',
      value: gemBreakdown.fromStudyTime,
      detail: formatAccessDurationVi(profile?.totalAccessSeconds ?? 0),
      icon: Timer,
      accent: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Thưởng cột mốc thời gian học',
      value: gemBreakdown.fromTimeMilestones,
      detail: gemBreakdown.nextMilestoneMinutes
        ? `Mốc tới: ${gemBreakdown.nextMilestoneMinutes} phút (+${gemBreakdown.nextMilestoneBonus} Ngọc)`
        : 'Đã mở khóa toàn bộ mốc thời gian',
      icon: Award,
      accent: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Từ vựng đã thuộc (+3 Ngọc/từ)',
      value: gemBreakdown.fromVocabulary,
      detail: `${Math.round(gemBreakdown.fromVocabulary / 3)} từ vựng`,
      icon: BookOpen,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Điểm kiểm tra trắc nghiệm (tối đa +28 Ngọc/lần)',
      value: gemBreakdown.fromQuizzes,
      detail: 'Thưởng cao hơn khi đạt 100%',
      icon: CheckCircle2,
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Chuỗi ngày bay & Game từ vựng',
      value: gemBreakdown.fromStreak + gemBreakdown.fromGames,
      detail: `Chuỗi ${profile?.streakDays ?? 1} ngày · +${gemBreakdown.fromGames} Ngọc từ Game`,
      icon: Flame,
      accent: 'text-rose-600 dark:text-rose-400',
    },
  ];

  const renderShopCard = (item: PilotGearItem) => {
    const isOwned = ownedSet.has(item.id);
    const activeListing = myActiveListingByItemId.get(item.id);
    const isSellable = isOwned && isPilotGearSellable(item);
    const quickSellGems = isSellable ? getPilotGearQuickSellGems(item) : 0;
    const isEquipped = hangarState.equipped[item.slot] === item.id;
    const isPreviewing = previewGear[item.slot] === item.id;
    const canAfford = gemBreakdown.availableGems >= item.priceGems;
    const rarityMeta = PILOT_GEAR_RARITY_META[item.rarity];
    const missingGems = Math.max(0, item.priceGems - gemBreakdown.availableGems);
    const isAircraft = item.slot === 'aircraft';

    return (
      <div
        key={item.id}
        className={`rounded-xl border p-3 sm:p-3.5 transition-all ${
          isEquipped
            ? 'border-emerald-500/60 bg-emerald-500/5 dark:bg-emerald-500/10'
            : activeListing
              ? 'border-amber-500/50 bg-amber-500/5 dark:bg-amber-500/10'
              : isPreviewing
                ? 'border-[#FF6B00] bg-[#FF6B00]/6 dark:bg-[#FF6B00]/10'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
        }`}
      >
        <div className="flex items-start gap-2.5 sm:gap-3">
          {/* Dual-tone PBR material swatch */}
          <div
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700 relative overflow-hidden flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, ${item.swatchHex} 0%, ${item.swatchHex} 58%, ${item.accentHex} 58%, ${item.accentHex} 100%)`,
            }}
          >
            {isAircraft && item.id !== 'aircraft_none' && (
              <span className="w-6 h-6 rounded-md bg-slate-950/65 text-white flex items-center justify-center">
                {item.aircraftCategory === 'spacecraft' ? (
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
                <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug truncate">
                  {item.nameVi}
                </h4>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className={`font-semibold ${rarityMeta.textClass}`}>
                    {rarityMeta.labelVi}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {item.subtitleVi}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                {isOwned ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    {isEquipped ? (isAircraft ? 'Đang triển khai' : 'Đang mặc') : 'Đã sở hữu'}
                  </span>
                ) : activeListing ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                    <Store className="w-3.5 h-3.5" />
                    Đang bày bán
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-600 dark:text-sky-400">
                    <Gem className="w-3.5 h-3.5" />
                    {item.priceGems.toLocaleString('vi-VN')}
                  </span>
                )}
              </div>
            </div>

            {item.specVi && (
              <div className="text-[11px] font-semibold text-[#D94E00] dark:text-[#FF8524]">
                {item.specVi}
              </div>
            )}

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {item.descriptionVi}
            </p>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center gap-1.5">
              {isOwned ? (
                <>
                  {isEquipped ? (
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mr-1">
                      {isAircraft ? 'Đang đỗ trên sàn bay' : 'Đang trang bị'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleEquipOwned(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-bold transition-opacity whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isAircraft
                        ? item.id === 'aircraft_none'
                          ? 'Cất máy bay'
                          : 'Triển khai'
                        : 'Trang bị'}
                    </button>
                  )}

                  {isSellable && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          playTileClick();
                          setPendingQuickSellItem(item);
                        }}
                        title={`Bán nhanh nhận 50% giá gốc (+${quickSellGems.toLocaleString('vi-VN')} Ngọc)`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>Bán 50% (+{quickSellGems.toLocaleString('vi-VN')})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openListOnStallModal(item)}
                        title="Đăng lên Gian hàng riêng với giá bán tự chọn"
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Đăng gian hàng</span>
                      </button>
                    </>
                  )}
                </>
              ) : activeListing ? (
                <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    Đang niêm yết giá {activeListing.askingPriceGems.toLocaleString('vi-VN')} Ngọc
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playTileClick();
                      setShopSection('stall');
                      setStallSubTab('active');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400/70 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Quản lý gian hàng</span>
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handlePreviewItem(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isPreviewing
                        ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-[#D94E00] dark:text-[#FF8524]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {isPreviewing ? 'Đang xem 3D' : isAircraft ? 'Xem thử 3D' : 'Thử 3D'}
                  </button>

                  <motion.button
                    type="button"
                    whileTap={canAfford ? { scale: 0.96 } : undefined}
                    disabled={!canAfford || purchasingId === item.id}
                    onClick={() => void handlePurchase(item)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                      canAfford
                        ? 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white cursor-pointer'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? (
                      <>
                        <Gem className="w-3.5 h-3.5" />
                        {purchasingId === item.id
                          ? 'Đang mở khóa...'
                          : `Mua · ${item.priceGems.toLocaleString('vi-VN')} Ngọc`}
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Thiếu {missingGems.toLocaleString('vi-VN')} Ngọc
                      </>
                    )}
                  </motion.button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      <AircraftPurchaseAnimation
        purchaseEvent={purchasedAircraftEvent}
        onComplete={clearPurchaseAnimation}
      />

      {/* Top Gem Vault Header */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#07111F] via-[#0D1F38] to-[#132B4D] border border-slate-700/80 p-4 sm:p-7 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
          <div className="space-y-2 max-w-2xl min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#FF8524]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Hangar Phi công & Phi đội Máy bay 3D</span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-sky-300">
                Trang bị: {unlockedGearCount}/{totalGearCount}
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-amber-300">
                Máy bay: {unlockedAircraftCount}/{totalAircraftCount}
              </span>
            </div>
            <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white">
              Phi Công 3D & Gian hàng Phi đội
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Tích lũy Ngọc kiến thức qua thời gian học và từng bài học A1–C1 để nâng cấp Phi công, nhận thú cưng đồng hành 3D và sở hữu phi đội máy bay chiến đấu huyền thoại từ Mỹ – Nga như UAV MQ-9 Reaper, B-2 Spirit, Su-57, Tu-160 đến tàu vũ trụ liên sao.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto min-w-0 shrink-0">
            <div className="w-full sm:w-auto sm:min-w-[210px] rounded-xl bg-slate-900/80 border border-sky-500/35 px-4 sm:px-5 py-3 sm:py-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                Ngọc hiện có
              </div>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <Gem className="w-5 h-5 text-sky-400 self-center shrink-0" />
                <span className="text-2xl sm:text-3xl font-extrabold text-white">
                  {gemBreakdown.availableGems.toLocaleString('vi-VN')}
                </span>
                <span className="text-xs font-semibold text-sky-300">Ngọc</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                Tổng tích lũy: {gemBreakdown.totalEarned.toLocaleString('vi-VN')} · Đã mua:{' '}
                {gemBreakdown.spentGems.toLocaleString('vi-VN')}
              </div>
              <div className="mt-2.5 pt-2.5 border-t border-slate-700/80 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    Lv.{pilotExpLevel.level} · {expBreakdown.totalExp.toLocaleString('vi-VN')} Exp
                  </span>
                  <span className="text-slate-400">{pilotExpLevel.progressPercent}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF6B00] transition-all"
                    style={{ width: `${Math.max(4, pilotExpLevel.progressPercent)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setLuckyWheelOpen(true)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-[#FF6B00] hover:from-amber-400 hover:to-[#FF7E1F] text-white text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                  wheelAvailability.hasDailyFreeSpin ? 'lucky-wheel-shimmer' : ''
                }`}
              >
                <Sparkles className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">
                  {wheelAvailability.totalAvailableSpins > 0
                    ? `Vòng quay Ngọc (${wheelAvailability.totalAvailableSpins} lượt)`
                    : 'Vòng quay may mắn'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#FF6B00]/50 bg-[#FF6B00]/15 hover:bg-[#FF6B00]/25 text-[#FF9A3C] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                Học bài kiếm Ngọc
              </button>
              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-600 bg-slate-800/70 hover:bg-slate-800 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" />
                Chơi Game (+2 Ngọc/từ)
              </button>
            </div>
          </div>
        </div>

        {/* Study Time Milestone Progress Bar */}
        <div className="mt-5 pt-4 border-t border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-300 tabular-nums">
            <Clock className="w-4 h-4 text-[#FF8524] shrink-0" />
            <span>
              Thời gian học:{' '}
              <strong className="text-white">
                {formatAccessDurationVi(profile?.totalAccessSeconds ?? 0)}
              </strong>{' '}
              (+2 Ngọc/phút học)
            </span>
          </div>
          {gemBreakdown.nextMilestoneMinutes ? (
            <div className="flex items-center gap-3 sm:min-w-[280px]">
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-[#FF8524] rounded-full transition-all"
                  style={{ width: `${Math.max(4, nextMilestoneProgressPct)}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-amber-300 tabular-nums whitespace-nowrap">
                Mốc {gemBreakdown.nextMilestoneMinutes}p: +{gemBreakdown.nextMilestoneBonus} Ngọc
              </span>
            </div>
          ) : (
            <span className="text-xs font-semibold text-emerald-400">
              Đã chinh phục toàn bộ mốc thưởng thời gian học!
            </span>
          )}
        </div>
      </section>

      {/* Main Split: 3D Pilot + Aircraft Hangar Viewport & Dual Store */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive 3D Hangar Stage */}
        <div className="xl:col-span-7 space-y-4">
          {/* Pilot Gender Selector Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <span>Nhân vật Phi Công 3D</span>
                {hasLockedInitialGender && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    · Phí đổi: {PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {hasLockedInitialGender
                  ? `Đang sử dụng ${PILOT_GENDER_META[activePilotGender].labelVi}. Mỗi tài khoản chọn miễn phí 1 lần.`
                  : 'Chọn giới tính Phi Công 3D miễn phí lần đầu.'}
              </div>
            </div>
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 shrink-0"
              role="group"
              aria-label="Giới tính Phi Công 3D"
            >
              {(['male', 'female'] as PilotGender[]).map((gender) => {
                const meta = PILOT_GENDER_META[gender];
                const isSelected = hasLockedInitialGender && activePilotGender === gender;
                const isFemale = gender === 'female';
                return (
                  <button
                    key={gender}
                    type="button"
                    disabled={switchingGender !== null}
                    onClick={() => handleRequestPilotGenderChange(gender)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? isFemale
                          ? 'bg-pink-500 text-white shadow-xs'
                          : 'bg-sky-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span aria-hidden="true">{isFemale ? '♀' : '♂'}</span>
                    <span>{meta.labelVi}</span>
                    {!isSelected && hasLockedInitialGender && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                        <Gem className="w-2.5 h-2.5" />
                        10k
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Relationship, Engagement & Wedding Ceremony Card */}
          {myMarriage ? (
            <div className="rounded-xl border border-rose-300/80 dark:border-rose-500/40 bg-gradient-to-r from-rose-50 via-pink-50/80 to-amber-50/70 dark:from-rose-950/50 dark:via-pink-950/35 dark:to-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Crown className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-rose-600 dark:text-rose-400">
                    <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Vợ Chồng chính thức</span>
                    {myMarriage.marriedAtMs > 0 && (
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        · {formatTimestampVi(new Date(myMarriage.marriedAtMs))}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    ♂ {myMarriage.groomName} ❤️ ♀ {myMarriage.brideName}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openMarriageHub('status')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white/90 dark:bg-slate-900/80 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span>Xem hôn nhân</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTileClick();
                    openDivorceConfirm();
                  }}
                  title={`Ly hôn (phí ${DIVORCE_COST_GEMS.toLocaleString('vi-VN')} Ngọc cho bên yêu cầu)`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 text-slate-600 dark:text-slate-300 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HeartCrack className="w-3.5 h-3.5" />
                  <span>Ly hôn</span>
                </button>
              </div>
            </div>
          ) : myActiveEngagement ? (
            <div className="rounded-xl border border-rose-300/80 dark:border-rose-500/40 bg-gradient-to-r from-rose-50 via-pink-50/70 to-white dark:from-rose-950/45 dark:via-pink-950/30 dark:to-slate-900 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <HeartHandshake className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                    Đã đính hôn · Chờ tổ chức đám cưới
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                    {isEngagedGroom
                      ? `Bạn đã đính hôn cùng ♀ ${myActiveEngagement.brideName}`
                      : `Bạn đã đính hôn cùng ♂ ${myActiveEngagement.groomName}`}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {isEngagedGroom
                      ? canOrganizeWedding
                        ? `Bạn đã đủ ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc! Nhấn "Tổ chức đám cưới" để chính thức trở thành vợ chồng.`
                        : `Cần đủ ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để nút Tổ chức đám cưới sáng lên (còn thiếu ${missingWeddingGems.toLocaleString('vi-VN')} Ngọc).`
                      : `Khi Phi Công Nam (${myActiveEngagement.groomName}) đủ ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc và bấm "Tổ chức đám cưới", hai bạn sẽ chính thức trở thành vợ chồng.`}
                  </p>
                </div>
              </div>

              {isEngagedGroom ? (
                <button
                  type="button"
                  onClick={() => {
                    playTileClick();
                    if (!canOrganizeWedding) {
                      addToast(
                        'info',
                        `Phi Công Nam cần có đủ ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc thì nút "Tổ chức đám cưới" mới sáng lên (còn thiếu ${missingWeddingGems.toLocaleString('vi-VN')} Ngọc).`
                      );
                      return;
                    }
                    setConfirmWeddingOpen(true);
                  }}
                  title={
                    canOrganizeWedding
                      ? `Tổ chức đám cưới cùng ${myActiveEngagement.brideName} (${WEDDING_COST_GEMS.toLocaleString('vi-VN')} Ngọc)`
                      : `Cần đủ ${WEDDING_MIN_GEMS_REQUIRED.toLocaleString('vi-VN')} Ngọc để sáng nút Tổ chức đám cưới (thiếu ${missingWeddingGems.toLocaleString('vi-VN')} Ngọc)`
                  }
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    canOrganizeWedding
                      ? 'bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 hover:from-rose-600 hover:via-pink-600 hover:to-amber-600 text-white shadow-[0_6px_20px_rgba(244,63,94,0.38)]'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {canOrganizeWedding ? (
                    <Crown className="w-4 h-4 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {canOrganizeWedding
                      ? `Tổ chức đám cưới (${WEDDING_COST_GEMS.toLocaleString('vi-VN')} Ngọc)`
                      : `Tổ chức đám cưới (Thiếu ${missingWeddingGems.toLocaleString('vi-VN')})`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openMarriageHub('status')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-white/90 dark:bg-slate-900/80 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  <span>Hộp Cầu hôn</span>
                </button>
              )}
            </div>
          ) : pendingIncomingProposalsCount > 0 ? (
            <div className="rounded-xl border border-rose-300/80 dark:border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/35 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                <Heart className="w-4 h-4 fill-current shrink-0" />
                <span>
                  Bạn đang có {pendingIncomingProposalsCount} lời cầu hôn chờ phản hồi!
                </span>
              </div>
              <button
                type="button"
                onClick={() => openMarriageHub('incoming')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <HeartHandshake className="w-3.5 h-3.5" />
                <span>Xem & Phản hồi</span>
              </button>
            </div>
          ) : null}

          <Pilot3DCanvas
            equipped={effectiveEquipped}
            celebrateTrigger={celebrateCounter}
            requestedPreset={requestedPreset}
            previewBadgeText={previewBannerText}
            className="h-[310px] sm:h-[480px] xl:h-[580px]"
          />

          {/* Preview Action Strip OR Current Loadout Bar */}
          {previewedUnownedItems.length > 0 || isPreviewingOtherGender ? (
            <div className="rounded-xl border border-[#FF6B00]/40 bg-[#FF6B00]/8 dark:bg-[#FF6B00]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-[#D94E00] dark:text-[#FF8524] flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>Chế độ xem thử 3D trong Hangar</span>
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {activePreviewItem
                    ? `${activePreviewItem.nameVi} — ${activePreviewItem.priceGems.toLocaleString('vi-VN')} Ngọc`
                    : isPreviewingOtherGender && previewGear.gender
                      ? `Đổi sang ${PILOT_GENDER_META[previewGear.gender].labelVi} — ${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc`
                      : previewedUnownedItems.map((i) => i.nameVi).join(', ')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activePreviewItem && !ownedSet.has(activePreviewItem.id) ? (
                  <button
                    type="button"
                    disabled={
                      gemBreakdown.availableGems < activePreviewItem.priceGems ||
                      purchasingId === activePreviewItem.id
                    }
                    onClick={() => void handlePurchase(activePreviewItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" />
                    Mua ngay ({activePreviewItem.priceGems.toLocaleString('vi-VN')} Ngọc)
                  </button>
                ) : isPreviewingOtherGender && previewGear.gender ? (
                  <button
                    type="button"
                    onClick={() => setPendingGenderChange(previewGear.gender!)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" />
                    Đổi ngay ({PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleClearPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Bỏ xem thử
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Trang bị & Máy bay đang triển khai
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Nhấn mục bất kỳ để tùy biến
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {ALL_SLOT_ORDER.map((slot) => {
                  const equippedId = hangarState.equipped[slot];
                  const item = PILOT_GEAR_CATALOG.find((g) => g.id === equippedId);
                  const isActive =
                    slot === 'aircraft'
                      ? shopSection === 'aircraft'
                      : shopSection === 'gear' && activeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        if (slot === 'aircraft') {
                          handleSwitchShopSection('aircraft');
                        } else {
                          setShopSection('gear');
                          setActiveSlot(slot);
                        }
                      }}
                      className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#FF6B00] bg-[#FF6B00]/8 dark:bg-[#FF6B00]/12'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {PILOT_GEAR_SLOT_LABELS[slot]}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {item && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: item.swatchHex }}
                          />
                        )}
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item?.nameVi || 'Mặc định'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ambient Lo-Fi Study Beats Player */}
          <HangarLofiPlayer />
        </div>

        {/* Right: Store & Personal Stall (Pilot Wardrobe + Aircraft Fleet + My Stall) */}
        <div className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
          {/* Primary Store Switcher */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSwitchShopSection('gear')}
              className={`relative inline-flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                shopSection === 'gear'
                  ? 'text-[#D94E00] dark:text-[#FF8524]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {shopSection === 'gear' && (
                <TabActiveIndicator
                  layoutId="pilot-hangar-shop-section"
                  className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs ring-1 ring-[#FF6B00]/30"
                />
              )}
              <ShoppingBag className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10">Trang bị</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSwitchShopSection('aircraft')}
              className={`relative inline-flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                shopSection === 'aircraft'
                  ? 'text-[#D94E00] dark:text-[#FF8524]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {shopSection === 'aircraft' && (
                <TabActiveIndicator
                  layoutId="pilot-hangar-shop-section"
                  className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs ring-1 ring-[#FF6B00]/30"
                />
              )}
              <Plane className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10">Máy bay</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSwitchShopSection('stall')}
              className={`relative inline-flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                shopSection === 'stall'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {shopSection === 'stall' && (
                <TabActiveIndicator
                  layoutId="pilot-hangar-shop-section"
                  className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-xs ring-1 ring-emerald-500/35"
                />
              )}
              <Store className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10">
                Gian hàng{myActiveListings.length > 0 ? ` (${myActiveListings.length})` : ''}
              </span>
            </motion.button>
          </div>

          <AnimatedTabPanel activeKey={shopSection} direction={shopSectionDirection} className="space-y-4">
          {shopSection === 'gear' ? (
            <>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Cửa hàng Trang bị Phi công
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Nhấn &ldquo;Thử 3D&rdquo; trước khi mua. Đồ đã mua có thể bán nhanh 50% hoặc đăng lên Gian hàng tự đặt giá.
                </p>
              </div>

              {/* 6 Personal Gear Category Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {PERSONAL_SLOT_ORDER.map((slot) => {
                  const slotItems = PILOT_GEAR_CATALOG.filter((g) => g.slot === slot);
                  const ownedInSlot = slotItems.filter((g) => ownedSet.has(g.id)).length;
                  const isSelected = activeSlot === slot;
                  return (
                    <motion.button
                      key={slot}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setActiveSlot(slot)}
                      className={`relative px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#FF6B00] text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-[#FF6B00]/40'
                      }`}
                    >
                      {isSelected && (
                        <TabActiveIndicator
                          layoutId="pilot-hangar-gear-slot"
                          className="absolute inset-0 rounded-[11px] bg-[#FF6B00]"
                        />
                      )}
                      <div className="relative z-10 text-xs font-bold truncate">
                        {PILOT_GEAR_SLOT_LABELS[slot]}
                      </div>
                      <div
                        className={`relative z-10 text-[11px] tabular-nums ${
                          isSelected ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {ownedInSlot}/{slotItems.length} đã mở
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              <div className="max-h-[380px] sm:max-h-[520px] overflow-y-auto pr-1">
                <AnimatedTabPanel activeKey={activeSlot} distance={10} className="space-y-2.5 sm:space-y-3">
                  {itemsInSlot.map(renderShopCard)}
                </AnimatedTabPanel>
              </div>
            </>
          ) : shopSection === 'aircraft' ? (
            <>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-[#FF6B00]" />
                  Gian hàng Máy bay 3D (6 Hạng)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Đủ bộ Trực thăng, UAV, Tiêm kích &amp; Oanh tạc cơ chiến lược — máy bay đã mua cũng có thể bán lại 50% hoặc bày bán ở Gian hàng riêng.
                </p>
              </div>

              {/* Aircraft Tier Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
                <button
                  type="button"
                  onClick={() => setAircraftFilter('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    aircraftFilter === 'ALL'
                      ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-[#FF6B00]/40'
                  }`}
                >
                  Tất cả ({totalAircraftCount})
                </button>
                {AIRCRAFT_CATEGORY_ORDER.map((cat) => {
                  const isSelected = aircraftFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAircraftFilter(cat)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        isSelected
                          ? 'border-[#FF6B00] bg-[#FF6B00] text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-[#FF6B00]/40'
                      }`}
                    >
                      {AIRCRAFT_CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 sm:space-y-3 max-h-[380px] sm:max-h-[520px] overflow-y-auto pr-1">
                {filteredAircrafts.map(renderShopCard)}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Gian hàng cá nhân của bạn
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Đăng bán đồ đã mua theo mức Ngọc mong muốn. Học viên khác trên Bảng xếp hạng có thể vào gian hàng của bạn để mua trực tiếp.
                  </p>
                </div>

                {/* Stall Quick Summary */}
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Đang bán</div>
                    <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      {myActiveListings.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Đã bán</div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {mySoldListings.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Doanh thu</div>
                    <div className="text-base font-extrabold text-sky-600 dark:text-sky-400 truncate">
                      +{myStallRevenueGems.toLocaleString('vi-VN')}
                    </div>
                  </div>
                </div>

                {/* Stall Sub-tabs */}
                <div className="grid grid-cols-3 gap-1.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setStallSubTab('active')}
                    className={`relative px-1.5 sm:px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap truncate ${
                      stallSubTab === 'active'
                        ? 'border-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-emerald-500/40'
                    }`}
                  >
                    {stallSubTab === 'active' && (
                      <TabActiveIndicator
                        layoutId="pilot-hangar-stall-subtab"
                        className="absolute inset-0 rounded-[11px] bg-emerald-600"
                      />
                    )}
                    <span className="relative z-10">Đang bán ({myActiveListings.length})</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setStallSubTab('inventory')}
                    className={`relative px-1.5 sm:px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap truncate ${
                      stallSubTab === 'inventory'
                        ? 'border-[#FF6B00] text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-[#FF6B00]/40'
                    }`}
                  >
                    {stallSubTab === 'inventory' && (
                      <TabActiveIndicator
                        layoutId="pilot-hangar-stall-subtab"
                        className="absolute inset-0 rounded-[11px] bg-[#FF6B00]"
                      />
                    )}
                    <span className="relative z-10">Đăng từ kho ({sellableOwnedItems.length})</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setStallSubTab('sold')}
                    className={`relative px-1.5 sm:px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer tabular-nums whitespace-nowrap truncate ${
                      stallSubTab === 'sold'
                        ? 'border-sky-600 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-sky-500/40'
                    }`}
                  >
                    {stallSubTab === 'sold' && (
                      <TabActiveIndicator
                        layoutId="pilot-hangar-stall-subtab"
                        className="absolute inset-0 rounded-[11px] bg-sky-600"
                      />
                    )}
                    <span className="relative z-10">Đã bán ({mySoldListings.length})</span>
                  </motion.button>
                </div>
              </div>

              <div className="max-h-[360px] sm:max-h-[450px] overflow-y-auto pr-1">
                <AnimatedTabPanel
                  activeKey={stallSubTab}
                  direction={stallSubTabDirection}
                  distance={12}
                  className="space-y-2.5 sm:space-y-3"
                >
                {stallSubTab === 'active' ? (
                  myActiveListings.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                      <Store className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        Chưa có vật phẩm nào đang đăng bán
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Chọn mục &ldquo;Đăng từ kho&rdquo; để bày bán trang bị hoặc máy bay theo giá bạn mong muốn.
                      </p>
                      {sellableOwnedItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setStallSubTab('inventory')}
                          className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Store className="w-3.5 h-3.5" />
                          <span>Chọn đồ đăng bán ngay</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    myActiveListings.map((listing) => {
                      const catalogItem = PILOT_GEAR_BY_ID[listing.itemId];
                      const rarityMeta = PILOT_GEAR_RARITY_META[listing.rarity];
                      const slotLabel = PILOT_GEAR_SLOT_LABELS[listing.slot];
                      const isCancelling = cancellingListingId === listing.listingId;
                      const isAircraft = listing.slot === 'aircraft';
                      return (
                        <div
                          key={listing.listingId}
                          className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.04] dark:bg-emerald-500/10 p-3.5"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className="w-10 h-10 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                              style={{
                                background: catalogItem
                                  ? `linear-gradient(135deg, ${catalogItem.swatchHex} 0%, ${catalogItem.swatchHex} 58%, ${catalogItem.accentHex} 58%, ${catalogItem.accentHex} 100%)`
                                  : '#334155',
                              }}
                            >
                              {isAircraft && (
                                <span className="w-5 h-5 rounded-md bg-slate-950/65 text-white flex items-center justify-center">
                                  <Plane className="w-3 h-3" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {catalogItem?.nameVi || listing.itemNameVi}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                                    <span className={`font-semibold ${rarityMeta.textClass}`}>
                                      {rarityMeta.labelVi}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {slotLabel}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      Giá gốc {listing.originalPriceGems.toLocaleString('vi-VN')}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <div className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-600 dark:text-sky-400">
                                    <Gem className="w-3.5 h-3.5" />
                                    {listing.askingPriceGems.toLocaleString('vi-VN')}
                                  </div>
                                  <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    Đang công khai
                                  </div>
                                </div>
                              </div>

                              <div className="pt-2 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditStallPriceModal(listing)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Đổi giá bán</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isCancelling}
                                  onClick={() => void handleCancelListing(listing.listingId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{isCancelling ? 'Đang thu hồi...' : 'Thu hồi về kho'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : stallSubTab === 'inventory' ? (
                  sellableOwnedItems.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                      <ShoppingBag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        Kho hiện chưa có vật phẩm đã mua để bán
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Vật phẩm mặc định không thể bán. Hãy mua trang bị hoặc máy bay từ cửa hàng trước nhé!
                      </p>
                    </div>
                  ) : (
                    sellableOwnedItems.map((item) => {
                      const rarityMeta = PILOT_GEAR_RARITY_META[item.rarity];
                      const quickSellGems = getPilotGearQuickSellGems(item);
                      const isEquipped = hangarState.equipped[item.slot] === item.id;
                      const isAircraft = item.slot === 'aircraft';
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className="w-10 h-10 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                              style={{
                                background: `linear-gradient(135deg, ${item.swatchHex} 0%, ${item.swatchHex} 58%, ${item.accentHex} 58%, ${item.accentHex} 100%)`,
                              }}
                            >
                              {isAircraft && (
                                <span className="w-5 h-5 rounded-md bg-slate-950/65 text-white flex items-center justify-center">
                                  <Plane className="w-3 h-3" />
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {item.nameVi}
                                  </h4>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                                    <span className={`font-semibold ${rarityMeta.textClass}`}>
                                      {rarityMeta.labelVi}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {PILOT_GEAR_SLOT_LABELS[item.slot]}
                                    </span>
                                    {isEquipped && (
                                      <>
                                        <span className="text-slate-300 dark:text-slate-700">·</span>
                                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                          Đang trang bị
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                    Gốc: {item.priceGems.toLocaleString('vi-VN')}
                                  </div>
                                  <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                    50%: +{quickSellGems.toLocaleString('vi-VN')}
                                  </div>
                                </div>
                              </div>

                              <div className="pt-2 flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openListOnStallModal(item)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Store className="w-3.5 h-3.5" />
                                  <span>Đăng Gian hàng tự chọn giá</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTileClick();
                                    setPendingQuickSellItem(item);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50/80 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums"
                                >
                                  <Coins className="w-3.5 h-3.5" />
                                  <span>Bán 50% (+{quickSellGems.toLocaleString('vi-VN')})</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : mySoldListings.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-1.5">
                    <Gem className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      Chưa có đơn hàng nào được bán
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Khi học viên khác mua đồ từ Gian hàng của bạn, Ngọc sẽ tự động cộng vào kho của bạn.
                    </p>
                  </div>
                ) : (
                  mySoldListings.map((listing) => {
                    const catalogItem = PILOT_GEAR_BY_ID[listing.itemId];
                    return (
                      <div
                        key={listing.listingId}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {catalogItem?.nameVi || listing.itemNameVi}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Người mua:{' '}
                            <strong className="text-slate-700 dark:text-slate-200">
                              {(listing.buyerUid &&
                                (leaderboard.find((e) => e.uid === listing.buyerUid)?.displayName ||
                                  (profile?.uid === listing.buyerUid ? profile.fullName : ''))) ||
                                listing.buyerName ||
                                'Phi công'}
                            </strong>
                            {listing.soldAtMs > 0 && (
                              <> · {formatTimestampVi(new Date(listing.soldAtMs))}</>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="inline-flex items-center gap-1 text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                            <Gem className="w-3.5 h-3.5" />+
                            {listing.askingPriceGems.toLocaleString('vi-VN')}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {listing.sellerClaimed ? 'Đã cộng vào kho' : 'Đang cộng Ngọc...'}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                </AnimatedTabPanel>
              </div>
            </>
          )}
          </AnimatedTabPanel>
        </div>
      </section>

      {/* Bottom Split: Gem Breakdown Ledger + Lesson-by-Lesson Gem Rewards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        {/* Left: Transparent Knowledge-to-Gems Breakdown */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Gem className="w-4 h-4 text-sky-500" />
              Bảng tính Ngọc Kiến Thức
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ngọc tự động tăng lên mỗi phút bạn học, mỗi từ vựng ghi nhớ và mỗi bài học hoàn tất.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {gemSources.map((src) => {
              const Icon = src.icon;
              return (
                <div key={src.label} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${src.accent}`} />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {src.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {src.detail}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums shrink-0">
                    +{src.value.toLocaleString('vi-VN')}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Study Time Milestones List */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cột mốc thưởng thời gian học
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STUDY_TIME_MILESTONES.map((m) => {
                const reached = gemBreakdown.studyMinutes >= m.minutes;
                return (
                  <div
                    key={m.minutes}
                    className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                      reached
                        ? 'border-emerald-500/40 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className="truncate font-medium">
                      {reached ? '✓ ' : ''}
                      {m.labelVi}
                    </span>
                    <span className="font-bold tabular-nums shrink-0">+{m.bonusGems} Ngọc</span>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Active Experience Points (Exp) Breakdown — Zero Idle Time */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Điểm kinh nghiệm (Exp · Tương tác thực)
              </div>
              <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                Lv.{pilotExpLevel.level} · {expBreakdown.totalExp.toLocaleString('vi-VN')} Exp
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Exp chỉ tăng khi bạn chủ động hoàn thành bài học, thuộc từ vựng, nộp bài kiểm tra và làm nhiệm vụ. Mở ứng dụng treo máy nhận <strong className="text-slate-700 dark:text-slate-200">0 Exp</strong>.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">Bài học</span>
                <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                  +{expBreakdown.fromLessons.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">Từ vựng</span>
                <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                  +{expBreakdown.fromVocabulary.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">Kiểm tra</span>
                <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                  +{expBreakdown.fromQuizzes.toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300 truncate">Nhiệm vụ</span>
                <span className="font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                  +{expBreakdown.fromMissions.toLocaleString('vi-VN')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Lesson-Dependent Gem & Exp Rewards Picker */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Nhiệm vụ bài học kiếm nhiều Ngọc & Exp
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Bài cấp độ càng cao (B1, B2, C1, Chuyên ngành) và nhiều từ vựng sẽ thưởng càng nhiều Ngọc & điểm kinh nghiệm (Exp).
              </p>
            </div>
            <div className="w-full sm:w-auto flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap">
              {['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'ESP'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setQuestLevelFilter(lvl)}
                  className={`px-2.5 sm:px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    questLevelFilter === lvl
                      ? 'bg-white dark:bg-slate-900 text-[#D94E00] dark:text-[#FF8524] shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lvl === 'ALL' ? 'Tất cả' : lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {lessonQuests.map(({ lesson, gems, exp, completed }) => (
              <div
                key={lesson.lessonId}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-[#D94E00] dark:text-[#FF8524]">
                      {lesson.levelId}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {lesson.topic}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {lesson.estimatedMinutes} phút · {lesson.vocabulary.length} từ
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lesson.title}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 text-xs font-extrabold tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      <Gem className="w-3.5 h-3.5" />
                      {completed ? `Đã nhận +${gems}` : `+${gems} Ngọc`}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 ${
                        completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5" />
                      +{exp} Exp
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenLesson(lesson.lessonId)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      completed
                        ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white'
                    }`}
                  >
                    {completed ? 'Ôn lại' : 'Học ngay'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <LuckyWheelModal open={luckyWheelOpen} onClose={() => setLuckyWheelOpen(false)} />

      {pendingGenderChange &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-gender-change-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !switchingGender) {
                setPendingGenderChange(null);
              }
            }}
          >
            {(() => {
              const targetMeta = PILOT_GENDER_META[pendingGenderChange];
              const isFemaleTarget = pendingGenderChange === 'female';
              const canAfford = gemBreakdown.availableGems >= PILOT_GENDER_CHANGE_COST_GEMS;
              const missing = Math.max(
                0,
                PILOT_GENDER_CHANGE_COST_GEMS - gemBreakdown.availableGems
              );
              const remainingAfter = Math.max(
                0,
                gemBreakdown.availableGems - PILOT_GENDER_CHANGE_COST_GEMS
              );
              return (
                <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-950/70">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Đổi giới tính Phi Công 3D
                      </div>
                      <h3
                        id="confirm-gender-change-title"
                        className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5"
                      >
                        Chuyển sang {targetMeta.labelVi}?
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={switchingGender !== null}
                      onClick={() => setPendingGenderChange(null)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label="Đóng hộp thoại đổi giới tính"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Mỗi tài khoản chỉ được chọn giới tính phi công miễn phí{' '}
                      <strong className="text-slate-900 dark:text-white">1 lần đầu tiên</strong>.
                      Để chuyển từ{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {PILOT_GENDER_META[activePilotGender].labelVi}
                      </strong>{' '}
                      sang{' '}
                      <strong
                        className={
                          isFemaleTarget
                            ? 'text-pink-600 dark:text-pink-400'
                            : 'text-sky-600 dark:text-sky-400'
                        }
                      >
                        {targetMeta.labelVi}
                      </strong>
                      , bạn cần thanh toán{' '}
                      <strong className="text-amber-600 dark:text-amber-400">
                        {PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                      </strong>
                      .
                    </p>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Ngọc hiện có</span>
                        <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1">
                          <Gem className="w-3.5 h-3.5 text-sky-500" />
                          {gemBreakdown.availableGems.toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">
                          Phí đổi giới tính
                        </span>
                        <span className="font-extrabold text-amber-600 dark:text-amber-400">
                          -{PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {canAfford ? 'Số Ngọc còn lại' : 'Còn thiếu'}
                        </span>
                        <span
                          className={`font-extrabold ${
                            canAfford
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {canAfford
                            ? `${remainingAfter.toLocaleString('vi-VN')} Ngọc`
                            : `${missing.toLocaleString('vi-VN')} Ngọc`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={!canAfford || switchingGender !== null}
                        onClick={() => void handleConfirmPilotGenderChange(pendingGenderChange)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
                          canAfford
                            ? 'bg-[#FF6B00] hover:bg-[#FF7E1F] text-white cursor-pointer'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {canAfford ? (
                          <>
                            <Gem className="w-4 h-4" />
                            <span>
                              {switchingGender
                                ? 'Đang chuyển đổi...'
                                : `Xác nhận đổi (-${PILOT_GENDER_CHANGE_COST_GEMS.toLocaleString('vi-VN')} Ngọc)`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>Thiếu {missing.toLocaleString('vi-VN')} Ngọc để đổi</span>
                          </>
                        )}
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={switchingGender !== null}
                          onClick={() => handlePreviewOppositeGender(pendingGenderChange)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Xem thử 3D</span>
                        </button>
                        <button
                          type="button"
                          disabled={switchingGender !== null}
                          onClick={() => setPendingGenderChange(null)}
                          className="inline-flex items-center justify-center px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Để sau
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body
        )}

      {/* Quick-Sell 50% Confirmation Modal */}
      {pendingQuickSellItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-quick-sell-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !quickSelling) {
                setPendingQuickSellItem(null);
              }
            }}
          >
            {(() => {
              const item = pendingQuickSellItem;
              const refundGems = getPilotGearQuickSellGems(item);
              const isEquipped = hangarState.equipped[item.slot] === item.id;
              const afterGems = gemBreakdown.availableGems + refundGems;
              return (
                <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-950/70">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Bán nhanh vật phẩm (50%)
                      </div>
                      <h3
                        id="confirm-quick-sell-title"
                        className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 truncate"
                      >
                        Bán &ldquo;{item.nameVi}&rdquo;?
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={quickSelling}
                      onClick={() => setPendingQuickSellItem(null)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label="Đóng hộp thoại bán vật phẩm"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-xl shrink-0 border border-slate-200 dark:border-slate-700"
                        style={{
                          background: `linear-gradient(135deg, ${item.swatchHex} 0%, ${item.swatchHex} 58%, ${item.accentHex} 58%, ${item.accentHex} 100%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.nameVi}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {PILOT_GEAR_RARITY_META[item.rarity].labelVi} ·{' '}
                          {PILOT_GEAR_SLOT_LABELS[item.slot]}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Giá mua mới</span>
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {item.priceGems.toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">
                          Hoàn lại ngay (50%)
                        </span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          +{refundGems.toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Ngọc sau khi bán
                        </span>
                        <span className="font-extrabold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1">
                          <Gem className="w-3.5 h-3.5" />
                          {afterGems.toLocaleString('vi-VN')} Ngọc
                        </span>
                      </div>
                    </div>

                    {isEquipped && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2">
                        Vật phẩm này đang được trang bị trên Phi Công 3D — sau khi bán sẽ tự động chuyển về món mặc định.
                      </p>
                    )}

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={quickSelling}
                        onClick={() => void handleConfirmQuickSell()}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF7E1F] text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-60 tabular-nums"
                      >
                        <Coins className="w-4 h-4" />
                        <span>
                          {quickSelling
                            ? 'Đang xử lý...'
                            : `Xác nhận bán (+${refundGems.toLocaleString('vi-VN')} Ngọc)`}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={quickSelling}
                        onClick={() => {
                          setPendingQuickSellItem(null);
                          openListOnStallModal(item);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Store className="w-4 h-4" />
                        <span>Muốn bán giá cao hơn? Đăng lên Gian hàng riêng</span>
                      </button>

                      <button
                        type="button"
                        disabled={quickSelling}
                        onClick={() => setPendingQuickSellItem(null)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body
        )}

      {/* List on Stall / Edit Asking Price Modal */}
      {stallPriceModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stall-price-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !stallSubmitting) {
                setStallPriceModal(null);
              }
            }}
          >
            {(() => {
              const { item, mode } = stallPriceModal;
              const quickSellGems = getPilotGearQuickSellGems(item);
              const parsedPrice = Math.floor(Number(stallPriceInput));
              const isValidPrice =
                Number.isFinite(parsedPrice) &&
                parsedPrice >= PILOT_MARKET_MIN_PRICE_GEMS &&
                parsedPrice <= PILOT_MARKET_MAX_PRICE_GEMS;
              const presets = [
                { label: '70%', price: Math.max(1, Math.round(item.priceGems * 0.7)) },
                { label: '85%', price: Math.max(1, Math.round(item.priceGems * 0.85)) },
                { label: '100%', price: item.priceGems },
                { label: '120%', price: Math.max(2, Math.round(item.priceGems * 1.2)) },
              ];
              const diffVsShop = isValidPrice ? item.priceGems - parsedPrice : 0;
              const diffPct =
                item.priceGems > 0 ? Math.round((diffVsShop / item.priceGems) * 100) : 0;

              return (
                <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-950/70">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        {mode === 'create' ? 'Đăng bán lên Gian hàng' : 'Cập nhật giá bán'}
                      </div>
                      <h3
                        id="stall-price-modal-title"
                        className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 truncate"
                      >
                        {item.nameVi}
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={stallSubmitting}
                      onClick={() => setStallPriceModal(null)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      aria-label="Đóng hộp thoại giá Gian hàng"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3 text-xs tabular-nums rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Giá shop gốc: </span>
                        <strong className="text-slate-900 dark:text-white">
                          {item.priceGems.toLocaleString('vi-VN')} Ngọc
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Bán nhanh 50%: </span>
                        <strong className="text-amber-600 dark:text-amber-400">
                          {quickSellGems.toLocaleString('vi-VN')} Ngọc
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="stall-asking-price-input"
                        className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        Nhập giá bạn muốn bán (Ngọc)
                      </label>
                      <div className="relative">
                        <Gem className="w-4 h-4 text-sky-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="stall-asking-price-input"
                          type="number"
                          min={PILOT_MARKET_MIN_PRICE_GEMS}
                          max={PILOT_MARKET_MAX_PRICE_GEMS}
                          step={1}
                          value={stallPriceInput}
                          onChange={(e) => setStallPriceInput(e.target.value)}
                          placeholder="Ví dụ: 50"
                          className="w-full pl-10 pr-16 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                          Ngọc
                        </span>
                      </div>

                      {/* Quick Preset Price Buttons */}
                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        {presets.map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              playTileClick();
                              setStallPriceInput(String(p.price));
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                              parsedPrice === p.price
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                            }`}
                          >
                            <div>{p.label}</div>
                            <div className="text-[10px] opacity-85">
                              {p.price.toLocaleString('vi-VN')}
                            </div>
                          </button>
                        ))}
                      </div>

                      {isValidPrice ? (
                        <div className="text-xs font-semibold tabular-nums pt-1">
                          {diffPct > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Rẻ hơn shop {diffPct}% — rất hấp dẫn với người mua trên Bảng xếp hạng!
                            </span>
                          ) : diffPct === 0 ? (
                            <span className="text-slate-500 dark:text-slate-400">
                              Bằng giá mua mới trong cửa hàng ({item.priceGems.toLocaleString('vi-VN')} Ngọc).
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              Cao hơn giá shop {Math.abs(diffPct)}% (+{Math.abs(diffVsShop).toLocaleString('vi-VN')} Ngọc).
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          Vui lòng nhập số nguyên từ {PILOT_MARKET_MIN_PRICE_GEMS} đến{' '}
                          {PILOT_MARKET_MAX_PRICE_GEMS.toLocaleString('vi-VN')} Ngọc.
                        </div>
                      )}
                    </div>

                    {mode === 'create' && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Khi đăng bán, vật phẩm sẽ tạm chuyển ra Gian hàng công khai (bạn có thể thu hồi về kho bất cứ lúc nào nếu chưa có người mua). Khi có người mua, Ngọc sẽ tự động cộng vào kho của bạn!
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={stallSubmitting}
                        onClick={() => setStallPriceModal(null)}
                        className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={!isValidPrice || stallSubmitting}
                        onClick={() => void handleSubmitStallPrice()}
                        className="flex-[1.5] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Store className="w-4 h-4" />
                        <span>
                          {stallSubmitting
                            ? 'Đang lưu...'
                            : mode === 'create'
                              ? 'Đăng lên Gian hàng'
                              : 'Lưu giá bán mới'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>,
          document.body
        )}

      {/* Organize Wedding Confirmation Modal (Male Pilot >= 20,000 Gems) */}
      {confirmWeddingOpen &&
        myActiveEngagement &&
        isEngagedGroom &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[97] flex items-center justify-center bg-slate-950/80 px-4 py-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wedding-confirm-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !organizingWedding) {
                setConfirmWeddingOpen(false);
              }
            }}
          >
            <div className="w-full max-w-md rounded-2xl border border-rose-300/60 dark:border-rose-500/40 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-rose-200/70 dark:border-rose-900/50 bg-gradient-to-r from-rose-50 via-pink-50/70 to-amber-50/60 dark:from-rose-950/60 dark:via-pink-950/40 dark:to-amber-950/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Lễ cưới Phi Công 3D
                    </div>
                    <h3
                      id="wedding-confirm-modal-title"
                      className="text-base font-extrabold text-slate-900 dark:text-white truncate"
                    >
                      Xác nhận tổ chức đám cưới
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={organizingWedding}
                  onClick={() => setConfirmWeddingOpen(false)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Đóng hộp thoại tổ chức đám cưới"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/30 p-3.5 text-center space-y-1">
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Cặp đôi chính thức trở thành Vợ Chồng
                  </div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white">
                    ♂ {myActiveEngagement.groomName} ❤️ ♀ {myActiveEngagement.brideName}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Chi phí tổ chức đám cưới</span>
                    <span className="font-extrabold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                      <Gem className="w-3.5 h-3.5" />
                      {WEDDING_COST_GEMS.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Ngọc hiện có của bạn</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {availableGemsInt.toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Còn lại sau lễ cưới</span>
                    <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                      {Math.max(0, availableGemsInt - WEDDING_COST_GEMS).toLocaleString('vi-VN')} Ngọc
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Sau khi tổ chức đám cưới thành công, hai nhân vật sẽ chính thức trở thành Vợ Chồng và hiển thị danh hiệu Vợ Chồng trên Bảng xếp hạng cùng Hangar Phi Công 3D.
                </p>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={organizingWedding}
                    onClick={() => setConfirmWeddingOpen(false)}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={!canOrganizeWedding || organizingWedding}
                    onClick={() => void handleConfirmOrganizeWedding()}
                    className="flex-[1.6] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-amber-500 hover:from-rose-600 hover:via-pink-600 hover:to-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap shadow-[0_6px_18px_rgba(244,63,94,0.32)]"
                  >
                    <Crown className="w-4 h-4" />
                    <span>
                      {organizingWedding ? 'Đang cử hành lễ cưới...' : 'Xác nhận tổ chức đám cưới'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
