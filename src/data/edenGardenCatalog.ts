import type {
  EdenAvatarPos,
  EdenRelationshipType,
  PilotMarriageDoc,
  PilotProposalDoc,
} from '../types';

export const EDEN_GARDEN_DURATION_MS = 30 * 60 * 1000; // 30 minutes max
export const EDEN_REWARD_PER_ITEM_GEMS = 50; // +50 Ngọc per picked flower or fruit
export const EDEN_WORLD_RADIUS = 27;
export const EDEN_MAX_VISITS_PER_DAY = 2; // Maximum 2 Eden Garden visits per calendar day
export const EDEN_COOLDOWN_MS = 5 * 60 * 60 * 1000; // 5 hours required between visits

export type EdenFlowerVariety =
  | 'rose'
  | 'tulip'
  | 'sunflower'
  | 'lily'
  | 'lavender'
  | 'daisy';

export type EdenFruitVariety =
  | 'apple'
  | 'orange'
  | 'peach'
  | 'pear'
  | 'golden_fruit';

export interface EdenFruitTreeSpec {
  treeId: string;
  x: number;
  z: number;
  scale: number;
  fruitVariety: EdenFruitVariety;
}

export interface EdenHarvestNode {
  nodeId: string;
  category: 'flower' | 'fruit';
  variety: EdenFlowerVariety | EdenFruitVariety;
  nameVi: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  treeId?: string;
  petalHex: string;
  accentHex: string;
}

export interface EligibleEdenPartner {
  partnerUid: string;
  partnerName: string;
  relationshipType: EdenRelationshipType;
  relationshipDocId: string;
  statusLabelVi: string;
}

/**
 * Deterministic winding stream centerline X(z) flowing through Eden Garden.
 */
export function getEdenStreamCenterX(z: number): number {
  return Math.sin(z * 0.09) * 3.8 + Math.cos(z * 0.045) * 0.9;
}

export function getEdenStreamHalfWidth(z: number): number {
  return 2.75 + Math.sin(z * 0.14) * 0.35;
}

/**
 * Arched European bridge spanning the stream around z = 0.
 */
export const EDEN_BRIDGE = {
  zCenter: 0,
  halfLengthZ: 1.65,
  xStart: -5.2,
  xEnd: 5.2,
  deckBaseY: 0.42,
  archRise: 1.38,
} as const;

export function getEdenBridgeDeckY(x: number): number {
  const span = EDEN_BRIDGE.xEnd - EDEN_BRIDGE.xStart;
  const u = Math.max(0, Math.min(1, (x - EDEN_BRIDGE.xStart) / span));
  return EDEN_BRIDGE.deckBaseY + Math.sin(u * Math.PI) * EDEN_BRIDGE.archRise;
}

/**
 * Terrain ground elevation excluding the bridge deck.
 */
export function getEdenTerrainY(x: number, z: number): number {
  const streamX = getEdenStreamCenterX(z);
  const halfW = getEdenStreamHalfWidth(z);
  const distToStream = Math.abs(x - streamX);

  // Smooth riverbanks sloping gently down into the crystal stream bed
  let bankFactor = 1;
  if (distToStream < halfW + 1.4) {
    const t = Math.max(0, Math.min(1, (distToStream - (halfW - 0.6)) / 2.0));
    bankFactor = t * t * (3 - 2 * t);
  }

  // Rolling lush meadow hills outside stream
  const meadowWave =
    Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.38 +
    Math.sin((x + z) * 0.08) * 0.22 +
    0.26;

  // Slightly elevated classical terrace around Ancient European Colonnade (-14, -10)
  const ruinsDist = Math.hypot(x - -14, z - -10);
  const ruinsLift = Math.max(0, 1 - ruinsDist / 8.5) * 0.48;

  const groundY = meadowWave + ruinsLift;
  const riverBedY = -0.82;
  return riverBedY + (groundY - riverBedY) * bankFactor;
}

/**
 * Walkable elevation taking the arched European bridge deck into account.
 */
export function getEdenWalkY(x: number, z: number): number {
  if (
    x >= EDEN_BRIDGE.xStart - 0.35 &&
    x <= EDEN_BRIDGE.xEnd + 0.35 &&
    Math.abs(z - EDEN_BRIDGE.zCenter) <= EDEN_BRIDGE.halfLengthZ - 0.15
  ) {
    return Math.max(getEdenTerrainY(x, z), getEdenBridgeDeckY(x));
  }
  return Math.max(0.02, getEdenTerrainY(x, z));
}

