/**
 * Préparation de l'aperçu en arrière-plan : quelques secondes après la
 * dernière modification, quand le navigateur est au repos, l'aperçu est
 * construit à l'avance. Elle s'interrompt dès qu'une nouvelle modification
 * arrive ou que la préparation n'est plus permise (aperçu ouvert, onglet
 * caché, génération en cours).
 */

export const PREWARM_DELAY_MS = 2500;
/** Posée pendant une préparation : encore là au démarrage, elle a fait planter l'onglet (photo piégée d'une archive). */
export const PREWARM_GUARD_KEY = 'tacsuite.oi.apercu.preparation-en-cours';

let suspended = false;
let rearm: (() => void) | null = null;

function guard(on: boolean): void {
    try {
        if (on) localStorage.setItem(PREWARM_GUARD_KEY, '1');
        else localStorage.removeItem(PREWARM_GUARD_KEY);
    } catch {
        // Stockage indisponible : la préparation tourne sans coupe-circuit.
    }
}

function guardLeftOver(): boolean {
    try {
        return localStorage.getItem(PREWARM_GUARD_KEY) !== null;
    } catch {
        return false;
    }
}

/** Un aperçu ouvert à la main a abouti : la préparation automatique reprend. */
export function resumePreviewPrewarm(): void {
    if (!suspended) return;
    suspended = false;
    guard(false);
    rearm?.();
}

type Run = (isStale: () => boolean) => Promise<void>;

function whenIdle(task: () => void): void {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(task, { timeout: 2000 });
    else setTimeout(task, 0);
}

/** Branche la préparation ; `subscribe` signale chaque modification. */
export function initPreviewPrewarm(run: Run, canRun: () => boolean, subscribe: (onChange: () => void) => void): void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stamp = 0;
    let running = false;
    suspended = guardLeftOver();
    if (suspended) console.warn("[aperçu] la dernière préparation n'a pas abouti : préparation automatique suspendue jusqu'au prochain aperçu réussi.");

    const arm = (): void => {
        clearTimeout(timer);
        timer = setTimeout(tick, PREWARM_DELAY_MS);
    };
    const tick = (): void => {
        if (suspended) return;
        if (running || !canRun()) {
            arm();
            return;
        }
        whenIdle(() => {
            if (running || !canRun()) {
                arm();
                return;
            }
            if (suspended) return;
            const mine = stamp;
            running = true;
            guard(true);
            run(() => mine !== stamp || !canRun())
                .catch((e: unknown) => console.warn('[aperçu] préparation en arrière-plan interrompue', e))
                .finally(() => {
                    running = false;
                    guard(false);
                });
        });
    };

    rearm = arm;
    subscribe(() => {
        stamp++;
        arm();
    });
    arm();
}
