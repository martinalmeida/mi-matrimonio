// El acompañante lo define el admin al crear la invitación y se guarda en el
// nombre visible: "Cesar Tavera & esposa", "& esposo" o "& familiares".
export const RELATION_LABEL = { esposa: 'esposa', esposo: 'esposo', familia: 'familiares' };
const SUFFIX = /\s*&\s*(esposa|esposo|familia(?:res)?)\s*$/i;
// Nombres antiguos como "Cesar Tavera y sra." se limpian al elegir acompañante.
const LEGACY = /(?:^|\s)y\s+(sra\.?|señora|esposa|esposo|familia(?:res)?)\s*$/i;

export function baseName(name) {
  return String(name || '').replace(SUFFIX, '').trim();
}

export function relationFromName(name) {
  const m = String(name || '').match(SUFFIX);
  if (!m) return '';
  const r = m[1].toLowerCase();
  return r === 'familiares' ? 'familia' : r;
}

export function composeGuestName(name, relation) {
  let base = baseName(name);
  const label = RELATION_LABEL[relation];
  if (label) base = base.replace(LEGACY, '').trim();
  return label ? `${base} & ${label}` : base;
}

export function guestRelation(g) {
  return relationFromName(g?.name) || (RELATION_LABEL[g?.companion_relation] ? g.companion_relation : '');
}

export function guestDisplayName(g) {
  const name = String(g?.name || '').trim();
  const fromName = relationFromName(name);
  const fromColumn = RELATION_LABEL[g?.companion_relation] ? g.companion_relation : '';
  const rel = fromName || fromColumn;
  return RELATION_LABEL[rel] ? composeGuestName(name, rel) : name;
}
