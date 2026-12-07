// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initPreviewPrewarm, PREWARM_DELAY_MS } from '../../../../src/apps/oi/pdf/preview-prewarm.js';

describe("préparation de l'aperçu au repos", () => {
    let notify: () => void = () => {};
    const subscribe = (cb: () => void): void => { notify = cb; };
    beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', undefined); });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('lancée une fois après la dernière modification, pas pendant la saisie', async () => {
        const run = vi.fn(async () => {});
        initPreviewPrewarm(run, () => true, subscribe);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(run).toHaveBeenCalledTimes(1);
        for (let i = 0; i < 5; i++) { notify(); await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS / 2); }
        expect(run).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(run).toHaveBeenCalledTimes(2);
    });

    it('jamais pendant que l\'aperçu est ouvert ; reprise ensuite', async () => {
        let permis = false;
        const run = vi.fn(async () => {});
        initPreviewPrewarm(run, () => permis, subscribe);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS * 3);
        expect(run).not.toHaveBeenCalled();
        permis = true;
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it('une modification pendant la préparation la rend périmée', async () => {
        let perime: (() => boolean) | null = null;
        initPreviewPrewarm(async (isStale) => { perime = isStale; await new Promise(() => {}); }, () => true, subscribe);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(perime!()).toBe(false);
        notify();
        expect(perime!()).toBe(true);
    });
});

describe('coupe-circuit : une préparation qui a fait planter l\'onglet ne se relance pas seule', () => {
    const subscribe = (): void => {};
    beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', undefined); localStorage.clear(); });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

    it('marque restée d\'un chargement précédent : aucune préparation, jusqu\'à un aperçu réussi', async () => {
        const mod = await import('../../../../src/apps/oi/pdf/preview-prewarm.js');
        localStorage.setItem(mod.PREWARM_GUARD_KEY, '1');
        const run = vi.fn(async () => {});
        mod.initPreviewPrewarm(run, () => true, subscribe);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS * 3);
        expect(run).not.toHaveBeenCalled();
        mod.resumePreviewPrewarm();
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(run).toHaveBeenCalledTimes(1);
    });

    it('marque posée pendant la préparation, retirée à la fin', async () => {
        const mod = await import('../../../../src/apps/oi/pdf/preview-prewarm.js');
        let pendant: string | null = null;
        mod.initPreviewPrewarm(async () => { pendant = localStorage.getItem(mod.PREWARM_GUARD_KEY); }, () => true, subscribe);
        await vi.advanceTimersByTimeAsync(PREWARM_DELAY_MS + 10);
        expect(pendant).toBe('1');
        expect(localStorage.getItem(mod.PREWARM_GUARD_KEY)).toBeNull();
    });
});
