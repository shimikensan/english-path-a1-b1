import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from '../../utils/safeConfetti';
import {
  Award,
  CheckCircle2,
  CloudRain,
  Compass,
  Crown,
  Gauge,
  Headphones,
  Heart,
  Plane,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  AviationGameSky3D,
  type AviationGameSkyHandle,
} from './AviationGameSky3D';
import {
  AVIATION_AIRPORTS,
  LISTENING_ATC_BANK,
  SENTENCE_MISSION_DESTINATIONS,
  SPEED_TYPING_PASSAGES,
  getBossChallengeWaves,
  getWordRainPool,
  type AviationGameMode,
} from '../../data/aviationAdventureData';
import type { LearnerCEFRLevel } from '../../types';
import {
  playCorrectChime,
  playGemCascade,
  playLevelFanfare,
  playTileClick,
  playWrongBuzz,
} from '../../utils/gameSfx';
import { speakEnglish } from '../../utils/speech';

export interface TypingSessionResult {
  mode: AviationGameMode;
  levelId: LearnerCEFRLevel;
  wpm: number;
  cpm: number;
  accuracy: number;
  durationSec: number;
  wordsTyped: number;
  expReward: number;
  gemsReward: number;
  missionId?: string;
  bossDefeatedLevel?: LearnerCEFRLevel;
}

interface AviationTypingArenaProps {
  initialMode?: AviationGameMode;
  initialLevel?: LearnerCEFRLevel;
  reducedMode?: boolean;
  defeatedBosses: readonly LearnerCEFRLevel[];
  completedMissions: readonly string[];
  onSessionComplete: (result: TypingSessionResult) => void;
}

const CEFR_LEVELS: readonly LearnerCEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

const GAME_MODE_TABS: readonly {
  id: AviationGameMode;
  title: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof CloudRain;
}[] = [
  {
    id: 'word-rain',
    title: 'Word Rain · Air Defense',
    shortLabel: '1. Word Rain',
    subtitle: 'Gõ từ vựng bắn hạ mục tiêu trên bầu trời',
    icon: CloudRain,
  },
  {
    id: 'speed-typing',
    title: 'Speed Typing · Flight Challenge',
    shortLabel: '2. Speed Typing',
    subtitle: 'Tăng tốc xuyên mây · WPM / CPM thực tế',
    icon: Gauge,
  },
  {
    id: 'sentence-mission',
    title: 'Sentence · Flight Mission',
    shortLabel: '3. Flight Mission',
    subtitle: '6 tình huống giao tiếp tại các thành phố lớn',
    icon: Compass,
  },
  {
    id: 'listening-atc',
    title: 'Listening · Air Traffic',
    shortLabel: '4. Listening ATC',
    subtitle: 'Nghe phát âm buồng lái & gõ lại chính xác',
    icon: Headphones,
  },
  {
    id: 'boss-flight',
    title: 'Boss Challenge · Final Flight',
    shortLabel: '5. Boss Flight',
    subtitle: 'Hạ Trùm A1–C1 · Mở khóa English Master Pilot',
    icon: Swords,
  },
];

interface RainWordTarget {
  id: string;
  word: string;
  meaningVi: string;
  xPct: number;
  yPct: number;
  speedPctPerSec: number;
}

function normalizeSentence(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()-]/g, '')
    .replace(/\s+/g, ' ');
}

