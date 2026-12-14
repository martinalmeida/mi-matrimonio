import { useEffect, useState } from 'preact/hooks';
import { admin } from '../lib/api.js';
import { photoUrl } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import { RELATION_LABEL, baseName, composeGuestName, guestRelation } from '../lib/guests.js';
import {
  CheckIcon, CopyIcon, EditIcon, EyeIcon, EyeOffIcon, ExternalIcon, ImagesIcon,
  LogOutIcon, MessageIcon, PlusIcon, RefreshIcon, SaveIcon, SearchIcon, TrashIcon, UsersIcon,
  WhatsAppIcon, XIcon,
} from '../components/icons.jsx';

// Dominio público para los enlaces de invitación. Evita que se generen sobre una URL de
// preview o localhost, que cambian con cada despliegue.
const SITE = (import.meta.env.VITE_PUBLIC_URL || location.origin).replace(/\/+$/, '');

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Sin permisos de portapapeles: probamos el método clásico.
  }
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.top = '-1000px';
  t.style.opacity = '0';
  document.body.appendChild(t);
  t.select();
  t.setSelectionRange(0, t.value.length);
  const ok = document.execCommand?.('copy');
  t.remove();
  if (!ok) throw new Error('No se pudo copiar');
}

function useAdminList(action, key) {
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    try {
      const r = await admin(action);
      setRows(r[key] || []);
      setError('');
    } catch (e) {
      setError(e?.message || 'No pudimos cargar la información. Revisa tu conexión.');
    } finally {
      setReady(true);
    }
  };
  useEffect(() => { load(); }, []);
  return { rows, ready, error, load };
}

function LoadError({ error, onRetry }) {
  if (!error) return null;
  return (
    <div class="load-err" role="alert">
      <p class="err">{error}</p>
      <button class="btn ghost sm" type="button" onClick={onRetry}><RefreshIcon size={16} /> Reintentar</button>
    </div>
  );
}

function Login({ onOk }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (value) => {
    if (busy) return;
    setBusy(true);
    try { await admin('login', { pin: value }); onOk(); }
    catch (e) { setErr(e.message); setPin(''); }
    setBusy(false);
  };
  const change = (e) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
    setPin(v);
    setErr('');
    if (v.length === 4) submit(v);
  };

  return (
    <div class="stage">
      <div class="card center narrow">
        <h2>Panel de los novios</h2>
        <p class="muted">Escribe el código de 4 dígitos.</p>
        <input class="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onInput={change} disabled={busy} aria-label="Código de 4 dígitos" autoFocus aria-busy={busy} />
        {err && <p class="err" role="alert">{err}</p>}
      </div>
    </div>
  );
}

