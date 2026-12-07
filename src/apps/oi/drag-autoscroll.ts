const EDGE_PX = 80;
const MAX_STEP_PX = 18;

export function autoScrollStep(clientY: number, viewportHeight: number): number {
    if (clientY < EDGE_PX) return -Math.ceil(MAX_STEP_PX * (EDGE_PX - Math.max(clientY, 0)) / EDGE_PX);
    const fromBottom = viewportHeight - clientY;
    if (fromBottom < EDGE_PX) return Math.ceil(MAX_STEP_PX * (EDGE_PX - Math.max(fromBottom, 0)) / EDGE_PX);
    return 0;
}

/** Vrai si le pointeur survole une colonne fixe de PATRACDVR (grand écran) : la page ne doit pas défiler sous elle. */
export function pointerOverFixedColumn(clientX: number, clientY: number): boolean {
    const column = document.elementFromPoint?.(clientX, clientY)?.closest<HTMLElement>('.patrac-side, .patrac-actions');
    return !!column && getComputedStyle(column).position === 'fixed';
}

let pointerY: number | null = null;
let pointerX: number | null = null;
let frame = 0;

function tick(): void {
    if (pointerY === null) { frame = 0; return; }
    const dy = pointerX !== null && pointerOverFixedColumn(pointerX, pointerY) ? 0 : autoScrollStep(pointerY, window.innerHeight);
    if (dy !== 0) window.scrollBy({ top: dy, behavior: 'instant' });
    frame = requestAnimationFrame(tick);
}

export function updateDragAutoScroll(clientY: number, clientX?: number): void {
    pointerY = clientY;
    pointerX = clientX ?? null;
    if (!frame) frame = requestAnimationFrame(tick);
}

export function stopDragAutoScroll(): void {
    pointerY = null;
    pointerX = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
}