export function AviationTypingArena({
  initialMode = 'word-rain',
  initialLevel = 'A1',
  reducedMode = false,
  defeatedBosses,
  completedMissions,
  onSessionComplete,
}: AviationTypingArenaProps) {
  const skyRef = useRef<AviationGameSkyHandle | null>(null);
  const [mode, setMode] = useState<AviationGameMode>(initialMode);
  const [levelId, setLevelId] = useState<LearnerCEFRLevel>(initialLevel);

  // Sync external switches (e.g. clicking "Bay luyện gõ B1" from Flight Map)
  useEffect(() => {
    setLevelId(initialLevel);
  }, [initialLevel]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const airportMeta = useMemo(
    () => AVIATION_AIRPORTS.find((a) => a.levelId === levelId) || AVIATION_AIRPORTS[0],
    [levelId]
  );

  // =========================================================================
  // MODE 1: WORD RAIN – AIR DEFENSE TYPING
  // =========================================================================
  const [rainRunning, setRainRunning] = useState(false);
  const [rainFinished, setRainFinished] = useState<'won' | 'lost' | null>(null);
  const [rainTargets, setRainTargets] = useState<RainWordTarget[]>([]);
  const [rainInput, setRainInput] = useState('');
  const [rainScore, setRainScore] = useState(0);
  const [rainCombo, setRainCombo] = useState(0);
  const [rainLives, setRainLives] = useState(3);
  const [rainCleared, setRainCleared] = useState(0);
  const [rainWarning, setRainWarning] = useState<string | null>(null);
  const rainStatsRef = useRef({
    startMs: 0,
    totalKeys: 0,
    correctKeys: 0,
    correctChars: 0,
    spawnCounter: 0,
  });
  const rainGoal = 10;

  const startWordRain = useCallback(() => {
    playTileClick();
    const pool = getWordRainPool(levelId);
    const first = pool[Math.floor(Math.random() * pool.length)];
    rainStatsRef.current = {
      startMs: Date.now(),
      totalKeys: 0,
      correctKeys: 0,
      correctChars: 0,
      spawnCounter: 1,
    };
    setRainScore(0);
    setRainCombo(0);
    setRainLives(3);
    setRainCleared(0);
    setRainInput('');
    setRainWarning(null);
    setRainFinished(null);
    setRainTargets(
      first
        ? [
            {
              id: `rw_${Date.now()}_0`,
              word: first.word,
              meaningVi: first.meaningVi,
              xPct: 18 + Math.random() * 58,
              yPct: 8,
              speedPctPerSec: 6.2 + (CEFR_LEVELS.indexOf(levelId) * 0.65),
            },
          ]
        : []
    );
    setRainRunning(true);
    skyRef.current?.setAirspeed(320);
  }, [levelId]);

  // Smooth descent & spawning loop for Word Rain (decoupled from keyboard input!)
  useEffect(() => {
    if (!rainRunning || mode !== 'word-rain') return;
    const pool = getWordRainPool(levelId);
    let lastTick = performance.now();

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - lastTick) / 1000, 0.25);
      lastTick = now;

      let breachedCount = 0;
      setRainTargets((prev) => {
        const next: RainWordTarget[] = [];
        for (const item of prev) {
          const ny = item.yPct + item.speedPctPerSec * dt;
          if (ny >= 92) {
            breachedCount += 1;
          } else {
            next.push({ ...item, yPct: ny });
          }
        }
        // Keep 2-3 active sky targets in view
        if (next.length < 3 && pool.length > 0 && Math.random() < 0.22) {
          const activeWords = new Set(next.map((t) => t.word.toLowerCase()));
          const candidate = pool[Math.floor(Math.random() * pool.length)];
          if (candidate && !activeWords.has(candidate.word.toLowerCase())) {
            rainStatsRef.current.spawnCounter += 1;
            next.push({
              id: `rw_${Date.now()}_${rainStatsRef.current.spawnCounter}`,
              word: candidate.word,
              meaningVi: candidate.meaningVi,
              xPct: 12 + Math.random() * 68,
              yPct: 4,
              speedPctPerSec: 5.6 + CEFR_LEVELS.indexOf(levelId) * 0.7 + Math.random() * 1.4,
            });
          }
        }
        return next;
      });

      if (breachedCount > 0) {
        playWrongBuzz();
        skyRef.current?.pulseTurbulence();
        setRainCombo(0);
        setRainWarning('Mục tiêu vượt qua phòng tuyến! Hãy gõ nhanh hơn.');
        setRainLives((prevLives) => {
          const remaining = Math.max(0, prevLives - breachedCount);
          if (remaining === 0) {
            setRainRunning(false);
            setRainFinished('lost');
          }
          return remaining;
        });
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [rainRunning, mode, levelId]);

  const handleRainInputChange = (val: string) => {
    if (!rainRunning) return;
    const trimmed = val.trimStart();
    setRainInput(trimmed);

    const lower = trimmed.toLowerCase();
    if (!lower) return;

    rainStatsRef.current.totalKeys += 1;
    const prefixMatch = rainTargets.some((t) => t.word.toLowerCase().startsWith(lower));
    if (prefixMatch) {
      rainStatsRef.current.correctKeys += 1;
      setRainWarning(null);
    } else {
      skyRef.current?.pulseTurbulence();
      setRainWarning(`Chưa khớp từ nào bắt đầu bằng "${trimmed}"`);
    }

    const exactTarget = rainTargets.find((t) => t.word.toLowerCase() === lower);
    if (exactTarget) {
      playCorrectChime();
      skyRef.current?.fireLaserAtBoss();
      skyRef.current?.pulseBoost();
      rainStatsRef.current.correctChars += exactTarget.word.length;

      setRainInput('');
      setRainTargets((prev) => prev.filter((t) => t.id !== exactTarget.id));
      const nextCombo = rainCombo + 1;
      setRainCombo(nextCombo);
      setRainScore((s) => s + 100 + nextCombo * 15);
      const nextCleared = rainCleared + 1;
      setRainCleared(nextCleared);

      if (nextCleared >= rainGoal) {
        setRainRunning(false);
        setRainFinished('won');
        playLevelFanfare();
        playGemCascade();
        skyRef.current?.triggerVictoryLoop();
        try {
          void confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
        } catch {
          // ignore
        }
        const elapsedSec = Math.max(3, Math.round((Date.now() - rainStatsRef.current.startMs) / 1000));
        const wpm = Math.max(
          8,
          Math.round((rainStatsRef.current.correctChars / 5) / (elapsedSec / 60))
        );
        const cpm = Math.round(rainStatsRef.current.correctChars / (elapsedSec / 60));
        const accuracy =
          rainStatsRef.current.totalKeys > 0
            ? Math.min(
                100,
                Math.round(
                  (rainStatsRef.current.correctKeys / rainStatsRef.current.totalKeys) * 100
                )
              )
            : 100;
        onSessionComplete({
          mode: 'word-rain',
          levelId,
          wpm,
          cpm,
          accuracy,
          durationSec: elapsedSec,
          wordsTyped: rainGoal,
          expReward: 30,
          gemsReward: 60,
        });
      }
    }
  };

  // =========================================================================
  // MODE 2: SPEED TYPING – FLIGHT SPEED CHALLENGE
  // =========================================================================
  const levelPassages = useMemo(() => {
    const filtered = SPEED_TYPING_PASSAGES.filter((p) => p.levelId === levelId);
    return filtered.length > 0 ? filtered : [SPEED_TYPING_PASSAGES[0]];
  }, [levelId]);
  const [passageIdx, setPassageIdx] = useState(0);
  const currentPassage = levelPassages[passageIdx % levelPassages.length];

  const [speedInput, setSpeedInput] = useState('');
  const [speedStartedAt, setSpeedStartedAt] = useState<number | null>(null);
  const [speedRemainingSec, setSpeedRemainingSec] = useState(currentPassage.timeLimitSec);
  const [speedStatus, setSpeedStatus] = useState<'ready' | 'flying' | 'landed' | 'timeout'>('ready');
  const [speedKnots, setSpeedKnots] = useState(260);
  const [speedErrors, setSpeedErrors] = useState(0);
  const [speedTotalKeys, setSpeedTotalKeys] = useState(0);

  const resetSpeedTyping = useCallback(
    (nextIdx?: number) => {
      const idx = typeof nextIdx === 'number' ? nextIdx : passageIdx;
      const target = levelPassages[idx % levelPassages.length];
      setSpeedInput('');
      setSpeedStartedAt(null);
      setSpeedRemainingSec(target.timeLimitSec);
      setSpeedStatus('ready');
      setSpeedKnots(260);
      setSpeedErrors(0);
      setSpeedTotalKeys(0);
      skyRef.current?.setAirspeed(260);
    },
    [levelPassages, passageIdx]
  );

  useEffect(() => {
    setPassageIdx(0);
    resetSpeedTyping(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelId]);

  useEffect(() => {
    if (speedStatus !== 'flying' || mode !== 'speed-typing') return;
    const id = window.setInterval(() => {
      setSpeedRemainingSec((prev) => {
        if (prev <= 1) {
          setSpeedStatus('timeout');
          playWrongBuzz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [speedStatus, mode]);

  const speedMetrics = useMemo(() => {
    const target = currentPassage.text;
    let correctChars = 0;
    for (let i = 0; i < speedInput.length; i++) {
      if (speedInput[i] === target[i]) correctChars += 1;
    }
    const elapsedSec = speedStartedAt
      ? Math.max(1, (Date.now() - speedStartedAt) / 1000)
      : 1;
    const wpm = speedStartedAt ? Math.round((correctChars / 5) / (elapsedSec / 60)) : 0;
    const cpm = speedStartedAt ? Math.round(correctChars / (elapsedSec / 60)) : 0;
    const accuracy =
      speedTotalKeys > 0
        ? Math.max(0, Math.min(100, Math.round(((speedTotalKeys - speedErrors) / speedTotalKeys) * 100)))
        : 100;
    const progressPct = Math.min(100, Math.round((correctChars / target.length) * 100));
    const altitudeFt = Math.round(12000 + progressPct * 240);
    return { correctChars, wpm, cpm, accuracy, progressPct, altitudeFt, elapsedSec };
  }, [currentPassage.text, speedInput, speedStartedAt, speedTotalKeys, speedErrors]);

  const handleSpeedInputChange = (val: string) => {
    if (speedStatus === 'landed' || speedStatus === 'timeout') return;
    if (speedStatus === 'ready' && val.length > 0) {
      setSpeedStatus('flying');
      setSpeedStartedAt(Date.now());
    }

    const prevLen = speedInput.length;
    setSpeedInput(val);

    if (val.length > prevLen) {
      const addedIdx = val.length - 1;
      setSpeedTotalKeys((k) => k + 1);
      if (val[addedIdx] === currentPassage.text[addedIdx]) {
        const nextKnots = Math.min(620, speedKnots + 8);
        setSpeedKnots(nextKnots);
        skyRef.current?.setAirspeed(nextKnots);
      } else {
        setSpeedErrors((e) => e + 1);
        const nextKnots = Math.max(180, speedKnots - 22);
        setSpeedKnots(nextKnots);
        skyRef.current?.setAirspeed(nextKnots);
        skyRef.current?.pulseTurbulence();
      }
    }

    if (val === currentPassage.text) {
      setSpeedStatus('landed');
      playLevelFanfare();
      playGemCascade();
      skyRef.current?.triggerLanding();
      try {
        void confetti({ particleCount: 80, spread: 72, origin: { y: 0.6 } });
      } catch {
        // ignore
      }
      const elapsedSec = speedStartedAt
        ? Math.max(3, Math.round((Date.now() - speedStartedAt) / 1000))
        : 15;
      const totalKeys = Math.max(val.length, speedTotalKeys + 1);
      const accuracy = Math.max(
        0,
        Math.min(100, Math.round(((totalKeys - speedErrors) / totalKeys) * 100))
      );
      const wpm = Math.round((val.length / 5) / (elapsedSec / 60));
      const cpm = Math.round(val.length / (elapsedSec / 60));
      onSessionComplete({
        mode: 'speed-typing',
        levelId,
        wpm,
        cpm,
        accuracy,
        durationSec: elapsedSec,
        wordsTyped: val.trim().split(/\s+/).length,
        expReward: 40,
        gemsReward: 80,
      });
    }
  };

  // =========================================================================
  // MODE 3: SENTENCE CHALLENGE – FLIGHT MISSION (6 Global Destinations)
  // =========================================================================
  const [selectedMissionId, setSelectedMissionId] = useState(
    SENTENCE_MISSION_DESTINATIONS[0].id
  );
  const currentMission = useMemo(
    () =>
      SENTENCE_MISSION_DESTINATIONS.find((m) => m.id === selectedMissionId) ||
      SENTENCE_MISSION_DESTINATIONS[0],
    [selectedMissionId]
  );
  const [missionSentenceIdx, setMissionSentenceIdx] = useState(0);
  const [missionInput, setMissionInput] = useState('');
  const [missionCompletedNow, setMissionCompletedNow] = useState(false);
  const missionMetaRef = useRef({ startMs: Date.now(), totalKeys: 0, errors: 0, chars: 0 });

  const selectMission = (id: string) => {
    playTileClick();
    setSelectedMissionId(id);
    setMissionSentenceIdx(0);
    setMissionInput('');
    setMissionCompletedNow(false);
    missionMetaRef.current = { startMs: Date.now(), totalKeys: 0, errors: 0, chars: 0 };
  };

  const activeMissionSentence =
    currentMission.sentences[missionSentenceIdx] || currentMission.sentences[0];

  const handleMissionInputChange = (val: string) => {
    if (missionCompletedNow) return;
    if (missionInput.length === 0 && val.length > 0 && missionSentenceIdx === 0) {
      missionMetaRef.current.startMs = Date.now();
    }
    if (val.length > missionInput.length) {
      missionMetaRef.current.totalKeys += 1;
      const idx = val.length - 1;
      if (val[idx] !== activeMissionSentence.en[idx]) {
        missionMetaRef.current.errors += 1;
        skyRef.current?.pulseTurbulence();
      }
    }
    setMissionInput(val);

    if (val === activeMissionSentence.en) {
      playCorrectChime();
      skyRef.current?.pulseBoost();
      missionMetaRef.current.chars += activeMissionSentence.en.length;

      if (missionSentenceIdx + 1 < currentMission.sentences.length) {
        setMissionSentenceIdx((i) => i + 1);
        setMissionInput('');
      } else {
        setMissionCompletedNow(true);
        playLevelFanfare();
        playGemCascade();
        skyRef.current?.triggerVictoryLoop();
        try {
          void confetti({ particleCount: 70, spread: 68, origin: { y: 0.6 } });
        } catch {
          // ignore
        }
        const elapsedSec = Math.max(
          4,
          Math.round((Date.now() - missionMetaRef.current.startMs) / 1000)
        );
        const wpm = Math.round((missionMetaRef.current.chars / 5) / (elapsedSec / 60));
        const cpm = Math.round(missionMetaRef.current.chars / (elapsedSec / 60));
        const accuracy =
          missionMetaRef.current.totalKeys > 0
            ? Math.max(
                0,
                Math.min(
                  100,
                  Math.round(
                    ((missionMetaRef.current.totalKeys - missionMetaRef.current.errors) /
                      missionMetaRef.current.totalKeys) *
                      100
                  )
                )
              )
            : 100;
        onSessionComplete({
          mode: 'sentence-mission',
          levelId: currentMission.levelId,
          wpm,
          cpm,
          accuracy,
          durationSec: elapsedSec,
          wordsTyped: currentMission.sentences.reduce(
            (sum, s) => sum + s.en.split(/\s+/).length,
            0
          ),
          expReward: 35,
          gemsReward: 75,
          missionId: currentMission.id,
        });
      }
    }
  };

  // =========================================================================
  // MODE 4: LISTENING TYPING – AIR TRAFFIC COMMUNICATION
  // =========================================================================
  const atcItems = useMemo(() => {
    const list = LISTENING_ATC_BANK.filter((item) => item.levelId === levelId);
    return list.length > 0 ? list : LISTENING_ATC_BANK.slice(0, 3);
  }, [levelId]);
  const [atcIdx, setAtcIdx] = useState(0);
  const [atcInput, setAtcInput] = useState('');
  const [atcShowHint, setAtcShowHint] = useState(false);
  const [atcFeedback, setAtcFeedback] = useState<'correct' | 'wrong' | null>(null);
  const atcStartRef = useRef<number>(Date.now());

  useEffect(() => {
    setAtcIdx(0);
    setAtcInput('');
    setAtcShowHint(false);
    setAtcFeedback(null);
    atcStartRef.current = Date.now();
  }, [levelId]);

  const currentAtc = atcItems[atcIdx % atcItems.length];

  const handlePlayAtcAudio = (rate: number) => {
    speakEnglish(currentAtc.text, { rate });
  };

  const handleCheckAtc = () => {
    if (!atcInput.trim()) return;
    const expected = normalizeSentence(currentAtc.text);
    const actual = normalizeSentence(atcInput);
    if (actual === expected) {
      setAtcFeedback('correct');
      playCorrectChime();
      skyRef.current?.pulseBoost();
      const elapsedSec = Math.max(3, Math.round((Date.now() - atcStartRef.current) / 1000));
      const wpm = Math.round((currentAtc.text.length / 5) / (elapsedSec / 60));
      onSessionComplete({
        mode: 'listening-atc',
        levelId,
        wpm,
        cpm: Math.round(currentAtc.text.length / (elapsedSec / 60)),
        accuracy: 100,
        durationSec: elapsedSec,
        wordsTyped: currentAtc.text.split(/\s+/).length,
        expReward: 20,
        gemsReward: 40,
      });
    } else {
      setAtcFeedback('wrong');
      playWrongBuzz();
      skyRef.current?.pulseTurbulence();
    }
  };

  const handleNextAtc = () => {
    playTileClick();
    setAtcIdx((i) => (i + 1) % atcItems.length);
    setAtcInput('');
    setAtcShowHint(false);
    setAtcFeedback(null);
    atcStartRef.current = Date.now();
  };

  // =========================================================================
  // MODE 5: BOSS CHALLENGE – FINAL FLIGHT
  // =========================================================================
  const bossWaves = useMemo(() => getBossChallengeWaves(levelId), [levelId]);
  const [bossActive, setBossActive] = useState(false);
  const [bossResult, setBossResult] = useState<'won' | 'lost' | null>(null);
  const [bossWaveIdx, setBossWaveIdx] = useState(0);
  const [bossHp, setBossHp] = useState(100);
  const [bossTimer, setBossTimer] = useState(60);
  const [bossInput, setBossInput] = useState('');
  const bossStatsRef = useRef({ startMs: Date.now(), totalKeys: 0, errors: 0, chars: 0 });

  const startBossFight = useCallback(() => {
    playTileClick();
    bossStatsRef.current = { startMs: Date.now(), totalKeys: 0, errors: 0, chars: 0 };
    setBossWaveIdx(0);
    setBossHp(100);
    setBossTimer(60);
    setBossInput('');
    setBossResult(null);
    setBossActive(true);
    skyRef.current?.setAirspeed(360);
  }, []);

  useEffect(() => {
    setBossActive(false);
    setBossResult(null);
    setBossHp(100);
    setBossWaveIdx(0);
    setBossInput('');
  }, [levelId]);

  useEffect(() => {
    if (!bossActive || mode !== 'boss-flight') return;
    const id = window.setInterval(() => {
      setBossTimer((prev) => {
        if (prev <= 1) {
          setBossActive(false);
          setBossResult('lost');
          playWrongBuzz();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [bossActive, mode]);

  const activeBossWave = bossWaves[bossWaveIdx] || bossWaves[0];

  const handleBossInputChange = (val: string) => {
    if (!bossActive) return;
    if (val.length > bossInput.length) {
      bossStatsRef.current.totalKeys += 1;
      const idx = val.length - 1;
      if (val[idx]?.toLowerCase() !== activeBossWave.prompt[idx]?.toLowerCase()) {
        bossStatsRef.current.errors += 1;
        skyRef.current?.pulseTurbulence();
      }
    }
    setBossInput(val);

    if (val.trim().toLowerCase() === activeBossWave.prompt.trim().toLowerCase()) {
      playCorrectChime();
      skyRef.current?.fireLaserAtBoss();
      bossStatsRef.current.chars += activeBossWave.prompt.length;
      const nextHp = Math.max(0, bossHp - activeBossWave.damage);
      setBossHp(nextHp);
      setBossInput('');

      if (nextHp <= 0 || bossWaveIdx + 1 >= bossWaves.length) {
        setBossHp(0);
        setBossActive(false);
        setBossResult('won');
        playLevelFanfare();
        playGemCascade();
        skyRef.current?.triggerVictoryLoop();
        try {
          void confetti({ particleCount: 110, spread: 85, origin: { y: 0.55 } });
        } catch {
          // ignore
        }
        const elapsedSec = Math.max(
          4,
          Math.round((Date.now() - bossStatsRef.current.startMs) / 1000)
        );
        const wpm = Math.round((bossStatsRef.current.chars / 5) / (elapsedSec / 60));
        const cpm = Math.round(bossStatsRef.current.chars / (elapsedSec / 60));
        const accuracy =
          bossStatsRef.current.totalKeys > 0
            ? Math.max(
                0,
                Math.min(
                  100,
                  Math.round(
                    ((bossStatsRef.current.totalKeys - bossStatsRef.current.errors) /
                      bossStatsRef.current.totalKeys) *
                      100
                  )
                )
              )
            : 100;
        onSessionComplete({
          mode: 'boss-flight',
          levelId,
          wpm,
          cpm,
          accuracy,
          durationSec: elapsedSec,
          wordsTyped: bossWaves.reduce((s, w) => s + w.prompt.split(/\s+/).length, 0),
          expReward: levelId === 'C1' ? 80 : 50,
          gemsReward: levelId === 'C1' ? 200 : 100,
          bossDefeatedLevel: levelId,
        });
      } else {
        setBossWaveIdx((i) => i + 1);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher Tabs + CEFR Level Picker */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
          {GAME_MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playTileClick();
                  setMode(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#FF6B00] bg-[#FF6B00] text-white shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* CEFR Level Selector (for modes that filter by A1..C1) */}
        {mode !== 'sentence-mission' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap shrink-0">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 mr-0.5 shrink-0">
              Cấp độ:
            </span>
            {CEFR_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  playTileClick();
                  setLevelId(lvl);
                }}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-lg border text-xs font-black transition-colors cursor-pointer shrink-0 ${
                  levelId === lvl
                    ? 'border-sky-500 bg-sky-500 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-400'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Shared Zero-Lag 3D Aviation Sky Stage */}
      <div className="relative">
        <AviationGameSky3D
          ref={skyRef}
          mode={mode}
          bossColorHex={airportMeta.bossColorHex}
          bossHpRatio={bossHp / 100}
          reducedMode={reducedMode}
        />

        {/* Semantic Mode HUD Header inside 3D Viewport (solid dark surface — no backdrop-blur) */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-10">
          <div className="px-3 py-1.5 rounded-xl border border-slate-700/90 bg-slate-950/90 text-xs font-bold text-white flex items-center gap-2">
            <Plane className="w-3.5 h-3.5 text-[#FF8524]" />
            <span>
              {GAME_MODE_TABS.find((t) => t.id === mode)?.title} · {levelId}
            </span>
          </div>

          {mode === 'speed-typing' && (
            <div className="px-3 py-1.5 rounded-xl border border-sky-500/40 bg-slate-950/92 text-xs font-bold text-sky-200 tabular-nums flex flex-wrap items-center gap-2.5">
              <span>Độ cao: {speedMetrics.altitudeFt.toLocaleString('vi-VN')} ft</span>
              <span>·</span>
              <span>Tốc độ: {speedKnots} kts</span>
              <span>·</span>
              <span>Tiến độ: {speedMetrics.progressPct}%</span>
              <span>·</span>
              <span className="text-amber-300">{speedRemainingSec}s</span>
            </div>
          )}

          {mode === 'boss-flight' && (
            <div className="px-3 py-1.5 rounded-xl border border-purple-500/50 bg-slate-950/92 text-xs font-extrabold text-purple-200 tabular-nums flex items-center gap-2.5">
              <span>{airportMeta.bossName}</span>
              <span>·</span>
              <span className="text-rose-400">HP {bossHp}%</span>
              <span>·</span>
              <span className="text-amber-300">{bossTimer}s</span>
            </div>
          )}
        </div>

        {/* Word Rain Floating Sky Targets Layer right over Sky */}
        {mode === 'word-rain' && rainRunning && (
          <div className="pointer-events-none absolute inset-x-3 top-12 bottom-3 overflow-hidden z-10">
            {rainTargets.map((target) => {
              const typedLower = rainInput.toLowerCase();
              const targetLower = target.word.toLowerCase();
              const isLocked =
                typedLower.length > 0 && targetLower.startsWith(typedLower);
              const matchedPart = isLocked ? target.word.slice(0, rainInput.length) : '';
              const restPart = isLocked ? target.word.slice(rainInput.length) : target.word;
              return (
                <div
                  key={target.id}
                  style={{ left: `${target.xPct}%`, top: `${target.yPct}%` }}
                  className={`absolute -translate-x-1/2 px-3 py-1.5 rounded-xl border text-center transition-colors shadow-lg ${
                    isLocked
                      ? 'border-amber-400 bg-slate-950/95 ring-2 ring-amber-400/50'
                      : 'border-sky-400/55 bg-slate-950/90'
                  }`}
                >
                  <div className="text-sm font-black tracking-wide whitespace-nowrap">
                    <span className="text-emerald-400">{matchedPart}</span>
                    <span className="text-white">{restPart}</span>
                  </div>
                  <div className="text-[10px] font-semibold text-sky-200/90 whitespace-nowrap">
                    {target.meaningVi}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* ACTIVE MODE INTERACTIVE CONSOLE                                   */}
      {/* ================================================================= */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        {/* 1. WORD RAIN PANEL */}
        {mode === 'word-rain' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                <span>
                  Mục tiêu:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {rainCleared}/{rainGoal} từ
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Điểm: <strong className="text-slate-900 dark:text-white">{rainScore}</strong>
                </span>
                <span>·</span>
                <span>
                  Combo:{' '}
                  <strong className="text-amber-600 dark:text-amber-400">×{rainCombo}</strong>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 ${
                        idx < rainLives
                          ? 'text-rose-500 fill-rose-500'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  ))}
                </span>
              </div>

              <button
                type="button"
                onClick={startWordRain}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#e85f00] text-white text-xs font-extrabold transition-colors cursor-pointer"
              >
                {rainRunning ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{rainRunning ? 'Chơi lại màn' : `Bắt đầu Phòng không (${levelId})`}</span>
              </button>
            </div>

            {rainRunning && (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={rainInput}
                  onChange={(e) => handleRainInputChange(e.target.value)}
                  placeholder="Gõ chính xác từ tiếng Anh đang rơi trên bầu trời..."
                  className="w-full px-4 py-3 rounded-xl border-2 border-[#FF6B00]/60 bg-slate-50 dark:bg-slate-950 text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
                {rainWarning && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{rainWarning}</span>
                  </p>
                )}
              </div>
            )}

            {rainFinished === 'won' && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Hoàn thành Phòng không {levelId}! (+60 Ngọc & +30 Exp)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Điểm màn chơi: <strong>{rainScore}</strong> · Bầu trời đã hoàn toàn thông thoáng!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startWordRain}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Bay màn mới
                </button>
              </div>
            )}

            {rainFinished === 'lost' && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
                <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                  Hết lá chắn bảo vệ! Bạn đã tiêu diệt {rainCleared}/{rainGoal} từ — hãy thử lại nhé.
                </p>
                <button
                  type="button"
                  onClick={startWordRain}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  Thử lại ngay
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2. SPEED TYPING – FLIGHT SPEED CHALLENGE */}
        {mode === 'speed-typing' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-sky-600 dark:text-sky-400">
                  {currentPassage.routeLabel}
                </div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {currentPassage.title}
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  WPM: <strong className="text-emerald-600 dark:text-emerald-400">{speedMetrics.wpm}</strong>
                </span>
                <span>·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  CPM: <strong className="text-sky-600 dark:text-sky-400">{speedMetrics.cpm}</strong>
                </span>
                <span>·</span>
                <span className="text-slate-600 dark:text-slate-300">
                  Chính xác: <strong className="text-amber-600 dark:text-amber-400">{speedMetrics.accuracy}%</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (passageIdx + 1) % levelPassages.length;
                    setPassageIdx(nextIdx);
                    resetSpeedTyping(nextIdx);
                  }}
                  className="ml-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  Đổi đoạn văn
                </button>
              </div>
            </div>

            {/* Flight Progress Bar */}
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-500 via-[#FF6B00] to-emerald-400 transition-all duration-150"
                style={{ width: `${speedMetrics.progressPct}%` }}
              />
            </div>

            {/* Live Character Diff Display */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 font-mono text-sm sm:text-base leading-relaxed select-none">
              {currentPassage.text.split('').map((ch, idx) => {
                let cls = 'text-slate-400 dark:text-slate-500';
                if (idx < speedInput.length) {
                  cls =
                    speedInput[idx] === ch
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'bg-rose-500/25 text-rose-600 dark:text-rose-300 rounded-xs';
                } else if (idx === speedInput.length) {
                  cls = 'bg-[#FF6B00]/25 text-slate-900 dark:text-white underline decoration-[#FF6B00]';
                }
                return (
                  <span key={idx} className={cls}>
                    {ch}
                  </span>
                );
              })}
            </div>

            <textarea
              rows={3}
              value={speedInput}
              disabled={speedStatus === 'landed' || speedStatus === 'timeout'}
              onChange={(e) => handleSpeedInputChange(e.target.value)}
              placeholder="Bắt đầu gõ đoạn văn tiếng Anh phía trên để tăng tốc máy bay..."
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
            />

            {speedStatus === 'landed' && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs sm:text-sm">
                  <div className="font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Hạ cánh an toàn trên đường băng! (+80 Ngọc & +40 Exp)</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                    Tốc độ thực tế: <strong>{speedMetrics.wpm} WPM</strong> ·{' '}
                    <strong>{speedMetrics.cpm} CPM</strong> · Độ chính xác{' '}
                    <strong>{speedMetrics.accuracy}%</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => resetSpeedTyping()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Bay chặng mới
                </button>
              </div>
            )}

            {speedStatus === 'timeout' && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                  Hết giờ bay! Bạn đã hoàn thành {speedMetrics.progressPct}% hành trình.
                </span>
                <button
                  type="button"
                  onClick={() => resetSpeedTyping()}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Cất cánh lại
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3. SENTENCE CHALLENGE – FLIGHT MISSION */}
        {mode === 'sentence-mission' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {SENTENCE_MISSION_DESTINATIONS.map((dest) => {
                const active = dest.id === currentMission.id;
                const done = completedMissions.includes(dest.id);
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => selectMission(dest.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#FF6B00] bg-[#FF6B00]/10 ring-1 ring-[#FF6B00]/40'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-black">
                      <span className="text-[#D94E00] dark:text-[#FF8524]">
                        {dest.cityCode} · {dest.levelId}
                      </span>
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                      {dest.titleEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {currentMission.titleEn} — {currentMission.titleVi}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Câu {Math.min(missionSentenceIdx + 1, currentMission.sentences.length)}/
                  {currentMission.sentences.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakEnglish(activeMissionSentence.en)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Nghe mẫu câu</span>
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="font-mono text-base font-bold leading-relaxed select-none">
                {activeMissionSentence.en.split('').map((ch, idx) => {
                  let cls = 'text-slate-500 dark:text-slate-400';
                  if (idx < missionInput.length) {
                    cls =
                      missionInput[idx] === ch
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/25 text-rose-600 dark:text-rose-300';
                  } else if (idx === missionInput.length) {
                    cls = 'bg-[#FF6B00]/25 text-slate-900 dark:text-white';
                  }
                  return (
                    <span key={idx} className={cls}>
                      {ch}
                    </span>
                  );
                })}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Nghĩa tiếng Việt: <strong>{activeMissionSentence.vi}</strong>
              </p>
            </div>

            {!missionCompletedNow ? (
              <input
                type="text"
                value={missionInput}
                onChange={(e) => handleMissionInputChange(e.target.value)}
                placeholder="Gõ chính xác câu giao tiếp tiếng Anh ở trên..."
                className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
              />
            ) : (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Hoàn thành nhiệm vụ {currentMission.titleEn}! (+75 Ngọc & +35 Exp)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => selectMission(currentMission.id)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Luyện lại nhiệm vụ
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4. LISTENING TYPING – AIR TRAFFIC COMMUNICATION */}
        {mode === 'listening-atc' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5" />
                  <span>
                    {currentAtc.categoryLabelVi} · Tín hiệu {atcIdx + 1}/{atcItems.length} ({levelId})
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Mô phỏng luyện nghe – gõ trong buồng lái học tập (không phải hệ thống điều khiển bay thực tế).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePlayAtcAudio(1.0)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Phát tín hiệu (1.0×)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayAtcAudio(0.75)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  <span>Nghe chậm (0.75×)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAtcShowHint((v) => !v)}
                  className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
                >
                  {atcShowHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div>
                <strong>Nội dung tiếng Việt:</strong> {currentAtc.viHint}
              </div>
              {atcShowHint && (
                <div className="font-mono text-amber-700 dark:text-amber-300">
                  Gợi ý cấu trúc:{' '}
                  {currentAtc.text
                    .split(' ')
                    .map((w) => (w.length > 2 ? `${w[0]}${'•'.repeat(w.length - 1)}` : w))
                    .join(' ')}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={atcInput}
                onChange={(e) => {
                  setAtcInput(e.target.value);
                  if (atcFeedback) setAtcFeedback(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCheckAtc();
                }}
                placeholder="Nghe phát âm tiếng Anh và gõ lại chính xác vào đây..."
                className="flex-1 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={handleCheckAtc}
                className="px-5 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#e85f00] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                Kiểm tra tín hiệu
              </button>
            </div>

            {atcFeedback === 'correct' && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Chuẩn xác! Câu đầy đủ: <span className="font-mono">{currentAtc.text}</span> (+40 Ngọc & +20 Exp)
                </div>
                <button
                  type="button"
                  onClick={handleNextAtc}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Tín hiệu tiếp theo
                </button>
              </div>
            )}

            {atcFeedback === 'wrong' && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                <div className="font-extrabold">
                  Chưa khớp hoàn toàn! Hãy bấm nghe chậm (0.75×) và kiểm tra chính tả từng từ.
                </div>
                {atcShowHint && (
                  <div className="text-slate-600 dark:text-slate-300">
                    Đáp án tham khảo: <strong className="font-mono">{currentAtc.text}</strong>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 5. BOSS CHALLENGE – FINAL FLIGHT */}
        {mode === 'boss-flight' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  <Swords className="w-3.5 h-3.5" />
                  <span>
                    {airportMeta.bossName} · {airportMeta.bossTitleVi}
                  </span>
                  {defeatedBosses.includes(levelId) && (
                    <span className="text-emerald-600 dark:text-emerald-400">· Đã chinh phục</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gõ chính xác 4 đợt từ &amp; câu trong 60 giây để hạ Boss {levelId}. Đánh bại Boss C1 để mở khóa danh hiệu{' '}
                  <strong className="text-amber-600 dark:text-amber-400">ENGLISH MASTER PILOT</strong>!
                </p>
              </div>

              <button
                type="button"
                onClick={startBossFight}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{bossActive ? 'Đấu lại Boss' : `Thách đấu Boss ${levelId}`}</span>
              </button>
            </div>

            {/* Boss HP Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span className="text-slate-700 dark:text-slate-200">
                  Máu của {airportMeta.bossName}
                </span>
                <span className="text-rose-600 dark:text-rose-400">{bossHp}% HP</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 via-orange-500 to-purple-500 transition-all duration-300"
                  style={{ width: `${bossHp}%` }}
                />
              </div>
            </div>

            {bossActive && (
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-purple-500/35 p-4 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                    Đợt tấn công {bossWaveIdx + 1}/{bossWaves.length} · Sát thương -{activeBossWave.damage}% HP
                  </div>
                  <div className="font-mono text-base sm:text-lg font-extrabold text-slate-900 dark:text-white select-none">
                    {activeBossWave.prompt.split('').map((ch, idx) => {
                      let cls = 'text-slate-700 dark:text-slate-200';
                      if (idx < bossInput.length) {
                        cls =
                          bossInput[idx].toLowerCase() === ch.toLowerCase()
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-500/25 text-rose-600 dark:text-rose-300';
                      }
                      return (
                        <span key={idx} className={cls}>
                          {ch}
                        </span>
                      );
                    })}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nghĩa: {activeBossWave.meaningVi}
                  </p>
                </div>

                <input
                  type="text"
                  autoFocus
                  value={bossInput}
                  onChange={(e) => handleBossInputChange(e.target.value)}
                  placeholder="Gõ chính xác mục tiêu phía trên để khai hỏa..."
                  className="w-full px-4 py-3 rounded-xl border-2 border-purple-500/60 bg-white dark:bg-slate-950 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            )}

            {bossResult === 'won' && (
              <div className="rounded-xl border border-amber-500/50 bg-amber-500/12 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-black text-amber-700 dark:text-amber-300">
                  {levelId === 'C1' ? (
                    <Crown className="w-5 h-5 text-amber-500" />
                  ) : (
                    <Award className="w-5 h-5 text-amber-500" />
                  )}
                  <span>
                    {levelId === 'C1'
                      ? 'CHIẾN THẮNG TỐI THƯỢNG · MỞ KHÓA DANH HIỆU: ENGLISH MASTER PILOT!'
                      : `Đã đánh bại ${airportMeta.bossName}! (+100 Ngọc & +50 Exp)`}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {levelId === 'C1'
                    ? 'Chúc mừng bạn đã chinh phục toàn bộ thử thách hàng không A1–C1 và nhận +200 Ngọc cùng +80 Exp!'
                    : 'Hãy tiếp tục chinh phục các cấp độ sân bay cao hơn trên Bản đồ 3D.'}
                </p>
              </div>
            )}

            {bossResult === 'lost' && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                  Hết 60 giây! {airportMeta.bossName} còn {bossHp}% HP — hãy nạp năng lượng và đấu lại!
                </span>
                <button
                  type="button"
                  onClick={startBossFight}
                  className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Đấu lại
                </button>
              </div>
            )}

            {/* English Master Pilot Unlock Showcase */}
            {defeatedBosses.includes('C1') && (
              <div className="rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-orange-500/15 px-4 py-3 flex items-center gap-2.5 text-xs font-extrabold text-amber-800 dark:text-amber-200">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Danh hiệu đã mở khóa: ENGLISH MASTER PILOT (Chinh phục Boss C1)</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