// WhatsApp colombiano: en el formulario se escriben solo los 10 dígitos; el 57 se agrega solo.
const onlyDigits = (v) => String(v || '').replace(/\D/g, '');
const waNumber = (v) => {
  const d = onlyDigits(v);
  return d.length === 10 ? `57${d}` : d;
};
const localPhone = (v) => {
  const d = onlyDigits(v);
  return d.length > 10 && d.startsWith('57') ? d.slice(2) : d;
};
const typePhone = (v) => {
  let d = onlyDigits(v);
  if (d.startsWith('57') && d.length > 10) d = d.slice(2);
  return d.slice(0, 10);
};
const prettyPhone = (v) => localPhone(v).replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function Guests() {
  const empty = { name: '', phone: '', relation: '' };
  const { rows, ready, error: loadError, load } = useAdminList('list_guests', 'guests');
  const [f, setF] = useState(empty);
  const [edit, setEdit] = useState(null);
  const [copied, setCopied] = useState(null);
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn, okMsg) => {
    if (busy) return false;
    setBusy(true);
    setNotice('');
    setActionErr('');
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
      return true;
    } catch (e) {
      setActionErr(e?.message || 'No se pudo completar la acción. Revisa tu conexión.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    // Evita guardar "& esposa" sin nombre base (p. ej. si escriben "y sra.").
    if (!baseName(composeGuestName(f.name, f.relation))) return setActionErr('Escribe el nombre del invitado.');
    await act(async () => {
      const name = composeGuestName(f.name, f.relation);
      await admin('save_guest', {
        guest: { name, phone: waNumber(f.phone), companion_relation: f.relation || null, id: edit },
      });
      setF(empty);
      setEdit(null);
      await load();
    }, edit ? 'Invitado actualizado.' : 'Invitado agregado.');
  };
  const url = (g) => `${SITE}/i/${g.token}`;
  const wa = (g) => {
    const t = encodeURIComponent(`Hola ${g.name}, ${E.novios.join(' y ')} te invitan a su boda. Abre tu invitación personal aquí: ${url(g)}`);
    return `https://wa.me/${waNumber(g.phone)}?text=${t}`;
  };
  const copy = async (g) => {
    try {
      await copyText(url(g));
      setCopied(g.id);
      setActionErr('');
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setActionErr('No se pudo copiar el enlace. Usa “Ver” y copia la dirección.');
    }
  };
  const del = (g) => {
    if (confirm(`¿Borrar a ${g.name} y sus fotos?`)) {
      act(async () => { await admin('delete_guest', { id: g.id }); await load(); }, 'Invitado eliminado.');
    }
  };

  const yes = rows.filter((g) => g.status === 'confirmado');
  const withCompanion = yes.filter((g) => guestRelation(g));
  const stats = [
    ['Invitados', rows.length],
    ['Confirmados', yes.length],
    ['Con acompañante', withCompanion.length],
    ['Personas confirmadas', yes.length + withCompanion.length],
    ['Sin responder', rows.filter((g) => g.status === 'pendiente').length],
  ];
  const label = { pendiente: 'Sin responder', confirmado: 'Confirmó', no_asiste: 'No asiste' };

  const query = norm(q);
  const digits = q.replace(/\D/g, '');
  const visible = query
    ? rows.filter((g) => {
        const hay = norm([g.name, RELATION_LABEL[guestRelation(g)], g.phone, prettyPhone(g.phone)].filter(Boolean).join(' '));
        return hay.includes(query) || (digits.length >= 3 && onlyDigits(g.phone).includes(digits));
      })
    : rows;

  return (
    <>
      <div class="stats" aria-busy={!ready}>{stats.map(([k, v]) => <div class="stat" key={k}><b>{v}</b>{k}</div>)}</div>

      <form class="card form" onSubmit={save}>
        <div><label for="g-name">Nombre</label><input id="g-name" value={f.name} maxLength={120} onInput={(e) => setF({ ...f, name: e.target.value })} placeholder="Familia Gómez" required disabled={busy} /></div>
        <div><label for="g-phone">WhatsApp</label><input id="g-phone" value={localPhone(f.phone)} inputMode="tel" autoComplete="tel-national" pattern="[0-9]{10}" title="10 dígitos, sin el 57" onInput={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="300 123 4567" disabled={busy} /></div>
        <div>
          <label for="g-relation">La invitación es para</label>
          <select id="g-relation" value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })} disabled={busy}>
            <option value="">Solo/a</option>
            <option value="esposa">Con esposa</option>
            <option value="esposo">Con esposo</option>
            <option value="familia">Con familia (hijos)</option>
          </select>
        </div>
        <div class="acts">
          <button class="btn" type="submit" disabled={busy}>{edit ? <SaveIcon size={16} /> : <PlusIcon size={16} />}{busy ? 'Guardando…' : edit ? 'Guardar' : 'Agregar'}</button>
          {edit && <button class="btn ghost" type="button" disabled={busy} onClick={() => { setEdit(null); setF(empty); }}><XIcon size={16} />Cancelar</button>}
        </div>
      </form>

      <p class="muted small-t">Los enlaces de invitación apuntan a {SITE}.</p>

      {notice && <p class="ok small-t" role="status">{notice}</p>}
      {actionErr && <p class="err small-t" role="alert">{actionErr}</p>}

      <div class="search">
        <SearchIcon size={18} />
        <input
          type="search"
          value={q}
          onInput={(e) => setQ(e.target.value)}
          placeholder="Buscar por nombre, acompañante o teléfono"
          aria-label="Buscar invitados"
        />
        {q && <button type="button" class="search-clear" onClick={() => setQ('')} aria-label="Limpiar búsqueda"><XIcon size={15} /></button>}
      </div>
      {ready && rows.length > 0 && (
        <p class="search-meta muted small-t" aria-live="polite">
          {query ? `${visible.length} de ${rows.length} invitados` : `${rows.length} invitados en total`}
        </p>
      )}

      {!ready && <p class="empty">Cargando invitados…</p>}
      {ready && loadError && <LoadError error={loadError} onRetry={load} />}
      {ready && !loadError && rows.length === 0 && <p class="empty">Agrega tu primer invitado para generar su invitación.</p>}
      {ready && !loadError && rows.length > 0 && visible.length === 0 && <p class="empty">No encontramos invitados con “{q.trim()}”.</p>}

      {visible.map((g) => (
        <div class="row" key={g.id}>
          <div class="row-main">
            <strong>{g.name}</strong> <span class={'badge ' + g.status}>{label[g.status]}</span>
            <div class="muted small-t">
              {guestRelation(g) ? `Con ${RELATION_LABEL[guestRelation(g)]}` : 'Invitación individual'}
              {g.phone ? ` · ${prettyPhone(g.phone)}` : ''}
            </div>
          </div>
          <div class="acts">
            {g.phone && <a class="btn sm" href={wa(g)} target="_blank" rel="noopener"><WhatsAppIcon size={16} />WhatsApp</a>}
            <button type="button" class="btn ghost sm" onClick={() => copy(g)} disabled={busy}>
              {copied === g.id ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
              {copied === g.id ? 'Copiado' : 'Copiar enlace'}
            </button>
            <a class="btn ghost sm" href={url(g)} target="_blank" rel="noopener"><ExternalIcon size={16} />Ver</a>
            <button type="button" class="btn ghost sm" disabled={busy} onClick={() => { setEdit(g.id); setF({ name: baseName(g.name), phone: localPhone(g.phone), relation: guestRelation(g) }); scrollTo(0, 0); }}><EditIcon size={16} />Editar</button>
            <button type="button" class="btn danger sm" disabled={busy} onClick={() => del(g)}><TrashIcon size={16} />Borrar</button>
          </div>
        </div>
      ))}
    </>
  );
}

