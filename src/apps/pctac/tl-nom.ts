/**
 * tl-nom.ts — Nom affiché d'un opérateur Tchap : prénom et nom, ou trigramme.
 */
export type TlNomMode = 'nom' | 'trigramme';

const capitalise = (w: string): string => w.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');

function mots(sender: string, displayname: string | null | undefined): string[] {
  let s = (displayname || sender.replace(/^@/, '').split(':')[0] || '').trim();
  s = s.replace(/\s*\[[^\]]*\]\s*$/, '').split('@')[0] ?? '';
  s = s.replace(/-[a-z0-9]+(\.[a-z0-9]+)+$/i, '');
  return s.split(/[\s._]+/).filter(Boolean);
}

export function nomAffiche(sender: string, displayname: string | null | undefined, mode: TlNomMode): string {
  const m = mots(sender, displayname);
  if (m.length === 0) return sender;
  if (mode === 'nom') return m.map(capitalise).join(' ');
  return trigramme(m[m.length - 1] ?? '') || sender;
}

export function trigramme(nom: string): string {
  const l = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/gi, '').toUpperCase();
  const [premier = '', ...reste] = l;
  const cons = reste.filter((c) => !'AEIOUY'.includes(c)).filter((c, i, t) => c !== t[i - 1]);
  if (cons.length >= 2) return premier + cons[0] + cons[cons.length - 1];
  return (premier + cons.join('') + reste.join('')).slice(0, 3);
}