export function isPointInEdenWater(x: number, z: number): boolean {
  if (
    x >= EDEN_BRIDGE.xStart - 0.2 &&
    x <= EDEN_BRIDGE.xEnd + 0.2 &&
    Math.abs(z - EDEN_BRIDGE.zCenter) <= EDEN_BRIDGE.halfLengthZ
  ) {
    return false;
  }
  const streamX = getEdenStreamCenterX(z);
  const halfW = getEdenStreamHalfWidth(z);
  return Math.abs(x - streamX) < halfW - 0.25;
}

export function clampEdenWalkPosition(
  prev: EdenAvatarPos,
  nextX: number,
  nextZ: number,
  rotY: number
): EdenAvatarPos {
  const clampedX = Math.max(-EDEN_WORLD_RADIUS, Math.min(EDEN_WORLD_RADIUS, nextX));
  const clampedZ = Math.max(-EDEN_WORLD_RADIUS, Math.min(EDEN_WORLD_RADIUS, nextZ));

  if (!isPointInEdenWater(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ, rotY };
  }
  if (!isPointInEdenWater(clampedX, prev.z)) {
    return { x: clampedX, z: prev.z, rotY };
  }
  if (!isPointInEdenWater(prev.x, clampedZ)) {
    return { x: prev.x, z: clampedZ, rotY };
  }
  return { x: prev.x, z: prev.z, rotY };
}

export const EDEN_FRUIT_TREES: EdenFruitTreeSpec[] = [
  { treeId: 'tree_01', x: -9.5, z: 7.8, scale: 1.08, fruitVariety: 'apple' },
  { treeId: 'tree_02', x: -16.8, z: 3.4, scale: 1.0, fruitVariety: 'peach' },
  { treeId: 'tree_03', x: -7.8, z: -15.6, scale: 1.12, fruitVariety: 'golden_fruit' },
  { treeId: 'tree_04', x: -19.5, z: -4.2, scale: 0.96, fruitVariety: 'orange' },
  { treeId: 'tree_05', x: -12.4, z: 15.8, scale: 1.04, fruitVariety: 'pear' },
  { treeId: 'tree_06', x: 9.8, z: 6.4, scale: 1.1, fruitVariety: 'orange' },
  { treeId: 'tree_07', x: 16.5, z: -2.8, scale: 1.02, fruitVariety: 'apple' },
  { treeId: 'tree_08', x: 11.6, z: -11.8, scale: 1.14, fruitVariety: 'golden_fruit' },
  { treeId: 'tree_09', x: 18.4, z: 11.2, scale: 0.98, fruitVariety: 'peach' },
  { treeId: 'tree_10', x: 8.6, z: 16.8, scale: 1.05, fruitVariety: 'pear' },
];

const FLOWER_META: Record<
  EdenFlowerVariety,
  { nameVi: string; petalHex: string; accentHex: string }
> = {
  rose: { nameVi: 'Hoa Hồng Địa Đàng', petalHex: '#f43f5e', accentHex: '#fda4af' },
  tulip: { nameVi: 'Hoa Tulip Hoàng Kim', petalHex: '#fb923c', accentHex: '#fde047' },
  sunflower: { nameVi: 'Hoa Hướng Dương Ánh Nắng', petalHex: '#facc15', accentHex: '#713f12' },
  lily: { nameVi: 'Hoa Bách Hợp Suối Xanh', petalHex: '#f8fafc', accentHex: '#f9a8d4' },
  lavender: { nameVi: 'Hoa Oải Hương Tím', petalHex: '#a855f7', accentHex: '#e9d5ff' },
  daisy: { nameVi: 'Hoa Cúc Họa Mi Tinh Khôi', petalHex: '#ffffff', accentHex: '#fbbf24' },
};

const FRUIT_META: Record<
  EdenFruitVariety,
  { nameVi: string; petalHex: string; accentHex: string }
