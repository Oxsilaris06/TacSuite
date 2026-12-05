import { describe, expect, it, vi } from 'vitest';
import { wireTimeReorder } from '@oi/time-reorder.js';

function row(id: string, top: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'time-item';
    el.id = id;
    el.innerHTML = '<span class="drag-handle"></span>';
    el.getBoundingClientRect = () => ({ top, height: 40, bottom: top + 40, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) });
    return el;
}

function pointer(type: string, target: EventTarget, clientY: number): void {
    const ev = new MouseEvent(type, { bubbles: true, clientY, button: 0 });
    Object.defineProperty(ev, 'pointerId', { value: 1 });
    target.dispatchEvent(ev);
}

describe('wireTimeReorder', () => {
    it('déplace une ligne par sa poignée et persiste au lâcher', () => {
        const c = document.createElement('div');
        const [a, b, d] = [row('a', 0), row('b', 50), row('d', 100)];
        c.append(a, b, d);
        document.body.append(c);
        const persist = vi.fn();
        wireTimeReorder(c, persist);
        const h = a.querySelector('.drag-handle') as HTMLElement;
        pointer('pointerdown', h, 10);
        pointer('pointermove', document, 140);
        expect([...c.children].map(e => e.id)).toEqual(['b', 'd', 'a']);
        expect(persist).not.toHaveBeenCalled();
        pointer('pointerup', document, 140);
        expect(persist).toHaveBeenCalledOnce();
        expect(a.classList.contains('dragging')).toBe(false);
    });
    it('ignore un appui hors poignée', () => {
        const c = document.createElement('div');
        const [a, b] = [row('a', 0), row('b', 50)];
        c.append(a, b);
        wireTimeReorder(c, vi.fn());
        pointer('pointerdown', a, 10);
        pointer('pointermove', document, 140);
        expect([...c.children].map(e => e.id)).toEqual(['a', 'b']);
    });
});
