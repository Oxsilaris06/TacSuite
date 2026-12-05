import { stopDragAutoScroll, updateDragAutoScroll } from '@oi/drag-autoscroll.js';

function rowAfter(container: HTMLElement, y: number): HTMLElement | undefined {
    let best: { offset: number; el?: HTMLElement } = { offset: Number.NEGATIVE_INFINITY };
    for (const el of container.querySelectorAll<HTMLElement>('.time-item:not(.dragging)')) {
        const box = el.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > best.offset) best = { offset, el };
    }
    return best.el;
}

export function wireTimeReorder(container: HTMLElement, persist: () => void): void {
    container.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const handle = (e.target as HTMLElement).closest('.drag-handle');
        const item = handle?.closest<HTMLElement>('.time-item');
        if (!item || !container.contains(item)) return;
        e.preventDefault();
        item.classList.add('dragging');

        const move = (ev: PointerEvent): void => {
            ev.preventDefault();
            updateDragAutoScroll(ev.clientY);
            const after = rowAfter(container, ev.clientY);
            if (after === item.nextElementSibling) return;
            if (after) container.insertBefore(item, after);
            else if (container.lastElementChild !== item) container.appendChild(item);
        };
        const end = (): void => {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', end);
            document.removeEventListener('pointercancel', end);
            stopDragAutoScroll();
            item.classList.remove('dragging');
            persist();
        };
        document.addEventListener('pointermove', move, { passive: false });
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
    });
}