function Photos() {
  const { rows, ready, error: loadError, load } = useAdminList('list_photos', 'photos');
  const [notice, setNotice] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn, okMsg) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setActionErr('');
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
    } catch (e) {
      setActionErr(e?.message || 'No se pudo completar la acción. Revisa tu conexión.');
    } finally {
      setBusy(false);
    }
  };
  const toggle = (p) => act(async () => {
    await admin('toggle_photo', { id: p.id, hidden: !p.hidden });
    await load();
  }, p.hidden ? 'La foto vuelve a ser visible.' : 'La foto quedó oculta para los invitados.');
  const del = (p) => {
    if (confirm('¿Borrar esta foto para siempre?')) {
      act(async () => { await admin('delete_photo', { id: p.id }); await load(); }, 'Foto eliminada.');
    }
  };

  return (
    <>
      {!ready && <p class="empty">Cargando fotos…</p>}
      {ready && loadError && <LoadError error={loadError} onRetry={load} />}
      {ready && !loadError && rows.length === 0 && <p class="empty">Todavía no hay fotos.</p>}
      {ready && rows.length > 0 && <p class="search-meta muted small-t">{rows.length} {rows.length === 1 ? 'foto' : 'fotos'}</p>}
      {notice && <p class="ok small-t" role="status">{notice}</p>}
      {actionErr && <p class="err small-t" role="alert">{actionErr}</p>}
      <div class="thumbs">
        {rows.map((p) => (
          <div class={'t' + (p.hidden ? ' off' : '')} key={p.id}>
            <img src={photoUrl(p.path)} alt={`Foto de ${p.author}`} loading="lazy" decoding="async" />
            <span class="small-t">{p.author}{p.hidden ? ' · Oculta' : ''}</span>
            <div class="acts">
              <button type="button" class="btn ghost sm" disabled={busy} onClick={() => toggle(p)}>{p.hidden ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}{p.hidden ? 'Mostrar' : 'Ocultar'}</button>
              <button type="button" class="btn danger sm" disabled={busy} onClick={() => del(p)}><TrashIcon size={16} />Borrar</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Msgs() {
  const { rows, ready, error: loadError, load } = useAdminList('list_messages', 'messages');
  const [notice, setNotice] = useState('');
  const [actionErr, setActionErr] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn, okMsg) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setActionErr('');
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
    } catch (e) {
      setActionErr(e?.message || 'No se pudo completar la acción. Revisa tu conexión.');
    } finally {
      setBusy(false);
    }
  };
  const toggle = (m) => act(async () => {
    await admin('toggle_message', { id: m.id, hidden: !m.hidden });
    await load();
  }, m.hidden ? 'El mensaje vuelve a ser visible.' : 'El mensaje quedó oculto para los invitados.');
  const del = (m) => {
    if (confirm('¿Borrar este mensaje?')) {
      act(async () => { await admin('delete_message', { id: m.id }); await load(); }, 'Mensaje eliminado.');
    }
  };

  return (
    <>
      {!ready && <p class="empty">Cargando mensajes…</p>}
      {ready && loadError && <LoadError error={loadError} onRetry={load} />}
      {ready && !loadError && rows.length === 0 && <p class="empty">Todavía no hay mensajes.</p>}
      {ready && rows.length > 0 && <p class="search-meta muted small-t">{rows.length} {rows.length === 1 ? 'mensaje' : 'mensajes'}</p>}
      {notice && <p class="ok small-t" role="status">{notice}</p>}
      {actionErr && <p class="err small-t" role="alert">{actionErr}</p>}
      {rows.map((m) => (
        <div class={'row' + (m.hidden ? ' off' : '')} key={m.id}>
          <div class="row-main"><strong>{m.author}</strong>{m.hidden && <span class="badge"> Oculto</span>}<p>{m.body}</p></div>
          <div class="acts">
            <button type="button" class="btn ghost sm" disabled={busy} onClick={() => toggle(m)}>{m.hidden ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}{m.hidden ? 'Mostrar' : 'Ocultar'}</button>
            <button type="button" class="btn danger sm" disabled={busy} onClick={() => del(m)}><TrashIcon size={16} />Borrar</button>
          </div>
        </div>
      ))}
    </>
  );
}

const TABS = [
  ['g', 'Invitados', UsersIcon],
  ['p', 'Fotos', ImagesIcon],
  ['m', 'Mensajes', MessageIcon],
];

export default function Admin() {
  const [ok, setOk] = useState(null);
  const [tab, setTab] = useState('g');
  useEffect(() => { admin('me').then(() => setOk(true)).catch(() => setOk(false)); }, []);
  if (ok === null) return <div class="stage"><p class="muted">Cargando…</p></div>;
  if (!ok) return <Login onOk={() => setOk(true)} />;
  const out = () => { admin('logout').catch(() => {}).finally(() => setOk(false)); };

  return (
    <div class="wrap adm">
      <div class="row nob adm-head">
        <h2>{E.novios.join(' y ')}</h2>
        <button class="btn ghost sm" type="button" onClick={out}><LogOutIcon size={16} />Salir</button>
      </div>
      <div class="tabs" role="tablist" aria-label="Secciones del panel">
        {TABS.map(([k, t, Icon]) => (
          <button
            key={k}
            id={`tab-${k}`}
            type="button"
            role="tab"
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            class={tab === k ? 'on' : ''}
            onClick={() => setTab(k)}
          >
            <Icon size={16} />{t}
          </button>
        ))}
      </div>
      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'g' ? <Guests /> : tab === 'p' ? <Photos /> : <Msgs />}
      </div>
    </div>
  );
}
