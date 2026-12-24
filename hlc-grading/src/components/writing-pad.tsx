import { useEffect, useRef } from "react";
import { INK_HEIGHT, INK_WIDTH, coalescedClients, inkPoints, predictedClients, type InkPoint } from "@/lib/ink";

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

export function WritingPad({ ink, disabled, onInk }: { ink: string; disabled: boolean; onInk: (value: string) => void }) {
  const boardRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<InkPoint | null>(null);
  const loaded = useRef<string | null>(null);

  useEffect(() => {
    const board = boardRef.current;
    const ctx = board?.getContext("2d");
    if (!board || !ctx || loaded.current === ink) return;
    loaded.current = ink;
    ctx.fillStyle = "#fffef9";
    ctx.fillRect(0, 0, INK_WIDTH, INK_HEIGHT);
    if (!ink) return;
    const image = new Image();
    image.onload = () => ctx.drawImage(image, 0, 0, INK_WIDTH, INK_HEIGHT);
    image.src = ink;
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
    const board = boardRef.current?.getContext("2d");
    const live = liveRef.current;
    const liveCtx = live?.getContext("2d");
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
    liveRef.current?.getContext("2d")?.clearRect(0, 0, INK_WIDTH, INK_HEIGHT);
    const url = boardRef.current?.toDataURL("image/png") ?? "";
    loaded.current = url;
    onInk(url);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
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
  );
}
