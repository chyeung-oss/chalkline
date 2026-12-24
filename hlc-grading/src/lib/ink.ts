export const INK_WIDTH = 720;
export const INK_HEIGHT = 360;

export type InkPoint = { x: number; y: number };
export type InkClient = { clientX: number; clientY: number };
export type InkRect = { left: number; top: number; width: number; height: number };

export function inkPoint(clientX: number, clientY: number, rect: InkRect): InkPoint | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = ((clientX - rect.left) / rect.width) * INK_WIDTH;
  const y = ((clientY - rect.top) / rect.height) * INK_HEIGHT;
  if (x < 0 || y < 0 || x > INK_WIDTH || y > INK_HEIGHT) return null;
  return { x, y };
}

export function coalescedClients(event: InkClient & { getCoalescedEvents?: () => InkClient[] }): InkClient[] {
  const events = event.getCoalescedEvents?.();
  return events && events.length ? events : [event];
}

export function predictedClients(event: { getPredictedEvents?: () => InkClient[] }): InkClient[] {
  return event.getPredictedEvents?.() ?? [];
}

export function inkPoints(clients: InkClient[], rect: InkRect): InkPoint[] {
  const points: InkPoint[] = [];
  for (const client of clients) {
    const point = inkPoint(client.clientX, client.clientY, rect);
    if (!point) break;
    points.push(point);
  }
  return points;
}
