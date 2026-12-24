import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { INK_HEIGHT, INK_WIDTH, coalescedClients, inkPoints, predictedClients, type InkPoint } from "@/lib/ink";
import { pushInkHistory, undoInkHistory } from "@/lib/ink-history";

function prepare(ctx: CanvasRenderingContext2D) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#17343a";
  ctx.lineWidth = 2.5;
}

function drawSegment(ctx: CanvasRenderingContext2D, from: InkPoint, to: InkPoint): InkPoint {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(from.x, from.y, mid.x, mid.y);
  ctx.stroke();
  return mid;
}

function paintBlank(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#fffef9";
  ctx.fillRect(0, 0, INK_WIDTH, INK_HEIGHT);
}

function boardContext(board: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  try {
    return board?.getContext("2d") ?? null;
  } catch {
    return null;
  }
}

function snapshot(board: HTMLCanvasElement | null): string {
  try {
    return board?.toDataURL("image/png") ?? "";
  } catch {
    return "";
  }
}

export function WritingPad({ ink, disabled, onInk }: { ink: string; disabled: boolean; onInk: (value: string) => void }) {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<InkPoint | null>(null);
  const loaded = useRef<string | null>(null);
  const historyRef = useRef<string[]>([ink]);
  const [history, setHistory] = useState<string[]>([ink]);

  function remember(nextHistory: string[]) {
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }

  function paint(nextInk: string) {
    const board = boardRef.current;
    const ctx = boardContext(board);
    if (!board || !ctx) return;
    paintBlank(ctx);
    loaded.current = nextInk;
    if (!nextInk) return;
    const image = new Image();
    image.onload = () => ctx.drawImage(image, 0, 0, INK_WIDTH, INK_HEIGHT);
    image.src = nextInk;
  }

  useEffect(() => {
    if (loaded.current === ink) return;
    paint(ink);
    remember([ink]);
  }, [ink]);

  function rect() {
    return boardRef.current?.getBoundingClientRect() ?? null;
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || event.button !== 0) return;
    const box = rect();
    const point = box ? inkPoints([event.nativeEvent], box)[0] : null;
    if (!point) return;
    event.preventDefault();
    drawing.current = true;
    last.current = point;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return;
    const box = rect();
    const board = boardContext(boardRef.current);
    const live = liveRef.current;
    const liveCtx = boardContext(live);
    if (!box || !board || !live || !liveCtx || !last.current) return;
    event.preventDefault();
    prepare(board);
    prepare(liveCtx);
    const committed = inkPoints(coalescedClients(event.nativeEvent), box);
    let from = last.current;
    if (!committed.length) {
      drawing.current = false;
      last.current = null;
      liveCtx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT);
      return;
    }
    for (const point of committed) from = drawSegment(board, from, point);
    last.current = from;
    liveCtx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT);
    let predictFrom = from;
    for (const point of inkPoints(predictedClients(event.nativeEvent), box)) {
      predictFrom = drawSegment(liveCtx, predictFrom, point);
    }
  }

  function finish(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    boardContext(liveRef.current)?.clearRect(0, 0, INK_WIDTH, INK_HEIGHT);
    const url = snapshot(boardRef.current);
    loaded.current = url;
    remember(pushInkHistory(historyRef.current, url));
    onInk(url);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function undo() {
    if (disabled) return;
    const next = undoInkHistory(historyRef.current);
    remember(next.history);
    paint(next.ink);
    onInk(next.ink);
  }

  function erase() {
    if (disabled) return;
    paint("");
    remember(pushInkHistory(historyRef.current, ""));
    onInk("");
  }

  return (
    <div className="space-y-2">
      <div className="relative w-full max-w-[720px] overflow-hidden rounded-md border bg-card" style={{ aspectRatio: `${INK_WIDTH} / ${INK_HEIGHT}` }}>
        <canvas ref={boardRef} width={INK_WIDTH} height={INK_HEIGHT} className="absolute inset-0 h-full w-full" aria-label="Writing area" />
        <canvas
          ref={liveRef}
          width={INK_WIDTH}
          height={INK_HEIGHT}
          className="absolute inset-0 h-full w-full touch-none"
          style={{ touchAction: "none" }}
          aria-label="Write the answer here"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled || history.length <= 1} onClick={undo}>Undo</Button>
        <Button type="button" variant="outline" className="min-h-11" disabled={disabled} onClick={erase}>Erase</Button>
      </div>
    </div>
  );
}