> = {
  apple: { nameVi: 'Táo Đỏ Ngọt Lành', petalHex: '#ef4444', accentHex: '#fca5a5' },
  orange: { nameVi: 'Cam Vàng Nắng Mai', petalHex: '#f97316', accentHex: '#fed7aa' },
  peach: { nameVi: 'Đào Tiên Vườn Ngọc', petalHex: '#fb7185', accentHex: '#fecdd3' },
  pear: { nameVi: 'Lê Thanh Mật Ngọt', petalHex: '#a3e635', accentHex: '#ecfccb' },
  golden_fruit: { nameVi: 'Trái Vàng Địa Đàng', petalHex: '#f59e0b', accentHex: '#fef08a' },
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildEdenHarvestNodes(): EdenHarvestNode[] {
  const nodes: EdenHarvestNode[] = [];
  const rand = seededRandom(20261209);
  const flowerVarieties: EdenFlowerVariety[] = [
    'rose',
    'tulip',
    'sunflower',
    'lily',
    'lavender',
    'daisy',
  ];

  // 1) Curated flower clusters along riverbanks, bridge approaches & ancient ruins
  const flowerAnchors: Array<{ x: number; z: number; preferred?: EdenFlowerVariety }> = [
    // Left bank near bridge & meadow
    { x: -6.8, z: -2.8, preferred: 'rose' },
    { x: -8.2, z: -4.2, preferred: 'tulip' },
    { x: -6.2, z: 3.1, preferred: 'lily' },
    { x: -8.6, z: 4.5, preferred: 'lavender' },
    { x: -10.8, z: 1.5, preferred: 'sunflower' },
    { x: -12.6, z: 5.2, preferred: 'rose' },
    { x: -14.8, z: 8.6, preferred: 'daisy' },
    { x: -17.2, z: 10.4, preferred: 'tulip' },
    { x: -19.0, z: 6.4, preferred: 'lavender' },
    { x: -15.2, z: -0.8, preferred: 'sunflower' },
    { x: -18.5, z: 0.9, preferred: 'rose' },
    { x: -9.4, z: 11.4, preferred: 'lily' },
    { x: -6.5, z: 13.8, preferred: 'lily' },
    { x: -15.6, z: 14.2, preferred: 'tulip' },
    { x: -21.2, z: 12.6, preferred: 'daisy' },
    // Around Ancient European Stone Columns (-14, -10)
    { x: -10.2, z: -8.0, preferred: 'rose' },
    { x: -11.4, z: -13.2, preferred: 'lavender' },
    { x: -17.2, z: -7.5, preferred: 'rose' },
    { x: -17.8, z: -12.4, preferred: 'tulip' },
    { x: -14.2, z: -15.0, preferred: 'lily' },
    { x: -9.8, z: -12.6, preferred: 'daisy' },
    { x: -20.8, z: -10.2, preferred: 'lavender' },
    { x: -12.8, z: -6.4, preferred: 'sunflower' },
    // Right bank lush flower sanctuary
    { x: 6.6, z: -2.9, preferred: 'rose' },
    { x: 8.4, z: -4.4, preferred: 'sunflower' },
    { x: 6.4, z: 2.9, preferred: 'lily' },
    { x: 8.8, z: 3.6, preferred: 'tulip' },
    { x: 11.5, z: 0.8, preferred: 'lavender' },
    { x: 14.2, z: 3.2, preferred: 'rose' },
    { x: 13.8, z: 8.8, preferred: 'daisy' },
    { x: 16.4, z: 6.4, preferred: 'sunflower' },
    { x: 19.2, z: 3.8, preferred: 'tulip' },
    { x: 15.2, z: -6.6, preferred: 'rose' },
    { x: 18.6, z: -7.8, preferred: 'lavender' },
    { x: 9.2, z: -8.6, preferred: 'lily' },
    { x: 7.4, z: -13.4, preferred: 'lily' },
    { x: 14.6, z: -15.2, preferred: 'tulip' },
    { x: 18.8, z: -14.0, preferred: 'sunflower' },
    { x: 21.4, z: -6.2, preferred: 'daisy' },
    { x: 21.0, z: 8.4, preferred: 'lavender' },
    { x: 6.4, z: 11.8, preferred: 'lily' },
    { x: 11.8, z: 13.6, preferred: 'rose' },
    { x: 15.4, z: 16.4, preferred: 'tulip' },
    { x: 7.2, z: -18.2, preferred: 'sunflower' },
    { x: -7.8, z: -19.2, preferred: 'rose' },
    { x: -16.8, z: -18.4, preferred: 'lavender' },
    { x: 12.8, z: -19.6, preferred: 'daisy' },
    { x: -9.4, z: 18.6, preferred: 'sunflower' },
  ];

  // Add subtle scatter up to 54 diverse flowers
  flowerAnchors.forEach((anchor, idx) => {
    const jitterX = (rand() - 0.5) * 0.7;
    const jitterZ = (rand() - 0.5) * 0.7;
    let fx = anchor.x + jitterX;
    let fz = anchor.z + jitterZ;

    // Guarantee flower never sits inside stream
    const scx = getEdenStreamCenterX(fz);
    const shw = getEdenStreamHalfWidth(fz);
    if (Math.abs(fx - scx) < shw + 0.65) {
      fx = scx + (fx >= scx ? 1 : -1) * (shw + 0.75);
    }

    const variety = anchor.preferred || flowerVarieties[idx % flowerVarieties.length];
    const meta = FLOWER_META[variety];
    const fy = getEdenTerrainY(fx, fz);

    nodes.push({
      nodeId: `flower_${String(idx + 1).padStart(2, '0')}`,
      category: 'flower',
      variety,
      nameVi: meta.nameVi,
      x: Number(fx.toFixed(2)),
      y: Number(fy.toFixed(2)),
      z: Number(fz.toFixed(2)),
      scale: Number((0.92 + rand() * 0.32).toFixed(2)),
      petalHex: meta.petalHex,
      accentHex: meta.accentHex,
    });
  });

  // 2) Add 30 hanging clickable fruits across the 10 fruit trees (3 per tree -> total 78 items)
  let fruitSeq = 0;
  for (const tree of EDEN_FRUIT_TREES) {
    const meta = FRUIT_META[tree.fruitVariety];
    const treeGroundY = getEdenTerrainY(tree.x, tree.z);
    for (let f = 0; f < 3; f++) {
      fruitSeq += 1;
      const angle = (f / 3) * Math.PI * 2 + rand() * 0.45;
      const radial = (1.15 + rand() * 0.55) * tree.scale;
      const fx = tree.x + Math.cos(angle) * radial;
      const fz = tree.z + Math.sin(angle) * radial;
      // Hang comfortably within clickable camera/eye height (1.9m - 2.6m above ground)
      const fy = treeGroundY + (2.05 + (f % 2) * 0.45 + rand() * 0.25) * tree.scale;

      nodes.push({
        nodeId: `fruit_${String(fruitSeq).padStart(2, '0')}`,
        category: 'fruit',
        variety: tree.fruitVariety,
        nameVi: meta.nameVi,
        x: Number(fx.toFixed(2)),
        y: Number(fy.toFixed(2)),
        z: Number(fz.toFixed(2)),
        scale: Number((0.95 + rand() * 0.2).toFixed(2)),
        treeId: tree.treeId,
        petalHex: meta.petalHex,
        accentHex: meta.accentHex,
      });
    }
  }

  return nodes;
}

export const EDEN_HARVEST_NODES: EdenHarvestNode[] = buildEdenHarvestNodes();

export const EDEN_HARVEST_NODE_BY_ID: Record<string, EdenHarvestNode> = Object.fromEntries(
  EDEN_HARVEST_NODES.map((n) => [n.nodeId, n])
);

/**
 * Strictly determines whether the learner currently has an engaged fiancé(e) or married spouse.
 * Single users return `null` and cannot invite anyone into Vườn địa đàng.
 */
export function getEligibleEdenPartner(
  currentUid: string,
  myMarriage: PilotMarriageDoc | null,
  myActiveEngagement: PilotProposalDoc | null
): EligibleEdenPartner | null {
  if (!currentUid) return null;

  if (myMarriage && myMarriage.status === 'married') {
    const isGroom = myMarriage.groomUid === currentUid;
    const partnerUid = isGroom ? myMarriage.brideUid : myMarriage.groomUid;
    const partnerName = isGroom ? myMarriage.brideName : myMarriage.groomName;
    if (partnerUid && partnerUid !== currentUid) {
      return {
        partnerUid,
        partnerName: partnerName || 'Bạn đời',
        relationshipType: 'married',
        relationshipDocId: myMarriage.marriageId,
        statusLabelVi: 'Vợ / Chồng chính thức',
      };
    }
  }

  if (myActiveEngagement && myActiveEngagement.status === 'accepted') {
    const isProposer = myActiveEngagement.proposerUid === currentUid;
    const partnerUid = isProposer
      ? myActiveEngagement.recipientUid
      : myActiveEngagement.proposerUid;
    const partnerName = isProposer
      ? myActiveEngagement.recipientName
      : myActiveEngagement.proposerName;
    if (partnerUid && partnerUid !== currentUid) {
      return {
        partnerUid,
        partnerName: partnerName || 'Hôn phu / Hôn thê',
        relationshipType: 'engaged',
        relationshipDocId: myActiveEngagement.proposalId,
        statusLabelVi: 'Đã cầu hôn thành công (Đang đính hôn)',
      };
    }
  }

  return null;
}

export function formatEdenCountdown(remainingMs: number): string {
  const safeSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatEdenCooldownClock(remainingMs: number): string {
  const safeSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatEdenTimeOfDay(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '--:--';
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getLocalDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface EdenEntryQuotaState {
  todayVisitsCount: number;
  maxVisitsPerDay: number;
  remainingToday: number;
  lastVisitStartedAtMs: number;
  nextAllowedAtMs: number;
  cooldownRemainingMs: number;
  hasActiveSession: boolean;
  canStartNewVisit: boolean;
  blockReason: 'active_session' | 'daily_limit' | 'cooldown' | null;
  blockMessageVi: string | null;
}

export function getEdenEntryQuotaState(
  sessions: ReadonlyArray<{
    status: string;
    startedAtMs?: number;
    endsAtMs?: number;
  }>,
  nowMs: number = Date.now()
): EdenEntryQuotaState {
  const todayKey = getLocalDayKey(nowMs);

  const hasActiveSession = sessions.some(
    (s) => s.status === 'active' && (!s.endsAtMs || s.endsAtMs > nowMs)
  );

  // Only sessions actually accepted & started count toward the 2/day limit and 5h cooldown
  const activatedVisits = sessions
    .filter(
      (s) =>
        (s.status === 'active' || s.status === 'ended') &&
        typeof s.startedAtMs === 'number' &&
        s.startedAtMs > 0
    )
    .sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));

  const todayVisitsCount = activatedVisits.filter(
    (s) => getLocalDayKey(s.startedAtMs || 0) === todayKey
  ).length;
  const remainingToday = Math.max(0, EDEN_MAX_VISITS_PER_DAY - todayVisitsCount);

  const lastVisitStartedAtMs = activatedVisits[0]?.startedAtMs || 0;
  const nextAllowedAtMs =
    lastVisitStartedAtMs > 0 ? lastVisitStartedAtMs + EDEN_COOLDOWN_MS : 0;
  const cooldownRemainingMs =
    nextAllowedAtMs > nowMs ? nextAllowedAtMs - nowMs : 0;

  let blockReason: EdenEntryQuotaState['blockReason'] = null;
  let blockMessageVi: string | null = null;

  if (hasActiveSession) {
    blockReason = 'active_session';
    blockMessageVi = 'Bạn đang có một phiên Vườn địa đàng đang mở.';
  } else if (todayVisitsCount >= EDEN_MAX_VISITS_PER_DAY) {
    blockReason = 'daily_limit';
    blockMessageVi = `Hôm nay bạn đã dùng hết ${EDEN_MAX_VISITS_PER_DAY}/${EDEN_MAX_VISITS_PER_DAY} lượt vào Vườn địa đàng. Hãy quay lại vào ngày mai nhé!`;
  } else if (cooldownRemainingMs > 0) {
    blockReason = 'cooldown';
    blockMessageVi = `Mỗi lần vào Vườn địa đàng cần cách nhau 5 giờ đồng hồ. Bạn có thể vào lại sau ${formatEdenCooldownClock(cooldownRemainingMs)} (lúc ${formatEdenTimeOfDay(nextAllowedAtMs)}).`;
  }

  return {
    todayVisitsCount,
    maxVisitsPerDay: EDEN_MAX_VISITS_PER_DAY,
    remainingToday,
    lastVisitStartedAtMs,
    nextAllowedAtMs,
    cooldownRemainingMs,
    hasActiveSession,
    canStartNewVisit: blockReason === null,
    blockReason,
    blockMessageVi,
  };
}

