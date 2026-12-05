export interface PickerMember { trigramme: string; cellule?: string | undefined; fonction?: string | undefined }
export interface PickerGroup<T extends PickerMember> { label: string; members: T[] }

const FONCTION_ORDER = ['Chef inter', 'Chef dispo', 'Chef Oscar', 'Chef de bord', 'Conducteur', 'DE', 'Cyno', 'Inter', 'Effrac', 'AO'];
const CELL_TYPES = ['India', 'AO', 'Effrac'];
const NO_CELL = 'Sans cellule';

function normalizeCell(cellule: string | undefined): string {
    const c = (cellule ?? '').trim();
    if (!c || c === 'Sans') return NO_CELL;
    const m = /^(India|AO)\s*(\d+)$/i.exec(c);
    return m ? `${CELL_TYPES.find(t => t.toLowerCase() === m[1]!.toLowerCase())} ${m[2]}` : c;
}

function cellKey(label: string): [number, string, number] {
    if (label === NO_CELL) return [CELL_TYPES.length + 1, '', 0];
    const type = CELL_TYPES.findIndex(t => label === t || label.startsWith(t + ' '));
    const num = Number(/(\d+)$/.exec(label)?.[1] ?? 0);
    return type >= 0 ? [type, '', num] : [CELL_TYPES.length, label.toLowerCase(), num];
}

function fonctionRank(fonction: string | undefined): number {
    const ranks = (fonction ?? '').split(',').map(f => FONCTION_ORDER.indexOf(f.trim())).filter(r => r >= 0);
    return ranks.length ? Math.min(...ranks) : FONCTION_ORDER.length;
}

export function groupMembersForPicker<T extends PickerMember>(members: readonly T[]): PickerGroup<T>[] {
    const groups = new Map<string, T[]>();
    for (const m of members) {
        const label = normalizeCell(m.cellule);
        groups.set(label, [...(groups.get(label) ?? []), m]);
    }
    const cmpCell = (a: string, b: string): number => {
        const [ta, na, xa] = cellKey(a);
        const [tb, nb, xb] = cellKey(b);
        return ta - tb || na.localeCompare(nb, 'fr') || xa - xb;
    };
    return [...groups.keys()].sort(cmpCell).map(label => ({
        label,
        members: [...(groups.get(label) ?? [])].sort((a, b) =>
            fonctionRank(a.fonction) - fonctionRank(b.fonction) || a.trigramme.localeCompare(b.trigramme, 'fr')),
    }));
}
