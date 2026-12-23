import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildWallSet, hasWallBetween } from '../game/levelGenerator';
import { soundEngine, triggerHaptic } from '../game/audio';
import { interpolateThemeColor } from '../game/themes';
import type {
  FloatingCallout,
  GridCoord,
  RibbonTheme,
  ZipLevel,
} from '../types/game';

interface ZipBoardProps {
  level: ZipLevel;
  path: GridCoord[];
  onPathChange: (next: GridCoord[]) => void;
  theme: RibbonTheme;
  hintSegment: GridCoord[] | null;
  onClearHint: () => void;
  onFirstMove: () => void;
  onSolve: () => void;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  disabled?: boolean;
}

const CALLOUT_WORDS = ['Nice!', 'Sweet!', 'Smooth!', 'Sharp!', 'Brilliant!', 'Locked in!'];

export const ZipBoard: React.FC<ZipBoardProps> = ({
  level,
  path,
  onPathChange,
  theme,
  hintSegment,
  onClearHint,
  onFirstMove,
  onSolve,
  soundEnabled,
  hapticsEnabled,
  disabled = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const usingTouchRef = useRef(false);
  const activeTouchIdRef = useRef<number | null>(null);
  const lastClientPointRef = useRef<{ x: number; y: number } | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const touchResetTimerRef = useRef<number | null>(null);
  const pathRef = useRef(path);
  pathRef.current = path;
  const startedRef = useRef(false);

  const [poppedDotNum, setPoppedDotNum] = useState<number | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [invalidCell, setInvalidCell] = useState<string | null>(null);
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [dotChainCount, setDotChainCount] = useState(0);
  const lastDotHitTimeRef = useRef(0);
  const solvedEmittedRef = useRef(false);

  useEffect(() => {
    startedRef.current = path.length > 1;
    if (path.length <= 1) {
      solvedEmittedRef.current = false;
      setDotChainCount(0);
    }
  }, [level.id, level.dailyDate, path.length]);

  useEffect(() => {
    setCallouts([]);
    setPoppedDotNum(null);
    setInvalidCell(null);
    setIsShaking(false);
    solvedEmittedRef.current = false;
    startedRef.current = false;
    draggingRef.current = false;
    activeTouchIdRef.current = null;
    lastClientPointRef.current = null;
  }, [level.id, level.dailyDate]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (touchResetTimerRef.current !== null) {
        window.clearTimeout(touchResetTimerRef.current);
      }
    };
  }, []);

  const wallSet = useMemo(() => buildWallSet(level.walls), [level.walls]);

  const waypointMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const wp of level.waypoints) {
      map.set(`${wp.r},${wp.c}`, wp.num);
    }
    return map;
  }, [level.waypoints]);

  const pathIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < path.length; i++) {
      map.set(`${path[i].r},${path[i].c}`, i);
    }
    return map;
  }, [path]);

  // Determine highest connected waypoint in sequence so next expected dot is crystal clear
  const highestDotReached = useMemo(() => {
    let highest = 0;
    for (const p of path) {
      const wp = waypointMap.get(`${p.r},${p.c}`);
      if (wp && wp === highest + 1) highest = wp;
    }
    return highest;
  }, [path, waypointMap]);

  const nextTargetDot = Math.min(level.waypoints.length, highestDotReached + 1);

  const boardSize = 600;
  const padding = 20;
  const innerSize = boardSize - padding * 2;
  const cellSize = innerSize / level.cols;
  const strokeWidth = Math.max(38, Math.min(72, cellSize * 0.78));
  const dotRadius = Math.max(15, Math.min(27, cellSize * 0.285));
  const dotFontSize = Math.max(15, Math.min(26, cellSize * 0.285));

  const cellCenter = useCallback(
    (r: number, c: number) => ({
      x: padding + (c + 0.5) * cellSize,
      y: padding + (r + 0.5) * cellSize,
    }),
    [cellSize]
  );

  const spawnCallout = useCallback(
    (r: number, c: number, text: string, subtext?: string, color = '#F8FAFC') => {
      const id = Date.now() + Math.random();
      const xPct = ((padding + (c + 0.5) * cellSize) / boardSize) * 100;
      const yPct = ((padding + (r + 0.5) * cellSize) / boardSize) * 100;
      setCallouts((prev) => [...prev.slice(-3), { id, text, subtext, xPct, yPct, color }]);
      window.setTimeout(() => {
        setCallouts((prev) => prev.filter((item) => item.id !== id));
      }, 920);
    },
    [cellSize]
  );

  const triggerInvalidFeedback = useCallback(
    (r: number, c: number) => {
      const key = `${r},${c}`;
      setInvalidCell(key);
      // Toggle shake class WITHOUT remounting the SVG (so finger drags never cancel!)
      setIsShaking(false);
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      window.requestAnimationFrame(() => setIsShaking(true));
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
        shakeTimerRef.current = null;
      }, 240);
      if (soundEnabled) soundEngine.playBump();
      triggerHaptic(hapticsEnabled, [18, 24, 18]);
      window.setTimeout(() => {
        setInvalidCell((curr) => (curr === key ? null : curr));
      }, 240);
    },
    [soundEnabled, hapticsEnabled]
  );

  const computeHighestDot = useCallback(
    (cells: GridCoord[]) => {
      let h = 0;
      for (const cell of cells) {
        const wp = waypointMap.get(`${cell.r},${cell.c}`);
        if (wp && wp === h + 1) h = wp;
      }
      return h;
    },
    [waypointMap]
  );

  const checkCompletion = useCallback(
    (cells: GridCoord[]) => {
      if (solvedEmittedRef.current) return;
      if (cells.length !== level.totalCells) return;
      const last = cells[cells.length - 1];
      const lastWp = waypointMap.get(`${last.r},${last.c}`);
      if (lastWp === level.waypoints.length) {
        solvedEmittedRef.current = true;
        draggingRef.current = false;
        onSolve();
      }
    },
    [level.totalCells, level.waypoints.length, waypointMap, onSolve]
  );

  const canStepTo = useCallback(
    (currentPath: GridCoord[], targetR: number, targetC: number): boolean => {
      if (
        targetR < 0 ||
        targetR >= level.rows ||
        targetC < 0 ||
        targetC >= level.cols
      ) {
        return false;
      }
      const head = currentPath[currentPath.length - 1];
      if (!head) return false;
      const dist = Math.abs(head.r - targetR) + Math.abs(head.c - targetC);
      if (dist !== 1) return false;
      if (hasWallBetween(wallSet, head.r, head.c, targetR, targetC)) return false;
      if (currentPath.some((p) => p.r === targetR && p.c === targetC)) return false;

      const targetWp = waypointMap.get(`${targetR},${targetC}`);
      if (targetWp !== undefined) {
        const currHigh = computeHighestDot(currentPath);
        if (targetWp !== currHigh + 1) return false;
        // Final dot can only be entered on the very last cell of the board!
        if (
          targetWp === level.waypoints.length &&
          currentPath.length + 1 !== level.totalCells
        ) {
          return false;
        }
      }
      return true;
    },
    [
      level.rows,
      level.cols,
      level.totalCells,
      level.waypoints.length,
      wallSet,
      waypointMap,
      computeHighestDot,
    ]
  );

  const applyStepToCell = useCallback(
    (targetR: number, targetC: number, isClick = false) => {
      if (disabled || solvedEmittedRef.current) return;
      const current = pathRef.current;
      const targetKey = `${targetR},${targetC}`;
      const existingIdx = current.findIndex(
        (p) => p.r === targetR && p.c === targetC
      );

      // If clicking or dragging back onto an earlier cell in the path, unwind cleanly
      if (existingIdx !== -1) {
        if (existingIdx < current.length - 1) {
          const next = current.slice(0, existingIdx + 1);
          pathRef.current = next;
          onPathChange(next);
          onClearHint();
          if (soundEnabled) soundEngine.playUndo();
          triggerHaptic(hapticsEnabled, 6);
        }
        return;
      }

      const head = current[current.length - 1];
      if (!head) return;

      const dr = targetR - head.r;
      const dc = targetC - head.c;
      const dist = Math.abs(dr) + Math.abs(dc);

      let candidateSteps: GridCoord[] = [];
      if (dist === 1) {
        if (canStepTo(current, targetR, targetC)) {
          candidateSteps = [{ r: targetR, c: targetC }];
        } else if (isClick || hasWallBetween(wallSet, head.r, head.c, targetR, targetC)) {
          triggerInvalidFeedback(targetR, targetC);
          return;
        } else {
          // Wrong dot order check
          const wp = waypointMap.get(targetKey);
          if (wp !== undefined) {
            const currHigh = computeHighestDot(current);
            if (wp === level.waypoints.length && current.length + 1 < level.totalCells) {
              spawnCallout(targetR, targetC, 'Fill all cells first', undefined, '#FBBF24');
            } else if (wp > currHigh + 1) {
              spawnCallout(targetR, targetC, `Find ${currHigh + 1} first`, undefined, '#FDA4AF');
            }
            triggerInvalidFeedback(targetR, targetC);
          }
          return;
        }
      } else if (Math.abs(dr) === 1 && Math.abs(dc) === 1) {
        // Smart corner assist when dragging quickly across diagonal corners!
        const viaA = { r: head.r + dr, c: head.c };
        const viaB = { r: head.r, c: head.c + dc };
        if (canStepTo(current, viaA.r, viaA.c)) {
          const extended = [...current, viaA];
          if (canStepTo(extended, targetR, targetC)) {
            candidateSteps = [viaA, { r: targetR, c: targetC }];
          } else {
            candidateSteps = [viaA];
          }
        } else if (canStepTo(current, viaB.r, viaB.c)) {
          const extended = [...current, viaB];
          if (canStepTo(extended, targetR, targetC)) {
            candidateSteps = [viaB, { r: targetR, c: targetC }];
          } else {
            candidateSteps = [viaB];
          }
        }
      }

      if (candidateSteps.length === 0) return;

      if (!startedRef.current) {
        startedRef.current = true;
        onFirstMove();
      }

      const nextPath = [...current, ...candidateSteps];
      pathRef.current = nextPath;
      onPathChange(nextPath);

      const lastAdded = candidateSteps[candidateSteps.length - 1];
      if (hintSegment && hintSegment.length >= 2) {
        const hintIdx = hintSegment.findIndex(
          (p) => p.r === lastAdded.r && p.c === lastAdded.c
        );
        // Clear hint only when stepping off the hint trail or reaching its end
        if (hintIdx === -1 || hintIdx >= hintSegment.length - 1) {
          onClearHint();
        }
      }
      const hitWp = waypointMap.get(`${lastAdded.r},${lastAdded.c}`);
      const progressRatio = nextPath.length / Math.max(1, level.totalCells);

      if (hitWp !== undefined) {
        setPoppedDotNum(hitWp);
        window.setTimeout(() => setPoppedDotNum(null), 320);
        if (soundEnabled) {
          soundEngine.playDotConnect(hitWp - 1, level.waypoints.length);
        }
        triggerHaptic(hapticsEnabled, [14, 18, 12]);

        const now = Date.now();
        const isFastChain = now - lastDotHitTimeRef.current < 3200;
        lastDotHitTimeRef.current = now;
        const nextChain = isFastChain ? dotChainCount + 1 : 1;
        setDotChainCount(nextChain);

        if (hitWp < level.waypoints.length) {
          const word =
            CALLOUT_WORDS[Math.min(CALLOUT_WORDS.length - 1, hitWp - 2)] ??
            'Nice!';
          const col = interpolateThemeColor(theme, progressRatio);
          spawnCallout(
            lastAdded.r,
            lastAdded.c,
            nextChain >= 3 ? `${nextChain}x ${word}` : word,
            `+${50 * Math.min(4, nextChain)}`,
            col
          );
        }
      } else {
        if (soundEnabled) soundEngine.playStep(progressRatio);
        triggerHaptic(hapticsEnabled, 5);
      }

      checkCompletion(nextPath);
    },
    [
      disabled,
      onPathChange,
      onClearHint,
      onFirstMove,
      canStepTo,
      hintSegment,
      wallSet,
      waypointMap,
      computeHighestDot,
      level.totalCells,
      level.waypoints.length,
      soundEnabled,
      hapticsEnabled,
      theme,
      dotChainCount,
      spawnCallout,
      triggerInvalidFeedback,
      checkCompletion,
    ]
  );

  const getCellFromClientPoint = useCallback(
    (clientX: number, clientY: number, clampToEdge = false): GridCoord | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const x = ((clientX - rect.left) / rect.width) * boardSize;
      const y = ((clientY - rect.top) / rect.height) * boardSize;
      let c = Math.floor((x - padding) / cellSize);
      let r = Math.floor((y - padding) / cellSize);
      if (clampToEdge) {
        c = Math.max(0, Math.min(level.cols - 1, c));
        r = Math.max(0, Math.min(level.rows - 1, r));
      } else if (r < 0 || r >= level.rows || c < 0 || c >= level.cols) {
        return null;
      }
      return { r, c };
    },
    [cellSize, level.rows, level.cols]
  );

  const stepAlongSwipe = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const prev = lastClientPointRef.current;
      lastClientPointRef.current = { x: clientX, y: clientY };

      const rect = svg.getBoundingClientRect();
      const approxCellPx = Math.max(12, (rect.width / boardSize) * cellSize);
      const maxStepPx = approxCellPx * 0.35;

      const samples: { x: number; y: number }[] = [];
      if (prev) {
        const dx = clientX - prev.x;
        const dy = clientY - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist > maxStepPx) {
          const steps = Math.min(24, Math.ceil(dist / maxStepPx));
          for (let i = 1; i <= steps; i++) {
            samples.push({
              x: prev.x + (dx * i) / steps,
              y: prev.y + (dy * i) / steps,
            });
          }
        } else {
          samples.push({ x: clientX, y: clientY });
        }
      } else {
        samples.push({ x: clientX, y: clientY });
      }

      for (const sample of samples) {
        const cell = getCellFromClientPoint(sample.x, sample.y, true);
        if (!cell) continue;
        const head = pathRef.current[pathRef.current.length - 1];
        if (head && head.r === cell.r && head.c === cell.c) continue;
        applyStepToCell(cell.r, cell.c, false);
        if (solvedEmittedRef.current) break;
      }
    },
    [applyStepToCell, cellSize, getCellFromClientPoint]
  );

  const dragHandlersRef = useRef({
    getCellFromClientPoint,
    applyStepToCell,
    stepAlongSwipe,
    disabled,
  });
  dragHandlersRef.current = {
    getCellFromClientPoint,
    applyStepToCell,
    stepAlongSwipe,
    disabled,
  };

  // Native non-passive touch listeners so finger swipes NEVER scroll, zoom, or drop on mobile/in-app browsers
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const onTouchStart = (e: TouchEvent) => {
      const h = dragHandlersRef.current;
      if (h.disabled || solvedEmittedRef.current) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const cell = h.getCellFromClientPoint(touch.clientX, touch.clientY, false);
      if (!cell) return;
      if (e.cancelable) e.preventDefault();
      if (touchResetTimerRef.current !== null) {
        window.clearTimeout(touchResetTimerRef.current);
        touchResetTimerRef.current = null;
      }
      usingTouchRef.current = true;
      activeTouchIdRef.current = touch.identifier;
      draggingRef.current = true;
      lastClientPointRef.current = { x: touch.clientX, y: touch.clientY };
      h.applyStepToCell(cell.r, cell.c, true);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!draggingRef.current || activeTouchIdRef.current === null) return;
      const h = dragHandlersRef.current;
      if (h.disabled || solvedEmittedRef.current) return;
      const touch = findTouch(e.touches, activeTouchIdRef.current);
      if (!touch) return;
      if (e.cancelable) e.preventDefault();
      h.stepAlongSwipe(touch.clientX, touch.clientY);
    };

    const endTouch = (e: TouchEvent) => {
      if (activeTouchIdRef.current === null) return;
      const ended = findTouch(e.changedTouches, activeTouchIdRef.current);
      if (!ended && e.type !== 'touchcancel') return;
      draggingRef.current = false;
      activeTouchIdRef.current = null;
      lastClientPointRef.current = null;
      if (touchResetTimerRef.current !== null) {
        window.clearTimeout(touchResetTimerRef.current);
      }
      // Keep usingTouchRef briefly true so synthetic mouse/pointer events don't double-fire
      touchResetTimerRef.current = window.setTimeout(() => {
        usingTouchRef.current = false;
        touchResetTimerRef.current = null;
      }, 400);
    };

    svg.addEventListener('touchstart', onTouchStart, { passive: false });
    svg.addEventListener('touchmove', onTouchMove, { passive: false });
    svg.addEventListener('touchend', endTouch, { passive: true });
    svg.addEventListener('touchcancel', endTouch, { passive: true });

    return () => {
      svg.removeEventListener('touchstart', onTouchStart);
      svg.removeEventListener('touchmove', onTouchMove);
      svg.removeEventListener('touchend', endTouch);
      svg.removeEventListener('touchcancel', endTouch);
    };
  }, []);

  // Ensure mouse drags release cleanly even if pointer lifts outside the SVG
  useEffect(() => {
    const onWindowUp = () => {
      if (!usingTouchRef.current) {
        draggingRef.current = false;
        lastClientPointRef.current = null;
      }
    };
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch' || usingTouchRef.current) return;
    if (e.button !== 0 || disabled || solvedEmittedRef.current) return;
    const cell = getCellFromClientPoint(e.clientX, e.clientY, false);
    if (!cell) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // safe fallback if capture unavailable
    }
    draggingRef.current = true;
    lastClientPointRef.current = { x: e.clientX, y: e.clientY };
    applyStepToCell(cell.r, cell.c, true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch' || usingTouchRef.current) return;
    if (!draggingRef.current || disabled || solvedEmittedRef.current) return;
    stepAlongSwipe(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') return;
    draggingRef.current = false;
    lastClientPointRef.current = null;
  };

  // Keyboard controls for desktop power players & accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled || solvedEmittedRef.current) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const head = pathRef.current[pathRef.current.length - 1];
      if (!head) return;
      let next: GridCoord | null = null;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        next = { r: head.r - 1, c: head.c };
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        next = { r: head.r + 1, c: head.c };
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        next = { r: head.r, c: head.c - 1 };
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        next = { r: head.r, c: head.c + 1 };
      }
      if (next) {
        e.preventDefault();
        applyStepToCell(next.r, next.c, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyStepToCell, disabled]);

  const headCell = path[path.length - 1];
  const isComplete = path.length === level.totalCells && highestDotReached === level.waypoints.length;

  return (
    <div
      className={`relative w-full max-w-[460px] mx-auto select-none touch-board ${
        isShaking ? 'animate-board-shake' : ''
      }`}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="relative rounded-[22px] bg-[#1a1d24] p-2.5 sm:p-3 shadow-2xl border border-white/[0.06] touch-none"
        style={{
          boxShadow: isComplete
            ? `0 0 42px ${theme.glow}, 0 24px 50px rgba(0,0,0,0.45)`
            : '0 22px 50px rgba(0,0,0,0.45)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${boardSize} ${boardSize}`}
          className="w-full h-auto block touch-none touch-board cursor-pointer"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDragStart={(e) => e.preventDefault()}
          role="application"
          aria-label={`Zip puzzle grid ${level.rows} by ${level.cols}`}
        >
          {/* Base grid cells */}
          <g>
            {Array.from({ length: level.rows }).map((_, r) =>
              Array.from({ length: level.cols }).map((__, c) => {
                const key = `${r},${c}`;
                const x = padding + c * cellSize + 3;
                const y = padding + r * cellSize + 3;
                const size = cellSize - 6;
                const isInvalid = invalidCell === key;
                const isVisited = pathIndexMap.has(key);
                return (
                  <rect
                    key={key}
                    x={x}
                    y={y}
                    width={size}
                    height={size}
                    rx={Math.max(10, cellSize * 0.17)}
                    fill={
                      isInvalid
                        ? '#4c1d2c'
                        : isVisited
                        ? '#232836'
                        : '#20242f'
                    }
                    stroke="rgba(255,255,255,0.035)"
                    strokeWidth={1.5}
                    className="transition-colors duration-150"
                  />
                );
              })
            )}
          </g>

          {/* Glowing gold hint trail & next-step target ring */}
          {hintSegment && hintSegment.length >= 2 && (() => {
            const nextHintCell =
              hintSegment.find(
                (p) => !pathIndexMap.has(`${p.r},${p.c}`)
              ) ?? hintSegment[1];
            const nextPt = nextHintCell
              ? cellCenter(nextHintCell.r, nextHintCell.c)
              : null;
            return (
              <g className="pointer-events-none">
                <polyline
                  points={hintSegment
                    .map((p) => {
                      const pt = cellCenter(p.r, p.c);
                      return `${pt.x},${pt.y}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#F59E0B"
                  strokeOpacity={0.35}
                  strokeWidth={18}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={hintSegment
                    .map((p) => {
                      const pt = cellCenter(p.r, p.c);
                      return `${pt.x},${pt.y}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#FDE047"
                  strokeOpacity={0.95}
                  strokeWidth={8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="10 12"
                />
                {nextPt && (
                  <g>
                    <circle
                      cx={nextPt.x}
                      cy={nextPt.y}
                      r={cellSize * 0.28}
                      fill="#FDE047"
                      fillOpacity={0.18}
                      stroke="#FDE047"
                      strokeWidth={4}
                      className="animate-target-ring"
                    />
                    <circle
                      cx={nextPt.x}
                      cy={nextPt.y}
                      r={7}
                      fill="#FEF08A"
                    />
                  </g>
                )}
              </g>
            );
          })()}

          {/* Continuous arc-length gradient ribbon (matches signature look!) */}
          <g>
            {path.length === 1 && (() => {
              const pt = cellCenter(path[0].r, path[0].c);
              return (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={strokeWidth / 2}
                  fill={theme.stops[0]}
                />
              );
            })()}

            {path.map((cell, i) => {
              if (i === 0) return null;
              const prev = path[i - 1];
              const a = cellCenter(prev.r, prev.c);
              const b = cellCenter(cell.r, cell.c);
              const t1 = (i - 1) / Math.max(1, level.totalCells - 1);
              const t2 = i / Math.max(1, level.totalCells - 1);
              const gradId = `seg-${i}-${theme.id}`;
              return (
                <g key={`seg-${i}`}>
                  <defs>
                    <linearGradient
                      id={gradId}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor={interpolateThemeColor(theme, t1)} />
                      <stop offset="100%" stopColor={interpolateThemeColor(theme, t2)} />
                    </linearGradient>
                  </defs>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={`url(#${gradId})`}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}
          </g>

          {/* Subtle glowing head marker when dragging */}
          {headCell && !isComplete && (() => {
            const pt = cellCenter(headCell.r, headCell.c);
            return (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={strokeWidth * 0.56}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth={3}
              />
            );
          })()}

          {/* Barrier walls for advanced levels */}
          <g>
            {level.walls.map((w, idx) => {
              const isHorizontalWall = w.c1 === w.c2;
              if (isHorizontalWall) {
                const maxR = Math.max(w.r1, w.r2);
                const x1 = padding + w.c1 * cellSize + 4;
                const x2 = padding + (w.c1 + 1) * cellSize - 4;
                const y = padding + maxR * cellSize;
                return (
                  <g key={`wall-${idx}`}>
                    <line
                      x1={x1}
                      y1={y}
                      x2={x2}
                      y2={y}
                      stroke="#07090d"
                      strokeWidth={11}
                      strokeLinecap="round"
                    />
                    <line
                      x1={x1 + 3}
                      y1={y}
                      x2={x2 - 3}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeOpacity={0.32}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  </g>
                );
              }
              const maxC = Math.max(w.c1, w.c2);
              const y1 = padding + w.r1 * cellSize + 4;
              const y2 = padding + (w.r1 + 1) * cellSize - 4;
              const x = padding + maxC * cellSize;
              return (
                <g key={`wall-${idx}`}>
                  <line
                    x1={x}
                    y1={y1}
                    x2={x}
                    y2={y2}
                    stroke="#07090d"
                    strokeWidth={11}
                    strokeLinecap="round"
                  />
                  <line
                    x1={x}
                    y1={y1 + 3}
                    x2={x}
                    y2={y2 - 3}
                    stroke="#e2e8f0"
                    strokeOpacity={0.32}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </g>

          {/* Crisp white circular numbered waypoints */}
          <g>
            {level.waypoints.map((wp) => {
              const pt = cellCenter(wp.r, wp.c);
              const visited = pathIndexMap.has(`${wp.r},${wp.c}`);
              const isNext = !isComplete && wp.num === nextTargetDot;
              const isPopped = poppedDotNum === wp.num;
              return (
                <g
                  key={`wp-${wp.num}`}
                  className={isPopped ? 'animate-dot-pop' : ''}
                >
                  {isNext && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={dotRadius + 5}
                      fill="none"
                      stroke={theme.dotRing}
                      strokeWidth={3.5}
                      className="animate-target-ring"
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y + 1.5}
                    r={dotRadius}
                    fill="rgba(0,0,0,0.28)"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={dotRadius}
                    fill={visited ? '#f8fafc' : '#e8edf5'}
                    stroke={
                      isNext
                        ? theme.dotRing
                        : visited
                        ? 'rgba(255,255,255,0.65)'
                        : 'rgba(15,23,42,0.16)'
                    }
                    strokeWidth={isNext ? 3.5 : 1.5}
                  />
                  <text
                    x={pt.x}
                    y={pt.y + dotFontSize * 0.34}
                    textAnchor="middle"
                    fontSize={dotFontSize}
                    fontWeight={700}
                    fill="#111827"
                    className="pointer-events-none font-display"
                  >
                    {wp.num}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Floating dopamine score & combo callouts */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
          {callouts.map((c) => (
            <div
              key={c.id}
              className="absolute animate-float-callout text-center"
              style={{
                left: `${c.xPct}%`,
                top: `${c.yPct}%`,
              }}
            >
              <div
                className="font-display font-bold text-base sm:text-lg whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                style={{ color: c.color }}
              >
                {c.text}
              </div>
              {c.subtext && (
                <div className="text-xs font-mono font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                  {c.subtext}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
