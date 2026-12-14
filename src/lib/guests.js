// El acompañante lo define el admin al crear la invitación y se guarda en el
// nombre visible: "Cesar Tavera & Sra" o "Familia Gómez & Familia".
export const RELATION_LABEL = { esposa: 'Sra', familia: 'Familia' };
// "sra", "esposa" y "esposo" son equivalentes: los invitados antiguos con
// "& esposo" se muestran y editan como "& Sra". "familiares" es el texto
// antiguo de "familia".
const RELATION_ALIAS = { sra: 'esposa', esposo: 'esposa', familiares: 'familia' };
const SUFFIX = /\s*&\s*(sra|esposa|esposo|familia(?:res)?)\s*$/i;
// Nombres antiguos como "Cesar Tavera y sra." se limpian al elegir acompañante.
const LEGACY = /(?:^|\s)y\s+(sra\.?|señora|esposa|esposo|familia(?:res)?)\s*$/i;

export function baseName(name) {
  return String(name || '').replace(SUFFIX, '').trim();
}

export function relationFromName(name) {
  const m = String(name || '').match(SUFFIX);
  if (!m) return '';
  const r = m[1].toLowerCase();
  return RELATION_ALIAS[r] || r;
}

export function composeGuestName(name, relation) {
  let base = baseName(name);
  const label = RELATION_LABEL[relation];
  if (label) base = base.replace(LEGACY, '').trim();
  return label ? `${base} & ${label}` : base;
}

export function guestRelation(g) {
  const stored = String(g?.companion_relation || '').toLowerCase();
  const fromColumn = RELATION_ALIAS[stored] || stored;
  const rel = relationFromName(g?.name) || fromColumn;
  return RELATION_LABEL[rel] ? rel : '';
}

export function guestDisplayName(g) {
  const name = String(g?.name || '').trim();
  const rel = guestRelation(g);
  return RELATION_LABEL[rel] ? composeGuestName(name, rel) : name;
}
