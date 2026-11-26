'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  Crown,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  Trash2,
  Calendar,
  Clock,
  Layers,
  Swords,
  Heart,
  Bot,
  User,
  Sparkles,
  ArrowLeft,
  BookOpen,
  Info,
  Zap,
  Shield,
  Snowflake,
  Flame,
  RefreshCw,
  Lightbulb,
  Target,
  Maximize2,
  Eye,
  BarChart3,
  AlertTriangle,
  Award,
  Languages,
} from 'lucide-react';
import {
  BoardCell,
  CellPosition,
  HintTile,
  PlacedTile,
  MatchHistoryItem,
  MatchReplayResponse,
  MatchReplayCardDetails,
  MoveClassification,
} from '@/lib/types';
import {
  getMatchHistory,
  getMatchReplay,
  deleteMatchHistory,
} from '@/lib/api';
import { BoardCanvas } from '@/components/board/BoardCanvas';
import { useBoardCamera } from '@/hooks/useBoardCamera';
import { isBlankLetter } from '@/lib/tiles';

const EMPTY_CELL_POSITIONS: CellPosition[] = [];
const noop = () => {};

interface MatchHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialGameId?: string | null;
}

const getClassificationVisuals = (classification?: MoveClassification | string) => {
  switch ((classification || '').toUpperCase()) {
    case 'BRILLIANT':
      return {
        symbol: '!!',
        labelEn: 'BRILLIANT',
        labelTh: 'ยอดเยี่ยมไร้ที่ติ',
        badgeClass: 'bg-cyan-500/25 text-cyan-200 border-cyan-300/60 shadow-[0_0_12px_rgba(34,211,238,0.4)]',
        cardBg: 'bg-gradient-to-br from-cyan-500/15 via-teal-500/10 to-slate-950/80 border-cyan-400/40',
        textClass: 'text-cyan-300',
        dotBg: 'bg-cyan-400 text-slate-950',
      };
    case 'BEST':
      return {
        symbol: '★',
        labelEn: 'BEST MOVE',
        labelTh: 'ตาเดินดีที่สุด',
        badgeClass: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50 shadow-[0_0_10px_rgba(52,211,153,0.3)]',
        cardBg: 'bg-gradient-to-br from-emerald-500/15 via-emerald-950/20 to-slate-950/80 border-emerald-400/35',
        textClass: 'text-emerald-300',
        dotBg: 'bg-emerald-400 text-slate-950',
      };
    case 'GREAT':
      return {
        symbol: '!',
        labelEn: 'GREAT MOVE',
        labelTh: 'เดินหมากดีมาก',
        badgeClass: 'bg-sky-500/25 text-sky-200 border-sky-400/50',
        cardBg: 'bg-gradient-to-br from-sky-500/15 via-sky-950/20 to-slate-950/80 border-sky-400/35',
        textClass: 'text-sky-300',
        dotBg: 'bg-sky-400 text-slate-950',
      };
    case 'GOOD':
      return {
        symbol: '✓',
        labelEn: 'GOOD MOVE',
        labelTh: 'เดินหมากดี',
        badgeClass: 'bg-lime-500/20 text-lime-200 border-lime-400/40',
        cardBg: 'bg-gradient-to-br from-lime-500/10 via-slate-900/60 to-slate-950/80 border-lime-400/30',
        textClass: 'text-lime-300',
        dotBg: 'bg-lime-400 text-slate-950',
      };
    case 'INACCURACY':
      return {
        symbol: '?!',
        labelEn: 'INACCURACY',
        labelTh: 'คลาดเคลื่อนเล็กน้อย',
        badgeClass: 'bg-amber-500/25 text-amber-200 border-amber-400/50',
        cardBg: 'bg-gradient-to-br from-amber-500/15 via-amber-950/20 to-slate-950/80 border-amber-400/40',
        textClass: 'text-amber-300',
        dotBg: 'bg-amber-400 text-slate-950',
      };
    case 'MISTAKE':
      return {
        symbol: '?',
        labelEn: 'MISTAKE',
        labelTh: 'พลาดแต้มสำคัญ',
        badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
        cardBg: 'bg-gradient-to-br from-orange-500/15 via-orange-950/25 to-slate-950/80 border-orange-400/45',
        textClass: 'text-orange-300',
        dotBg: 'bg-orange-400 text-slate-950',
      };
    case 'BLUNDER':
      return {
        symbol: '??',
        labelEn: 'BLUNDER',
        labelTh: 'พลาดโอกาสทอง',
        badgeClass: 'bg-rose-500/30 text-rose-200 border-rose-400/60 shadow-[0_0_12px_rgba(244,63,94,0.35)]',
        cardBg: 'bg-gradient-to-br from-rose-500/20 via-rose-950/30 to-slate-950/85 border-rose-400/50',
        textClass: 'text-rose-300',
        dotBg: 'bg-rose-500 text-white',
      };
    default:
      return {
        symbol: '★',
        labelEn: 'TACTICAL',
        labelTh: 'กลยุทธ์',
        badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
        cardBg: 'bg-gradient-to-br from-indigo-500/15 via-slate-900/60 to-slate-950/80 border-indigo-400/30',
        textClass: 'text-indigo-300',
        dotBg: 'bg-indigo-400 text-slate-950',
      };
  }
};

const formatBonusTag = (tag: string, lang: 'th' | 'en') => {
  switch (tag) {
    case 'BINGO':
      return lang === 'th' ? '🔥 Bingo 7 ตัว (+50)' : '🔥 7-Tile Bingo (+50)';
    case 'TRIPLE_LETTER':
      return lang === 'th' ? '💎 ช่อง Triple Letter (3L)' : '💎 Triple Letter (3L)';
    case 'DOUBLE_LETTER':
      return lang === 'th' ? '✨ ช่อง Double Letter (2L)' : '✨ Double Letter (2L)';
    case 'SECRET_POWER':
      return lang === 'th' ? '⚡ ช่อง Secret Power' : '⚡ Secret Power Cell';
    default:
      return tag;
  }
};

const getCardVisuals = (cardName: string) => {
  switch (cardName.toUpperCase()) {
    case 'HEAL':
      return {
        label: 'HEAL',
        Icon: Heart,
        bg: 'bg-emerald-500/15',
        border: 'border-emerald-400/30',
        text: 'text-emerald-300',
        badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
        glow: 'shadow-[0_0_12px_rgba(52,211,153,0.3)]',
      };
    case 'DOUBLE_DAMAGE':
      return {
        label: 'DOUBLE DAMAGE',
        Icon: Zap,
        bg: 'bg-amber-500/15',
        border: 'border-amber-400/30',
        text: 'text-amber-300',
        badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
        glow: 'shadow-[0_0_12px_rgba(245,158,11,0.3)]',
      };
    case 'SHIELD':
      return {
        label: 'SHIELD',
        Icon: Shield,
        bg: 'bg-sky-500/15',
        border: 'border-sky-400/30',
        text: 'text-sky-300',
        badgeBg: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
        glow: 'shadow-[0_0_12px_rgba(56,189,248,0.3)]',
      };
    case 'SPY_SWAP':
      return {
        label: 'SPY SWAP',
        Icon: RefreshCw,
        bg: 'bg-purple-500/15',
        border: 'border-purple-400/30',
        text: 'text-purple-300',
        badgeBg: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
        glow: 'shadow-[0_0_12px_rgba(192,132,252,0.3)]',
      };
    case 'FREEZE_TILE':
      return {
        label: 'FREEZE TILE',
        Icon: Snowflake,
        bg: 'bg-cyan-500/15',
        border: 'border-cyan-400/30',
        text: 'text-cyan-300',
        badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
        glow: 'shadow-[0_0_12px_rgba(34,211,238,0.3)]',
      };
    case 'DESTROY_TILE':
      return {
        label: 'DESTROY TILE',
        Icon: Flame,
        bg: 'bg-rose-500/15',
        border: 'border-rose-400/30',
        text: 'text-rose-300',
        badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
        glow: 'shadow-[0_0_12px_rgba(244,63,94,0.3)]',
      };
    case 'HINT':
      return {
        label: 'HINT',
        Icon: Lightbulb,
        bg: 'bg-yellow-500/15',
        border: 'border-yellow-400/30',
        text: 'text-yellow-300',
        badgeBg: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40',
        glow: 'shadow-[0_0_12px_rgba(250,204,21,0.3)]',
      };
    default:
      return {
        label: cardName.replace('_', ' '),
        Icon: Sparkles,
        bg: 'bg-indigo-500/15',
        border: 'border-indigo-400/30',
        text: 'text-indigo-300',
        badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
        glow: 'shadow-[0_0_12px_rgba(129,140,248,0.3)]',
      };
  }
};

