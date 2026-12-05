const EDGE_PX = 80;
const MAX_STEP_PX = 18;

export function autoScrollStep(clientY: number, viewportHeight: number): number {
    if (clientY < EDGE_PX) return -Math.ceil(MAX_STEP_PX * (EDGE_PX - Math.max(clientY, 0)) / EDGE_PX);
    const fromBottom = viewportHeight - clientY;
    if (fromBottom < EDGE_PX) return Math.ceil(MAX_STEP_PX * (EDGE_PX - Math.max(fromBottom, 0)) / EDGE_PX);
    return 0;
}

let pointerY: number | null = null;
let frame = 0;

function tick(): void {
    if (pointerY === null) { frame = 0; return; }
    const dy = autoScrollStep(pointerY, window.innerHeight);
    if (dy !== 0) window.scrollBy({ top: dy, behavior: 'instant' });
    frame = requestAnimationFrame(tick);
}

export function updateDragAutoScroll(clientY: number): void {
    pointerY = clientY;
    if (!frame) frame = requestAnimationFrame(tick);
}

export function stopDragAutoScroll(): void {
    pointerY = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
}