const normalizeCardDetails = (
  details?: MatchReplayCardDetails[] | MatchReplayCardDetails | null
): MatchReplayCardDetails[] => {
  if (!details) return [];
  if (Array.isArray(details)) return details;
  return [details];
};

interface ReplayBoardCanvasViewProps {
  boardState: Record<string, BoardCell>;
  temporaryTiles: PlacedTile[];
  hintTiles?: HintTile[] | null;
  aiPreviewBanner?: {
    word: string;
    score: number;
    onExit: () => void;
  } | null;
  className?: string;
}

const ReplayBoardCanvasView: React.FC<ReplayBoardCanvasViewProps> = ({
  boardState,
  temporaryTiles,
  hintTiles = null,
  aiPreviewBanner = null,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const camera = useBoardCamera(0.28, 0.28);

  // Auto-fit & center board when first mounted
  const hasInitializedCameraRef = useRef(false);
  useEffect(() => {
    if (!hasInitializedCameraRef.current && containerRef.current) {
      hasInitializedCameraRef.current = true;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width < 768) {
        camera.setViewport(rect.width, rect.height);
        const initialMobileScale = 0.56;
        camera.zoomToScale(initialMobileScale, rect.width / 2, rect.height / 2);
        camera.centerBoard(rect.width, rect.height);
      } else {
        camera.resetCamera();
      }
    }
  }, [camera]);

  const handleFitOverview = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const scale = Math.max(0.28, Math.min(1.0, (rect.width - 20) / (27 * 40)));
      camera.setViewport(rect.width, rect.height);
      camera.zoomToScale(scale, rect.width / 2, rect.height / 2);
      camera.centerBoard(rect.width, rect.height);
    }
  };

  return (
    <div className={`relative flex flex-col bg-slate-950/60 p-2 sm:p-3 overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10 ${className}`}>
      {/* HTML5 Canvas Authentic Board */}
      <div className="relative flex-1 w-full h-full min-h-[220px] sm:min-h-[280px] overflow-hidden rounded-2xl bg-[#040612] border border-amber-400/20 shadow-[inset_0_2px_20px_rgba(0,0,0,0.85)]">
        <BoardCanvas
          containerRef={containerRef}
          boardState={boardState}
          temporaryTiles={temporaryTiles}
          remotePlacements={EMPTY_CELL_POSITIONS}
          temporaryTilesValid={true}
          selectedCell={null}
          onCellClick={noop}
          onStartPendingDrag={noop}
          onFinishPendingDrag={noop}
          onCollectPendingTile={noop}
          onPendingDragMove={noop}
          dragPreviewCell={null}
          draggingTileId={null}
          dragPreviewTile={null}
          dragPreviewIsValid={null}
          canStageMove={false}
          camera={camera}
          hintTiles={hintTiles}
        />

        {/* Floating AI Best Move Preview Banner */}
        {aiPreviewBanner && (
          <div className="absolute top-2.5 left-2.5 right-12 z-30 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-cyan-950/90 backdrop-blur-md border border-cyan-400/50 text-cyan-100 shadow-[0_0_20px_rgba(6,182,212,0.4)] animate-in fade-in duration-150">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 animate-pulse" />
              <span className="text-xs font-bold truncate">
                AI Optimal Move: <strong className="font-mono text-amber-300">{aiPreviewBanner.word}</strong> ({aiPreviewBanner.score} pts)
              </span>
            </div>
            <button
              type="button"
              onClick={aiPreviewBanner.onExit}
              className="px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white shrink-0 transition-colors cursor-pointer"
            >
              Show Actual
            </button>
          </div>
        )}

        {/* Floating Quick Overview Button */}
        <button
          type="button"
          onClick={handleFitOverview}
          className="absolute top-2.5 right-2.5 z-30 flex h-7 w-7 items-center justify-center rounded-xl bg-slate-950/80 backdrop-blur-md hover:bg-slate-900 active:scale-95 text-cyan-300 hover:text-cyan-200 border border-white/15 shadow-lg transition-all cursor-pointer"
          title="Fit Full Map Overview"
          aria-label="Fit Full Map Overview"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const MatchHistoryModal: React.FC<MatchHistoryModalProps> = ({
  isOpen,
  onClose,
  initialGameId = null,
}) => {
  // Modal state
  const [activeTab, setActiveTab] = useState<'list' | 'replay'>(initialGameId ? 'replay' : 'list');
  const [sidebarView, setSidebarView] = useState<'inspector' | 'review'>('inspector');
  const [coachLang, setCoachLang] = useState<'th' | 'en'>('th');
  const [previewConfig, setPreviewConfig] = useState<{
    step: number;
    gameId: string | null;
    enabled: boolean;
    altIndex: number;
  }>({ step: -1, gameId: null, enabled: false, altIndex: 0 });

  const [historyList, setHistoryList] = useState<MatchHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(initialGameId);
  const [replayData, setReplayData] = useState<MatchReplayResponse | null>(null);
  const [loadingReplay, setLoadingReplay] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Playback state
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const autoPlayTimerRef = useRef<NodeJS.Timeout | null>(null);
  const moveLogScrollRef = useRef<HTMLDivElement | null>(null);

  const previewAiMove =
    previewConfig.enabled &&
    previewConfig.step === currentStep &&
    previewConfig.gameId === selectedGameId;

  const selectedAltIndex =
    previewConfig.step === currentStep && previewConfig.gameId === selectedGameId
      ? previewConfig.altIndex
      : 0;

  const setPreviewAiMove = useCallback(
    (value: boolean | ((prev: boolean) => boolean), targetStep?: number) => {
      setPreviewConfig((prev) => {
        const step = targetStep !== undefined ? targetStep : currentStep;
        const currentEnabled =
          prev.enabled && prev.step === step && prev.gameId === selectedGameId;
        const nextEnabled =
          typeof value === 'function' ? value(currentEnabled) : value;
        const nextAlt =
          prev.step === step && prev.gameId === selectedGameId ? prev.altIndex : 0;
        return {
          step,
          gameId: selectedGameId,
          enabled: nextEnabled,
          altIndex: nextAlt,
        };
      });
    },
    [currentStep, selectedGameId]
  );

  const setSelectedAltIndex = useCallback(
    (altIndex: number, targetStep?: number) => {
      setPreviewConfig((prev) => {
        const step = targetStep !== undefined ? targetStep : currentStep;
        const currentEnabled =
          prev.enabled && prev.step === step && prev.gameId === selectedGameId;
        return {
          step,
          gameId: selectedGameId,
          enabled: currentEnabled,
          altIndex,
        };
      });
    },
    [currentStep, selectedGameId]
  );

  // Confirmation state for deleting
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Fetch History List
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await getMatchHistory(50);
      if (res.success) {
        const nonZeroHistory = (res.history || []).filter(item => {
          const maxScore = Math.max(
            ...(item.players || []).map(p => p.score || 0),
            item.winner?.score || 0
          );
          return maxScore > 0;
        });
        setHistoryList(nonZeroHistory);
      }
    } catch (err: unknown) {
      setHistoryError(err instanceof Error ? err.message : 'Failed to load match history');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Fetch Replay Data
  const fetchReplay = useCallback(async (gameId: string) => {
    setLoadingReplay(true);
    setReplayError(null);
    setIsPlaying(false);
    try {
      const data = await getMatchReplay(gameId);
      if (data.success) {
        setReplayData(data);
        // Default to final move
        setCurrentStep(data.moves.length);
      }
    } catch (err: unknown) {
      setReplayError(err instanceof Error ? err.message : 'Failed to load match replay');
    } finally {
      setLoadingReplay(false);
    }
  }, []);

  // Sync initial game id on modal open
  useEffect(() => {
    if (isOpen) {
      if (initialGameId) {
        setSelectedGameId(initialGameId);
        setActiveTab('replay');
        fetchReplay(initialGameId);
      } else {
        setActiveTab('list');
        fetchHistory();
      }
    } else {
      setIsPlaying(false);
      if (autoPlayTimerRef.current) {
        clearInterval(autoPlayTimerRef.current);
      }
    }
  }, [isOpen, initialGameId, fetchHistory, fetchReplay]);

  // Handle open replay from list
  const handleSelectReplay = (gameId: string) => {
    setSelectedGameId(gameId);
    setActiveTab('replay');
    fetchReplay(gameId);
  };

  // Handle delete match
  const handleDeleteMatch = async (e: React.MouseEvent, gameId: string) => {
    e.stopPropagation();
    try {
      await deleteMatchHistory(gameId);
      setHistoryList((prev) => prev.filter((m) => m.game_id !== gameId));
      setDeletingId(null);
      if (selectedGameId === gameId) {
        setReplayData(null);
        setSelectedGameId(null);
        setActiveTab('list');
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to delete match');
    }
  };

  // Auto-play timer loop
  useEffect(() => {
    if (isPlaying && replayData) {
      autoPlayTimerRef.current = setInterval(() => {
        setCurrentStep((prev) => {
          if (prev >= replayData.moves.length) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1500);
    } else if (autoPlayTimerRef.current) {
      clearInterval(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    return () => {
      if (autoPlayTimerRef.current) {
        clearInterval(autoPlayTimerRef.current);
      }
    };
  }, [isPlaying, replayData]);

  // Reconstruct Board State up to `currentStep - 1` (committed moves)
  const replayBoardState = useMemo<Record<string, BoardCell>>(() => {
    const state: Record<string, BoardCell> = {};
    if (!replayData || !replayData.moves) return state;

    const commitCount = Math.max(0, currentStep - 1);
    for (let i = 0; i < commitCount && i < replayData.moves.length; i++) {
      const move = replayData.moves[i];
      // DESTROY_TILE happens during the turn before tiles are committed
      const cardList = normalizeCardDetails(move.card_details);
      for (const c of cardList) {
        if (
          c.card === 'DESTROY_TILE' &&
          c.row !== undefined &&
          c.col !== undefined
        ) {
          const key = `${c.row}_${c.col}`;
          delete state[key];
        }
      }
      if (move.placed_tiles && Array.isArray(move.placed_tiles)) {
        for (const tile of move.placed_tiles) {
          const key = `${tile.row}_${tile.col}`;
          state[key] = {
            row: tile.row,
            col: tile.col,
            letter: tile.letter,
            value: tile.value,
            player_id: move.player_id,
            turn_number: i + 1,
          };
        }
      }
    }

    // Also reflect any DESTROY_TILE played at the start of `currentStep`
    if (currentStep > 0 && currentStep <= replayData.moves.length) {
      const activeMove = replayData.moves[currentStep - 1];
      const activeCards = normalizeCardDetails(activeMove?.card_details);
      for (const c of activeCards) {
        if (
          c.card === 'DESTROY_TILE' &&
          c.row !== undefined &&
          c.col !== undefined
        ) {
          delete state[`${c.row}_${c.col}`];
        }
      }
    }

    return state;
  }, [replayData, currentStep]);

  // Highlighted Tiles / Move details for the Current Step
  const currentMove = useMemo(() => {
    if (!replayData || currentStep === 0 || currentStep > replayData.moves.length) {
      return null;
    }
    return replayData.moves[currentStep - 1];
  }, [replayData, currentStep]);

  // Active AI Candidate for `currentMove`
  const activeAiCandidate = useMemo(() => {
    const analysis = currentMove?.analysis;
    if (!analysis) return null;
    if (
      selectedAltIndex > 0 &&
      analysis.alternatives &&
      analysis.alternatives[selectedAltIndex]
    ) {
      const alt = analysis.alternatives[selectedAltIndex];
      return {
        word: alt.word,
        score: alt.score,
        direction: alt.direction,
        tiles: alt.tiles || [],
      };
    }
    if (!analysis.best_word || !analysis.best_tiles || analysis.best_tiles.length === 0) {
      return null;
    }
    return {
      word: analysis.best_word,
      score: analysis.best_score,
      direction: analysis.best_direction,
      tiles: analysis.best_tiles,
    };
  }, [currentMove, selectedAltIndex]);

  // Active Placed Tiles for `currentStep` (or AI optimal move when previewAiMove is active)
  const replayTemporaryTiles = useMemo<PlacedTile[]>(() => {
    if (!replayData || currentStep === 0 || currentStep > replayData.moves.length) return [];

    if (previewAiMove && activeAiCandidate && activeAiCandidate.tiles.length > 0) {
      return activeAiCandidate.tiles.map((tile, idx) => ({
        row: tile.row,
        col: tile.col,
        letter: tile.letter,
        value: tile.value,
        tile_id: `ai_preview_${currentStep}_${selectedAltIndex}_${idx}_${tile.row}_${tile.col}`,
      }));
    }

    const move = replayData.moves[currentStep - 1];
    if (!move || !move.placed_tiles || !Array.isArray(move.placed_tiles)) return [];

    return move.placed_tiles.map((tile, idx) => ({
      row: tile.row,
      col: tile.col,
      letter: tile.letter,
      value: tile.value,
      tile_id: `replay_step_${currentStep}_${idx}_${tile.row}_${tile.col}`,
    }));
  }, [replayData, currentStep, previewAiMove, activeAiCandidate, selectedAltIndex]);

  // Subtle ghost tiles on the board when a better AI move existed and previewAiMove is not overriding temporaryTiles
  const replayHintTiles = useMemo<HintTile[] | null>(() => {
    if (previewAiMove) return null;
    const analysis = currentMove?.analysis;
    if (!analysis || analysis.missed_points <= 0 || !activeAiCandidate?.tiles?.length) {
      return null;
    }
    return activeAiCandidate.tiles.map((t) => ({
      row: t.row,
      col: t.col,
      letter: t.letter,
      value: t.value,
    }));
  }, [previewAiMove, currentMove, activeAiCandidate]);

  // Running scores at `currentStep`
  const currentRunningScores = useMemo(() => {
    if (!replayData) return {};
    if (currentStep === 0) {
      const initial: Record<string, number> = {};
      for (const p of replayData.players) {
        initial[p.id] = 0;
      }
      return initial;
    }
    return replayData.moves[currentStep - 1]?.running_scores || {};
  }, [replayData, currentStep]);

  // Auto scroll active move in move list without causing parent page/window shifts
  useEffect(() => {
    if (moveLogScrollRef.current && currentStep > 0) {
      const activeEl = moveLogScrollRef.current.querySelector(`[data-move-step="${currentStep}"]`) as HTMLElement | null;
      if (activeEl) {
        const container = moveLogScrollRef.current;
        const targetTop = activeEl.offsetTop - container.offsetTop;
        const targetBottom = targetTop + activeEl.offsetHeight;
        if (targetTop < container.scrollTop) {
          container.scrollTo({ top: targetTop, behavior: 'smooth' });
        } else if (targetBottom > container.scrollTop + container.clientHeight) {
          container.scrollTo({ top: targetBottom - container.clientHeight + 10, behavior: 'smooth' });
        }
      }
    }
  }, [currentStep]);

  // Keyboard navigation for replay
  useEffect(() => {
    if (!isOpen || activeTab !== 'replay' || !replayData) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentStep((prev) => Math.max(0, prev - 1));
        setIsPlaying(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentStep((prev) => Math.min(replayData.moves.length, prev + 1));
        setIsPlaying(false);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setCurrentStep(0);
        setIsPlaying(false);
      } else if (e.key === 'End') {
        e.preventDefault();
        setCurrentStep(replayData.moves.length);
        setIsPlaying(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTab, replayData]);

  if (!isOpen) return null;

  // Format date helper
  const formatMatchDate = (isoStr: string | null) => {
    if (!isoStr) return 'Recent Match';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 pt-8 pb-4 sm:p-5 md:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative flex flex-col w-full max-w-6xl h-[88vh] sm:h-[90vh] max-h-[880px] rounded-2xl sm:rounded-3xl border border-white/15 bg-gradient-to-b from-slate-900/98 via-slate-900/95 to-slate-950/98 text-white shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(6,182,212,0.15)] overflow-hidden">
        
        {/* Top Celestial Glow Accent */}
        <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/80 via-amber-300/60 to-transparent pointer-events-none z-30" />

        {/* TOP MODAL HEADER */}
        <div className="flex items-center justify-between px-3.5 py-2.5 sm:px-6 sm:py-3.5 border-b border-white/10 bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            {activeTab === 'replay' ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('list');
                  setIsPlaying(false);
                  fetchHistory();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/15 text-xs sm:text-sm font-semibold text-slate-200 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Matches</span>
              </button>
            ) : (
              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.3)]">
                  <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <h2 className="text-sm sm:text-lg font-bold tracking-tight text-white">
                  Match History & AI Game Review
                </h2>
              </div>
            )}

            {activeTab === 'replay' && replayData && (
              <div className="hidden md:flex items-center gap-2 pl-3 border-l border-white/10 text-xs text-slate-300">
                <span className={`px-2.5 py-0.5 rounded-lg font-semibold text-[11px] border ${
                  replayData.game_mode === 'HP'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                }`}>
                  {replayData.game_mode === 'HP' ? 'HP Battle' : 'Round Match'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Language Toggle for AI Coach */}
            {activeTab === 'replay' && (
              <button
                type="button"
                onClick={() => setCoachLang((l) => (l === 'th' ? 'en' : 'th'))}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-[11px] font-bold text-cyan-200 transition-all cursor-pointer"
                title="Switch AI Coach Language (TH / EN)"
              >
                <Languages className="w-3.5 h-3.5 text-cyan-300" />
                <span>AI Coach: {coachLang === 'th' ? 'ไทย' : 'EN'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-all cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BODY CONTENT */}
        <div className="relative flex-1 overflow-hidden flex flex-col">
          {/* TAB 1: MATCH HISTORY LIST VIEW */}
          {activeTab === 'list' && (
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 md:p-6 custom-scrollbar">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-slate-400">
                  <RotateCcw className="w-7 h-7 animate-spin text-cyan-400" />
                  <p className="text-sm font-medium">Loading match archives...</p>
                </div>
              ) : historyError ? (
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-rose-400 text-center px-4">
                  <Info className="w-8 h-8 text-rose-400" />
                  <p className="text-sm font-semibold">{historyError}</p>
                  <button
                    type="button"
                    onClick={fetchHistory}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    Try Again
                  </button>
                </div>
              ) : historyList.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-80 gap-4 text-center px-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-slate-500 shadow-inner">
                    <BookOpen className="w-8 h-8 text-slate-400" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">No Match Records Found</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-400 max-w-md">
                      Play games with friends or bots to record matches. You will be able to replay every move turn-by-turn here!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                  {historyList.map((match) => {
                    const winnerPlayer = match.winner || (match.players.length > 0 ? match.players[0] : null);
                    const isHp = match.game_mode === 'HP';

                    return (
                      <div
                        key={match.game_id}
                        onClick={() => handleSelectReplay(match.game_id)}
                        className="group relative flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-gradient-to-b from-slate-900/90 via-slate-900/80 to-slate-950/90 p-4 sm:p-5 hover:border-cyan-400/50 hover:from-slate-900/98 hover:to-slate-950/98 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-[0_8px_30px_rgba(6,182,212,0.18)] hover:-translate-y-0.5"
                      >
                        {/* Top Metadata Row: Mode Badge, Date & Delete */}
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                              isHp 
                                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30' 
                                : 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 shadow-[0_0_10px_rgba(6,182,212,0.15)]'
                            }`}>
                              {isHp ? <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-500/20" /> : <Layers className="w-3.5 h-3.5 text-cyan-400" />}
                              {isHp ? 'HP Battle' : 'Round Match'}
                            </span>
                            <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                              <Calendar className="w-3 h-3 text-slate-500" />
                              {formatMatchDate(match.started_at || match.created_at)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            {deletingId === match.game_id ? (
                              <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                <button
                                   type="button"
                                   onClick={(e) => handleDeleteMatch(e, match.game_id)}
                                   className="px-2.5 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold shadow transition-colors"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setDeletingId(null); }}
                                  className="px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 text-[11px] transition-colors"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setDeletingId(match.game_id); }}
                                className="opacity-50 group-hover:opacity-100 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-all"
                                title="Delete match"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Winner Showcase & Players Comparison */}
                        <div className="my-3.5 space-y-2.5">
                          {winnerPlayer && (
                            <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border border-amber-400/30 px-3.5 py-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400/25 border border-amber-300/40 text-amber-300 shrink-0">
                                  <Crown className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-xs sm:text-sm font-bold text-amber-200 truncate">
                                  {winnerPlayer.display_name}
                                </span>
                                {winnerPlayer.is_bot && (
                                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40 tracking-wider">
                                    BOT
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-black text-amber-300 shrink-0">
                                <span className="text-[11px] uppercase tracking-wider text-amber-300/80 font-bold">Winner</span>
                                <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/30 text-amber-200">
                                  {winnerPlayer.score} pts
                                </span>
                              </div>
                            </div>
                          )}

                          {/* All Players Grid */}
                          <div className="grid grid-cols-2 gap-2">
                            {match.players.map((p) => {
                              const isWinner = winnerPlayer?.id === p.id;
                              return (
                                <div
                                  key={p.id}
                                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                                    isWinner
                                      ? 'bg-amber-400/10 border border-amber-400/20 text-amber-100'
                                      : 'bg-black/30 border border-white/5 text-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {p.is_bot ? (
                                      <Bot className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
                                    ) : (
                                      <User className="w-3.5 h-3.5 text-cyan-400/80 shrink-0" />
                                    )}
                                    <span className="truncate font-medium text-[11px] sm:text-xs">
                                      {p.display_name}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-[11px] sm:text-xs ml-1 shrink-0 text-slate-200">
                                    {p.score} pts
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Footer: Moves Count & Analyze CTA */}
                        <div className="flex items-center justify-between pt-3 border-t border-white/[0.06] text-xs">
                          <span className="text-slate-400 font-medium flex items-center gap-1.5">
                            <Swords className="w-3.5 h-3.5 text-slate-500" />
                            <span>{match.total_moves} Moves Played</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-cyan-400 group-hover:text-cyan-300 transition-colors">
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>AI Game Review</span>
                            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CHESS-STYLE TURN-BY-TURN REPLAY & ANALYSIS VIEW */}
          {activeTab === 'replay' && (
            <div className="flex-1 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row custom-scrollbar">
              {loadingReplay ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400 p-8">
                  <RotateCcw className="w-8 h-8 animate-spin text-cyan-400" />
                  <p className="text-sm font-medium">Running AI Game Review & reconstructing timeline...</p>
                </div>
              ) : replayError ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-rose-400 text-center p-8">
                  <Info className="w-8 h-8 text-rose-400" />
                  <p className="text-sm font-semibold">{replayError}</p>
                  <button
                    type="button"
                    onClick={() => selectedGameId && fetchReplay(selectedGameId)}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    Retry Replay
                  </button>
                </div>
              ) : replayData ? (
                <>
                  {/* LEFT / TOP: INTERACTIVE REPLAY HTML5 CANVAS BOARD */}
                  <ReplayBoardCanvasView
                    boardState={replayBoardState}
                    temporaryTiles={replayTemporaryTiles}
                    hintTiles={replayHintTiles}
                    aiPreviewBanner={
                      previewAiMove && activeAiCandidate
                        ? {
                            word: activeAiCandidate.word,
                            score: activeAiCandidate.score,
                            onExit: () => setPreviewAiMove(false),
                          }
                        : null
                    }
                    className="w-full h-[280px] sm:h-[340px] lg:h-full lg:flex-1 shrink-0"
                  />

                  {/* RIGHT / BOTTOM: PLAYBACK SCRUBBER, AI COACH, GAME REVIEW & MOVE HISTORY */}
                  <div className="w-full lg:w-[420px] xl:w-[460px] flex flex-col bg-slate-900/80 p-3 sm:p-4 lg:overflow-y-auto custom-scrollbar shrink-0 space-y-3">
                    
                    {/* 0. SEGMENTED SWITCHER: TURN INSPECTOR vs AI GAME REVIEW REPORT */}
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-950/90 border border-white/10 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSidebarView('inspector')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          sidebarView === 'inspector'
                            ? 'bg-gradient-to-r from-cyan-500/25 to-blue-500/20 border border-cyan-400/50 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Turn Inspector</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSidebarView('review')}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          sidebarView === 'review'
                            ? 'bg-gradient-to-r from-amber-500/25 to-orange-500/20 border border-amber-400/50 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-amber-300" />
                        <span>AI Game Review</span>
                        {replayData.analysis?.key_moments && replayData.analysis.key_moments.length > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-rose-500/30 border border-rose-400/50 text-rose-200 text-[10px] font-mono">
                            {replayData.analysis.key_moments.length}
                          </span>
                        )}
                      </button>
                    </div>

                    {/* 1. PLAYBACK CONTROLS (Media / Esports Style) */}
                    <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.5)] shrink-0 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-cyan-400" />
                          Move Navigation
                        </span>
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
                          Step {currentStep} / {replayData.moves.length}
                        </span>
                      </div>

                      {/* Scrubber Range Slider */}
                      <div className="relative flex items-center w-full py-1">
                        <input
                          type="range"
                          min={0}
                          max={replayData.moves.length}
                          value={currentStep}
                          onChange={(e) => {
                            setCurrentStep(Number(e.target.value));
                            setIsPlaying(false);
                          }}
                          className="w-full h-2 rounded-lg bg-slate-800 appearance-none cursor-pointer accent-cyan-400 focus:outline-none"
                        />
                      </div>

                      {/* Button Bar: First, Prev, Play/Pause, Next, Last */}
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => { setCurrentStep(0); setIsPlaying(false); }}
                          disabled={currentStep === 0}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-slate-200 transition-all cursor-pointer border border-white/5"
                          title="Jump to Start (Home)"
                        >
                          <ChevronsLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setCurrentStep((s) => Math.max(0, s - 1)); setIsPlaying(false); }}
                          disabled={currentStep === 0}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-slate-200 transition-all cursor-pointer border border-white/5"
                          title="Previous Move (Left Arrow)"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (currentStep >= replayData.moves.length) {
                              setCurrentStep(0);
                            }
                            setIsPlaying((p) => !p);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 hover:brightness-110 active:scale-95 text-white font-black text-xs tracking-wider shadow-[0_0_20px_rgba(6,182,212,0.4),inset_0_1px_1px_rgba(255,255,255,0.4)] flex items-center justify-center gap-2 transition-all cursor-pointer border border-cyan-300/40 uppercase"
                          title="Play / Pause (Spacebar)"
                        >
                          {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                          <span>{isPlaying ? 'Pause' : 'Auto Play'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setCurrentStep((s) => Math.min(replayData.moves.length, s + 1)); setIsPlaying(false); }}
                          disabled={currentStep >= replayData.moves.length}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-slate-200 transition-all cursor-pointer border border-white/5"
                          title="Next Move (Right Arrow)"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => { setCurrentStep(replayData.moves.length); setIsPlaying(false); }}
                          disabled={currentStep >= replayData.moves.length}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-slate-200 transition-all cursor-pointer border border-white/5"
                          title="Jump to End (End)"
                        >
                          <ChevronsRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* VIEW A: AI GAME REVIEW SUMMARY REPORT */}
                    {sidebarView === 'review' && replayData.analysis ? (
                      <div className="space-y-3">
                        {/* Player Accuracy & Move Classification Breakdown */}
                        <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-3 shadow-md">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                              <Award className="w-4 h-4 text-amber-400" />
                              <span>{coachLang === 'th' ? 'ความแม่นยำและผลวิเคราะห์รายคน' : 'Player Accuracy & Review'}</span>
                            </span>
                          </div>

                          <div className="space-y-3">
                            {replayData.analysis.players.map((ps) => {
                              const accColor =
                                ps.accuracy >= 85
                                  ? 'text-cyan-300 border-cyan-400/40 bg-cyan-500/15'
                                  : ps.accuracy >= 70
                                  ? 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15'
                                  : ps.accuracy >= 50
                                  ? 'text-amber-300 border-amber-400/40 bg-amber-500/15'
                                  : 'text-rose-300 border-rose-400/40 bg-rose-500/15';

                              return (
                                <div
                                  key={ps.player_id}
                                  className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {ps.is_bot ? (
                                        <Bot className="w-4 h-4 text-amber-300 shrink-0" />
                                      ) : (
                                        <User className="w-4 h-4 text-cyan-300 shrink-0" />
                                      )}
                                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                                        {ps.display_name}
                                      </span>
                                    </div>
                                    <div className={`px-2.5 py-0.5 rounded-lg border font-mono text-xs font-black ${accColor}`}>
                                      {ps.accuracy.toFixed(1)}% {coachLang === 'th' ? 'แม่นยำ' : 'Accuracy'}
                                    </div>
                                  </div>

                                  {/* Accuracy Bar */}
                                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-amber-300 transition-all duration-500"
                                      style={{ width: `${Math.min(100, Math.max(4, ps.accuracy))}%` }}
                                    />
                                  </div>

                                  {/* Score Efficiency */}
                                  <div className="flex items-center justify-between text-[11px] text-slate-300 bg-black/30 px-2.5 py-1.5 rounded-lg border border-white/5">
                                    <span>
                                      {coachLang === 'th' ? 'แต้มที่ทำได้ / แต้มสูงสุดที่เป็นไปได้:' : 'Actual / Optimal Potential:'}
                                    </span>
                                    <span className="font-mono font-bold text-white">
                                      {ps.total_actual_score} / <span className="text-cyan-300">{ps.total_optimal_score} pts</span>
                                      {ps.total_missed_points > 0 && (
                                        <span className="text-rose-400 ml-1">(-{ps.total_missed_points})</span>
                                      )}
                                    </span>
                                  </div>

                                  {/* 7-Tier Classification Counters */}
                                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1 pt-0.5 text-center">
                                    {(
                                      [
                                        { key: 'BRILLIANT', sym: '!!', color: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30' },
                                        { key: 'BEST', sym: '★', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30' },
                                        { key: 'GREAT', sym: '!', color: 'text-sky-300 bg-sky-500/15 border-sky-400/30' },
                                        { key: 'GOOD', sym: '✓', color: 'text-lime-300 bg-lime-500/15 border-lime-400/30' },
                                        { key: 'INACCURACY', sym: '?!', color: 'text-amber-300 bg-amber-500/15 border-amber-400/30' },
                                        { key: 'MISTAKE', sym: '?', color: 'text-orange-300 bg-orange-500/15 border-orange-400/30' },
                                        { key: 'BLUNDER', sym: '??', color: 'text-rose-300 bg-rose-500/20 border-rose-400/40' },
                                      ] as const
                                    ).map((tier) => {
                                      const count = ps.counts[tier.key] || 0;
                                      return (
                                        <div
                                          key={tier.key}
                                          className={`flex flex-col items-center justify-center py-1 px-1 rounded-lg border text-[10px] font-mono ${tier.color} ${
                                            count === 0 ? 'opacity-35' : ''
                                          }`}
                                          title={tier.key}
                                        >
                                          <span className="font-black text-[10px] leading-tight">{tier.sym}</span>
                                          <span className="font-bold text-[11px] leading-tight mt-0.5">{count}</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Key Missed Opportunities List */}
                        <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2.5 shadow-md">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-rose-400" />
                              <span>
                                {coachLang === 'th'
                                  ? 'จังหวะสำคัญที่พลาดแต้มสูงสุด (Key Missed Plays)'
                                  : 'Key Missed Opportunities'}
                              </span>
                            </span>
                          </div>

                          {replayData.analysis.key_moments.length === 0 ? (
                            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-center text-xs text-emerald-200 font-semibold">
                              {coachLang === 'th'
                                ? '🎉 ยอดเยี่ยมมาก! ไม่พบจังหวะที่พลาดแต้มใหญ่ในแมตช์นี้เลย'
                                : '🎉 Flawless performance! No major missed point opportunities found.'}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {replayData.analysis.key_moments.map((km, idx) => {
                                const vis = getClassificationVisuals(km.classification);
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => {
                                      setCurrentStep(km.step_number);
                                      setIsPlaying(false);
                                      setSidebarView('inspector');
                                      setSelectedAltIndex(0, km.step_number);
                                      setPreviewAiMove(true, km.step_number);
                                    }}
                                    className={`p-3 rounded-xl border ${vis.cardBg} hover:brightness-110 transition-all cursor-pointer space-y-1.5`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black border ${vis.badgeClass}`}>
                                          {vis.symbol} {coachLang === 'th' ? vis.labelTh : vis.labelEn}
                                        </span>
                                        <span className="text-xs font-bold text-white">
                                          #{km.step_number} {km.player_name}
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-mono font-black text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded-md">
                                        +{km.missed_points} pts missed
                                      </span>
                                    </div>

                                    <p className="text-xs text-slate-200 leading-relaxed">
                                      {coachLang === 'th' ? km.coach_tip_th : km.coach_tip_en}
                                    </p>

                                    <div className="flex items-center justify-between pt-1 text-[11px]">
                                      <div className="flex flex-wrap gap-1">
                                        {km.bonuses_hit.map((b, bIdx) => (
                                          <span
                                            key={bIdx}
                                            className="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 text-[10px] font-semibold"
                                          >
                                            {formatBonusTag(b, coachLang)}
                                          </span>
                                        ))}
                                      </div>
                                      <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>{coachLang === 'th' ? 'กดดูบนกระดาน' : 'View on Board'}</span>
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* VIEW B: TURN INSPECTOR & AI COACH */}
                        {/* 2. CURRENT TURN CARD BREAKDOWN + AI COACH */}
                        <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-white/10 shadow-md shrink-0">
                          {currentMove ? (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="flex h-5 px-2 items-center justify-center rounded-md bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 text-[11px] font-mono font-bold shrink-0">
                                    Move #{currentStep}
                                  </span>
                                  <span className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 truncate">
                                    {currentMove.is_bot ? <Bot className="w-4 h-4 text-amber-300 shrink-0" /> : <User className="w-4 h-4 text-cyan-300 shrink-0" />}
                                    <span className="truncate">{currentMove.player_name}</span>
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {currentMove.analysis && (
                                    <span
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black border ${
                                        getClassificationVisuals(currentMove.analysis.classification).badgeClass
                                      }`}
                                    >
                                      {currentMove.analysis.symbol}{' '}
                                      {coachLang === 'th'
                                        ? getClassificationVisuals(currentMove.analysis.classification).labelTh
                                        : getClassificationVisuals(currentMove.analysis.classification).labelEn}
                                    </span>
                                  )}
                                  <span className="text-xs sm:text-sm font-black font-mono text-emerald-400 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 rounded-lg shadow-[0_0_10px_rgba(52,211,153,0.2)]">
                                    +{currentMove.score_earned} pts
                                  </span>
                                </div>
                              </div>

                              {/* Card Effect Event Details if card(s) were used */}
                              {(() => {
                                const cardList = normalizeCardDetails(currentMove.card_details);
                                if (cardList.length === 0) return null;

                                return (
                                  <div className="space-y-1.5">
                                    {cardList.map((cardEvent, cIdx) => {
                                      const cardVis = getCardVisuals(cardEvent.card);
                                      const CardIcon = cardVis.Icon;
                                      const cardUpper = cardEvent.card.toUpperCase();
                                      const isPlayerTargetCard = cardUpper === 'DOUBLE_DAMAGE' || cardUpper === 'SPY_SWAP';
                                      const isTileTargetCard = cardUpper === 'FREEZE_TILE' || cardUpper === 'DESTROY_TILE';

                                      return (
                                        <div
                                          key={cIdx}
                                          className={`p-2.5 rounded-xl border ${cardVis.bg} ${cardVis.border} space-y-1.5 shadow-sm`}
                                        >
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-1.5">
                                              <span className={`flex h-5 w-5 items-center justify-center rounded-lg ${cardVis.badgeBg}`}>
                                                <CardIcon className="w-3.5 h-3.5" />
                                              </span>
                                              <span className={`text-xs font-black uppercase tracking-wider ${cardVis.text}`}>
                                                {cardVis.label}
                                              </span>
                                              {cardEvent.player_id && cardEvent.player_id !== currentMove.player_id && cardEvent.player_name && (
                                                <span className="text-[10px] font-semibold text-slate-400 normal-case">
                                                  (by {cardEvent.player_name})
                                                </span>
                                              )}
                                            </div>
                                            {cardEvent.amount !== undefined && cardEvent.amount > 0 && (
                                              <span className="text-[11px] font-mono font-bold text-emerald-300 bg-emerald-500/25 border border-emerald-400/40 px-2 py-0.5 rounded-md shadow-sm">
                                                +{cardEvent.amount} HP
                                              </span>
                                            )}
                                          </div>

                                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 pt-0.5">
                                            {isPlayerTargetCard && cardEvent.target_player_name && (
                                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-medium">
                                                <Target className="w-3 h-3 text-amber-400" />
                                                <span className="text-slate-400">Target:</span>
                                                <strong className="text-amber-200 font-bold">{cardEvent.target_player_name}</strong>
                                              </div>
                                            )}
                                            {isTileTargetCard && cardEvent.row !== undefined && cardEvent.col !== undefined && (
                                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-mono text-[10px]">
                                                <span className="text-slate-400 font-sans">Cell:</span>
                                                <span className="text-cyan-300 font-bold">({cardEvent.row}, {cardEvent.col})</span>
                                                {cardEvent.destroyed_letter && (
                                                  <span className="text-rose-300 font-bold ml-1">[{cardEvent.destroyed_letter}]</span>
                                                )}
                                              </div>
                                            )}
                                            {cardEvent.description && (
                                              <p className="text-[11px] text-slate-300 w-full italic">
                                                {cardEvent.description}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })()}

                              {/* Words Formed */}
                              {currentMove.words_formed && currentMove.words_formed.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {currentMove.words_formed.map((w, idx) => (
                                    <span
                                      key={idx}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-mono font-bold flex items-center shadow-sm"
                                    >
                                      <span>{w.word}</span>
                                    </span>
                                  ))}
                                </div>
                              ) : !currentMove.card_details || (Array.isArray(currentMove.card_details) && currentMove.card_details.length === 0) ? (
                                <p className="text-xs text-slate-400 italic">
                                  {currentMove.move_type === 'PASS'
                                    ? 'Turn Passed (Scoreless)'
                                    : currentMove.move_type === 'EXCHANGE'
                                    ? 'Exchanged Tiles with Tile Bag'
                                    : 'No words formed'}
                                </p>
                              ) : null}

                              {/* CHESS.COM-STYLE POST-GAME AI COACH EVALUATION BOX */}
                              {currentMove.analysis && (
                                <div
                                  className={`p-3 rounded-xl border ${
                                    getClassificationVisuals(currentMove.analysis.classification).cardBg
                                  } space-y-2 shadow-inner`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                                      <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                      <span>
                                        {coachLang === 'th' ? 'คำแนะนำจาก AI Coach' : 'AI Coach Evaluation'}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-mono font-bold text-slate-300 bg-black/40 px-2 py-0.5 rounded-md border border-white/10">
                                      {coachLang === 'th' ? 'ความแม่นยำ' : 'Accuracy'}: {currentMove.analysis.accuracy}%
                                    </span>
                                  </div>

                                  <p className="text-xs text-slate-100 leading-relaxed font-medium">
                                    {coachLang === 'th'
                                      ? currentMove.analysis.coach_tip_th
                                      : currentMove.analysis.coach_tip_en}
                                  </p>

                                  {/* Bonus Cells Hit Badges */}
                                  {currentMove.analysis.bonuses_hit && currentMove.analysis.bonuses_hit.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {currentMove.analysis.bonuses_hit.map((tag, tIdx) => (
                                        <span
                                          key={tIdx}
                                          className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[10px] font-bold"
                                        >
                                          {formatBonusTag(tag, coachLang)}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {/* Top AI Solver Lines + Preview on Board Button */}
                                  {currentMove.analysis.best_word &&
                                    currentMove.analysis.best_tiles &&
                                    currentMove.analysis.best_tiles.length > 0 && (
                                      <div className="pt-1.5 border-t border-white/10 flex flex-col gap-2">
                                        {currentMove.analysis.alternatives &&
                                          currentMove.analysis.alternatives.length > 1 && (
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                {coachLang === 'th' ? 'ตัวเลือกสูงสุด:' : 'Top Lines:'}
                                              </span>
                                              {currentMove.analysis.alternatives.map((alt, aIdx) => {
                                                const isSelected = previewAiMove && selectedAltIndex === aIdx;
                                                return (
                                                  <button
                                                    key={aIdx}
                                                    type="button"
                                                    onClick={() => {
                                                      setSelectedAltIndex(aIdx);
                                                      setPreviewAiMove(true);
                                                    }}
                                                    className={`px-2 py-0.5 rounded-md text-[10.5px] font-mono font-bold border transition-all cursor-pointer ${
                                                      isSelected
                                                        ? 'bg-cyan-500/30 border-cyan-300 text-white shadow-[0_0_8px_rgba(34,211,238,0.4)]'
                                                        : 'bg-black/40 border-white/10 text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200'
                                                    }`}
                                                  >
                                                    #{aIdx + 1} {alt.word} ({alt.score})
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          )}

                                        {currentMove.analysis.missed_points > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => setPreviewAiMove((prev) => !prev)}
                                            className={`w-full py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                                              previewAiMove
                                                ? 'bg-amber-500/25 border-amber-300/60 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                                                : 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/40 text-cyan-200'
                                            }`}
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>
                                              {previewAiMove
                                                ? coachLang === 'th'
                                                  ? 'กำลังแสดงคำแนะนำ AI บนกระดาน (กดเพื่อดูหมากจริง)'
                                                  : 'Showing AI Move on Board (Click for Actual Move)'
                                                : coachLang === 'th'
                                                ? `ดูตำแหน่งวาง "${activeAiCandidate?.word || currentMove.analysis.best_word}" (${activeAiCandidate?.score || currentMove.analysis.best_score} แต้ม) บนกระดาน`
                                                : `Preview "${activeAiCandidate?.word || currentMove.analysis.best_word}" (${activeAiCandidate?.score || currentMove.analysis.best_score} pts) on Board`}
                                            </span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                </div>
                              )}

                              {/* Player's Rack at this turn */}
                              {(() => {
                                const rackTiles = currentMove.rack_before && currentMove.rack_before.length > 0
                                  ? currentMove.rack_before
                                  : (currentMove.placed_tiles || []);

                                if (rackTiles.length === 0) return null;

                                // Track which tiles were played in this move
                                const placedCounts = new Map<string, number>();
                                let placedBlankCount = 0;
                                if (currentMove.placed_tiles) {
                                  for (const pt of currentMove.placed_tiles) {
                                    if (isBlankLetter(pt.letter) || pt.letter.toUpperCase() === 'BLANK' || pt.value === 0) {
                                      placedBlankCount++;
                                    } else {
                                      const l = pt.letter.toUpperCase();
                                      placedCounts.set(l, (placedCounts.get(l) || 0) + 1);
                                    }
                                  }
                                }
                                const matchedPlaced = new Map<string, number>();
                                let matchedBlankCount = 0;

                                return (
                                  <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                                    <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider text-slate-400">
                                      <span className="text-slate-300 flex items-center gap-1.5">
                                        <span>Player Hand Rack</span>
                                        <span className="text-amber-400/80 font-normal">({rackTiles.length} Tiles)</span>
                                      </span>
                                      <span className="text-[9px] text-cyan-400 font-semibold">
                                        {currentMove.placed_tiles?.length || 0} Played
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {rackTiles.map((t, idx) => {
                                        const isBlank = isBlankLetter(t.letter) || t.letter.toUpperCase() === 'BLANK' || t.value === 0;
                                        let isPlaced = false;
                                        if (isBlank) {
                                          if (matchedBlankCount < placedBlankCount) {
                                            isPlaced = true;
                                            matchedBlankCount++;
                                          }
                                        } else {
                                          const lUpper = t.letter.toUpperCase();
                                          const totalPlaced = placedCounts.get(lUpper) || 0;
                                          const alreadyMatched = matchedPlaced.get(lUpper) || 0;
                                          if (alreadyMatched < totalPlaced) {
                                            isPlaced = true;
                                            matchedPlaced.set(lUpper, alreadyMatched + 1);
                                          }
                                        }

                                        return (
                                          <div
                                            key={idx}
                                            className={`tile-face relative flex flex-col items-center justify-center w-8 h-9 sm:w-9 sm:h-10 rounded-[9px] font-sans select-none transition-all duration-200 ${
                                              isPlaced
                                                ? 'border-2 border-cyan-200 shadow-[0_0_0_2.5px_#22d3ee,0_0_20px_rgba(6,182,212,0.95),0_0_8px_rgba(34,211,238,1),inset_0_1.5px_2px_rgba(255,255,255,0.8)] -translate-y-1 scale-105 z-20 brightness-110'
                                                : 'border border-amber-300/40 opacity-55 hover:opacity-80 scale-95 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]'
                                            }`}
                                            title={
                                              isPlaced
                                                ? `Played in this move: ${isBlank ? 'Wildcard Blank' : t.letter} (${t.value} pts)`
                                                : `Held in rack: ${isBlank ? 'Wildcard Blank' : t.letter} (${t.value} pts)`
                                            }
                                          >
                                            {/* Top Highlight Glint */}
                                            <div
                                              className={`absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent ${
                                                isPlaced ? 'via-cyan-100/90' : 'via-amber-100/70'
                                              } to-transparent pointer-events-none z-10`}
                                            />

                                            {/* Letter / 4-Pointed Wildcard Star */}
                                            {isBlank ? (
                                              <div className="relative z-20 flex items-center justify-center">
                                                <svg
                                                  viewBox="0 0 24 24"
                                                  className="tile-blank-star w-4 h-4 sm:w-5 sm:h-5 text-amber-300"
                                                  fill="currentColor"
                                                  stroke="currentColor"
                                                  strokeWidth="1.5"
                                                  strokeLinejoin="round"
                                                >
                                                  <path d="M12 0L14.4 8.6L23 11L14.4 13.4L12 22L9.6 13.4L1 11L9.6 8.6L12 0Z" />
                                                </svg>
                                              </div>
                                            ) : (
                                              <span
                                                className={`tile-letter tile-letter-orange relative z-20 text-[19px] sm:text-[21px] leading-none font-maple inline-block ${
                                                  t.letter.toUpperCase() === 'W'
                                                    ? 'scale-x-90 -translate-x-[0.5px]'
                                                    : t.letter.toUpperCase() === 'M'
                                                    ? 'scale-x-95'
                                                    : ''
                                                }`}
                                              >
                                                {t.letter}
                                              </span>
                                            )}

                                            {/* Authentic Score Subscript */}
                                            <span className="tile-score-blue absolute bottom-0.5 right-1 z-20 text-[8.5px] sm:text-[9.5px] font-maple leading-none">
                                              {t.value}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          ) : (
                            <div className="flex items-center justify-center py-2 text-xs text-slate-400 font-medium">
                              <span>Initial Empty Board (Turn 0)</span>
                            </div>
                          )}
                        </div>

                        {/* 3. RUNNING SCOREBOARD */}
                        <div className="p-3 rounded-2xl bg-black/40 border border-white/10 shrink-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
                            <span>Standings at Step {currentStep}</span>
                            {currentStep === replayData.moves.length && (
                              <span className="text-[9px] font-extrabold text-amber-300 flex items-center gap-1">
                                <Crown className="w-3 h-3 text-amber-300" />
                                <span>FINAL RESULT</span>
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {replayData.players.map((p) => {
                              const score = currentRunningScores[p.id] ?? 0;
                              const isFinalWinner =
                                currentStep === replayData.moves.length &&
                                (replayData.winner_id === p.id ||
                                  p.is_winner ||
                                  p.score === Math.max(...replayData.players.map((pl) => pl.score)));

                              return (
                                <div
                                  key={p.id}
                                  className={`flex items-center justify-between px-3 py-1.5 rounded-xl text-xs transition-colors ${
                                    isFinalWinner
                                      ? 'bg-amber-500/20 border border-amber-400/40 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                                      : 'bg-white/5 border border-white/5 text-slate-300 shadow-inner'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {isFinalWinner ? (
                                      <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                    ) : p.is_bot ? (
                                      <Bot className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                    ) : (
                                      <User className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                    )}
                                    <span className="truncate text-slate-200 font-medium text-[11px]">
                                      {p.display_name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 ml-1.5 shrink-0 font-mono">
                                    <span className="font-bold text-amber-300 text-xs">
                                      {score} pts
                                    </span>
                                    {isFinalWinner && (
                                      <span className="text-[8px] font-black px-1 py-0.2 rounded bg-amber-400/30 text-amber-200 border border-amber-400/50 uppercase">
                                        WIN
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* 4. SCROLLABLE MOVE HISTORY LOG (CHESS NOTATION STYLE) */}
                        <div className="flex flex-col min-h-0 space-y-1.5 shrink-0">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5 flex items-center justify-between">
                            <span>Turn-by-Turn Notation</span>
                            <span className="text-[9px] text-cyan-400 font-normal">Click step to inspect</span>
                          </div>
                          <div
                            ref={moveLogScrollRef}
                            className="max-h-60 sm:max-h-72 lg:max-h-80 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar"
                          >
                            {/* Turn 0 Item */}
                            <button
                              type="button"
                              onClick={() => { setCurrentStep(0); setIsPlaying(false); }}
                              data-move-step={0}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                                currentStep === 0
                                  ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-bold shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                                  : 'bg-white/[0.03] hover:bg-white/[0.08] text-slate-400'
                              }`}
                            >
                              <span className="font-mono text-[10px] text-slate-500">#0</span>
                              <span className="text-[11px] font-medium">Initial Board State</span>
                              <span className="font-mono text-[10px] text-slate-500">0 pts</span>
                            </button>

                            {replayData.moves.map((move, idx) => {
                              const stepNumber = idx + 1;
                              const isActive = currentStep === stepNumber;
                              const isFinalStep = idx === replayData.moves.length - 1;
                              const moveClassVis = move.analysis
                                ? getClassificationVisuals(move.analysis.classification)
                                : null;

                              const allCards = normalizeCardDetails(move.card_details);
                              const ownCards = allCards.filter((c) => !c.player_id || c.player_id === move.player_id);
                              const reactiveCards = allCards.filter((c) => c.player_id && c.player_id !== move.player_id);

                              let moveSummary: React.ReactNode;
                              if (move.words_formed && move.words_formed.length > 0) {
                                moveSummary = (
                                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                                    <strong className="text-white font-mono font-bold">
                                      {move.words_formed.map((w) => w.word).join(', ')}
                                    </strong>
                                    {ownCards.map((cEvent, cIdx) => {
                                      const cardVis = getCardVisuals(cEvent.card);
                                      const CardIcon = cardVis.Icon;
                                      const cardUpper = cEvent.card.toUpperCase();
                                      const isPlayerTarget = cardUpper === 'DOUBLE_DAMAGE' || cardUpper === 'SPY_SWAP';
                                      const isTileTarget = cardUpper === 'FREEZE_TILE' || cardUpper === 'DESTROY_TILE';

                                      return (
                                        <span
                                          key={cIdx}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${cardVis.bg} ${cardVis.border} ${cardVis.text}`}
                                        >
                                          <CardIcon className="w-2.5 h-2.5" />
                                          <span>{cardVis.label}</span>
                                          {isPlayerTarget && cEvent.target_player_name && (
                                            <span className="font-normal text-slate-300 opacity-90">➔ {cEvent.target_player_name}</span>
                                          )}
                                          {isTileTarget && cEvent.row !== undefined && cEvent.col !== undefined && (
                                            <span className="font-mono text-cyan-300 opacity-90">({cEvent.row},{cEvent.col})</span>
                                          )}
                                          {cardUpper === 'HEAL' && cEvent.amount !== undefined && cEvent.amount > 0 && (
                                            <span className="font-mono text-emerald-300">+{cEvent.amount}</span>
                                          )}
                                        </span>
                                      );
                                    })}
                                  </div>
                                );
                              } else if (ownCards.length > 0) {
                                moveSummary = (
                                  <div className="inline-flex items-center gap-1.5 flex-wrap">
                                    <span className="italic text-slate-400 font-medium">
                                      {move.move_type === 'PASS' ? 'Pass' : move.move_type === 'EXCHANGE' ? 'Exchange' : move.move_type}
                                    </span>
                                    {ownCards.map((cEvent, cIdx) => {
                                      const cardVis = getCardVisuals(cEvent.card);
                                      const CardIcon = cardVis.Icon;
                                      const cardUpper = cEvent.card.toUpperCase();
                                      const isPlayerTarget = cardUpper === 'DOUBLE_DAMAGE' || cardUpper === 'SPY_SWAP';
                                      const isTileTarget = cardUpper === 'FREEZE_TILE' || cardUpper === 'DESTROY_TILE';

                                      return (
                                        <span
                                          key={cIdx}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${cardVis.bg} ${cardVis.border} ${cardVis.text}`}
                                        >
                                          <CardIcon className="w-2.5 h-2.5" />
                                          <span>{cardVis.label}</span>
                                          {isPlayerTarget && cEvent.target_player_name && (
                                            <span className="font-normal text-slate-300 opacity-90">➔ {cEvent.target_player_name}</span>
                                          )}
                                          {isTileTarget && cEvent.row !== undefined && cEvent.col !== undefined && (
                                            <span className="font-mono text-cyan-300 opacity-90">({cEvent.row},{cEvent.col})</span>
                                          )}
                                          {cardUpper === 'HEAL' && cEvent.amount !== undefined && cEvent.amount > 0 && (
                                            <span className="font-mono text-emerald-300">+{cEvent.amount}</span>
                                          )}
                                        </span>
                                      );
                                    })}
                                  </div>
                                );
                              } else {
                                moveSummary = (
                                  <span className="italic text-slate-400 font-medium">
                                    {move.move_type === 'PASS' ? 'Pass' : move.move_type === 'EXCHANGE' ? 'Exchange' : move.move_type}
                                  </span>
                                );
                              }

                              return (
                                <div key={move.move_id || idx} className="space-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => { setCurrentStep(stepNumber); setIsPlaying(false); }}
                                    data-move-step={stepNumber}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                                      isActive
                                        ? 'bg-gradient-to-r from-amber-500/25 to-amber-500/10 border border-amber-400/50 text-amber-200 font-bold shadow-[0_0_15px_rgba(245,158,11,0.25)] ring-1 ring-amber-400/40'
                                        : isFinalStep
                                        ? 'bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 text-amber-200'
                                        : 'bg-white/[0.03] hover:bg-white/[0.08] text-slate-300'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                        #{stepNumber}
                                      </span>
                                      <div className="flex items-center gap-1.5 truncate text-[11px] font-medium text-slate-200">
                                        <span className="shrink-0">{move.player_name}:</span>
                                        {moveSummary}
                                      </div>
                                      {isFinalStep && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[9px] font-black uppercase tracking-wider shrink-0 shadow-[0_0_8px_rgba(245,158,11,0.3)]">
                                          <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-300/30" />
                                          <span>WINNER</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                                      {moveClassVis && (
                                        <span
                                          className={`inline-flex h-4 min-w-[18px] px-1 items-center justify-center rounded text-[9px] font-mono font-black ${moveClassVis.dotBg}`}
                                          title={move.analysis?.coach_tip_th}
                                        >
                                          {moveClassVis.symbol}
                                        </span>
                                      )}
                                      <span className="font-mono text-[11px] font-bold text-emerald-400">
                                        +{move.score_earned}
                                      </span>
                                    </div>
                                  </button>

                                  {reactiveCards.map((cEvent, cIdx) => {
                                    const cardVis = getCardVisuals(cEvent.card);
                                    const CardIcon = cardVis.Icon;
                                    return (
                                      <div
                                        key={cIdx}
                                        className="flex items-center gap-1.5 pl-6 pr-3 py-0.5 text-[10.5px] text-slate-400"
                                      >
                                        <span className="text-slate-500">↳</span>
                                        <span className="font-medium text-slate-300 shrink-0">
                                          {cEvent.player_name || 'Player'}:
                                        </span>
                                        <span
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${cardVis.bg} ${cardVis.border} ${cardVis.text}`}
                                        >
                                          <CardIcon className="w-2.5 h-2.5" />
                                          <span>{cardVis.label}</span>
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}

                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
