import { useEffect, useState } from 'preact/hooks';
import { admin } from '../lib/api.js';
import { photoUrl } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import {
  CheckIcon, CopyIcon, EditIcon, EyeIcon, EyeOffIcon, ExternalIcon, ImagesIcon,
  LogOutIcon, MessageIcon, PlusIcon, SaveIcon, SearchIcon, TrashIcon, UsersIcon,
  WhatsAppIcon, XIcon,
} from '../components/icons.jsx';

// Dominio público para los enlaces de invitación. Evita que se generen sobre una URL de
// preview o localhost, que cambian con cada despliegue.
const SITE = (import.meta.env.VITE_PUBLIC_URL || location.origin).replace(/\/+$/, '');

function Login({ onOk }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (value) => {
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
        <input class="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onInput={change} disabled={busy} aria-label="Código de 4 dígitos" autoFocus />
        {err && <p class="err">{err}</p>}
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
  const empty = { name: '', phone: '' };
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [f, setF] = useState(empty);
  const [edit, setEdit] = useState(null);
  const [copied, setCopied] = useState(null);
  const [q, setQ] = useState('');

  const load = () => admin('list_guests').then((r) => { setRows(r.guests); setReady(true); });
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    await admin('save_guest', { guest: { ...f, phone: waNumber(f.phone), id: edit } });
    setF(empty);
    setEdit(null);
    load();
  };
  const url = (g) => `${SITE}/i/${g.token}`;
  const wa = (g) => {
    const t = encodeURIComponent(`Hola ${g.name}, ${E.novios.join(' y ')} te invitan a su boda. Abre tu invitación personal aquí: ${url(g)}`);
    return `https://wa.me/${waNumber(g.phone)}?text=${t}`;
  };
  const copy = async (g) => { await navigator.clipboard.writeText(url(g)); setCopied(g.id); setTimeout(() => setCopied(null), 1500); };
  const del = async (g) => { if (confirm(`¿Borrar a ${g.name} y sus fotos?`)) { await admin('delete_guest', { id: g.id }); load(); } };

  const yes = rows.filter((g) => g.status === 'confirmado');
  const withCompanion = yes.filter((g) => g.companion_name);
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
        const hay = norm([g.name, g.companion_name, g.phone, prettyPhone(g.phone)].filter(Boolean).join(' '));
        return hay.includes(query) || (digits.length >= 3 && onlyDigits(g.phone).includes(digits));
      })
    : rows;

  return (
    <>
      <div class="stats">{stats.map(([k, v]) => <div class="stat" key={k}><b>{v}</b>{k}</div>)}</div>

      <form class="card form" onSubmit={save}>
        <div><label for="g-name">Nombre</label><input id="g-name" value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} placeholder="Familia Gómez" required /></div>
        <div><label for="g-phone">WhatsApp</label><input id="g-phone" value={localPhone(f.phone)} inputMode="tel" autoComplete="tel-national" pattern="[0-9]{10}" title="10 dígitos, sin el 57" onInput={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="300 123 4567" /></div>
        <div class="acts">
          <button class="btn" type="submit">{edit ? <SaveIcon size={16} /> : <PlusIcon size={16} />}{edit ? 'Guardar' : 'Agregar'}</button>
          {edit && <button class="btn ghost" type="button" onClick={() => { setEdit(null); setF(empty); }}><XIcon size={16} />Cancelar</button>}
        </div>
      </form>

      <p class="muted small-t">Los enlaces de invitación apuntan a {SITE}.</p>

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
      {ready && rows.length === 0 && <p class="empty">Agrega tu primer invitado para generar su invitación.</p>}
      {ready && rows.length > 0 && visible.length === 0 && <p class="empty">No encontramos invitados con “{q.trim()}”.</p>}

      {visible.map((g) => (
        <div class="row" key={g.id}>
          <div class="row-main">
            <strong>{g.name}</strong> <span class={'badge ' + g.status}>{label[g.status]}</span>
            <div class="muted small-t">{g.companion_name ? `Con ${g.companion_name} (${g.companion_relation})` : 'Sin acompañante'}{g.phone ? `, ${prettyPhone(g.phone)}` : ''}</div>
          </div>
          <div class="acts">
            {g.phone && <a class="btn sm" href={wa(g)} target="_blank" rel="noopener"><WhatsAppIcon size={16} />WhatsApp</a>}
            <button class="btn ghost sm" onClick={() => copy(g)}>
              {copied === g.id ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
              {copied === g.id ? 'Copiado' : 'Copiar enlace'}
            </button>
            <a class="btn ghost sm" href={url(g)} target="_blank" rel="noopener"><ExternalIcon size={16} />Ver</a>
            <button class="btn ghost sm" onClick={() => { setEdit(g.id); setF({ name: g.name, phone: localPhone(g.phone) }); scrollTo(0, 0); }}><EditIcon size={16} />Editar</button>
            <button class="btn danger sm" onClick={() => del(g)}><TrashIcon size={16} />Borrar</button>
          </div>
        </div>
      ))}
    </>
  );
}

function Photos() {
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const load = () => admin('list_photos').then((r) => { setRows(r.photos); setReady(true); });
  useEffect(() => { load(); }, []);
  const hide = async (p) => { await admin('toggle_photo', { id: p.id, hidden: !p.hidden }); load(); };
  const del = async (p) => { if (confirm('¿Borrar esta foto para siempre?')) { await admin('delete_photo', { id: p.id }); load(); } };
  return (
    <>
      {!ready && <p class="empty">Cargando fotos…</p>}
      {ready && rows.length === 0 && <p class="empty">Todavía no hay fotos.</p>}
      <div class="thumbs">
        {rows.map((p) => (
          <div class={'t' + (p.hidden ? ' off' : '')} key={p.id}>
            <img src={photoUrl(p.path)} alt={`Foto de ${p.author}`} loading="lazy" />
            <span class="small-t">{p.author}</span>
            <div class="acts">
              <button class="btn ghost sm" onClick={() => hide(p)}>{p.hidden ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}{p.hidden ? 'Mostrar' : 'Ocultar'}</button>
              <button class="btn danger sm" onClick={() => del(p)}><TrashIcon size={16} />Borrar</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Msgs() {
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const load = () => admin('list_messages').then((r) => { setRows(r.messages); setReady(true); });
  useEffect(() => { load(); }, []);
  const hide = async (m) => { await admin('toggle_message', { id: m.id, hidden: !m.hidden }); load(); };
  const del = async (m) => { if (confirm('¿Borrar este mensaje?')) { await admin('delete_message', { id: m.id }); load(); } };
  return (
    <>
      {!ready && <p class="empty">Cargando mensajes…</p>}
      {ready && rows.length === 0 && <p class="empty">Todavía no hay mensajes.</p>}
      {rows.map((m) => (
        <div class={'row' + (m.hidden ? ' off' : '')} key={m.id}>
          <div class="row-main"><strong>{m.author}</strong><p>{m.body}</p></div>
          <div class="acts">
            <button class="btn ghost sm" onClick={() => hide(m)}>{m.hidden ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}{m.hidden ? 'Mostrar' : 'Ocultar'}</button>
            <button class="btn danger sm" onClick={() => del(m)}><TrashIcon size={16} />Borrar</button>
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
  const out = async () => { await admin('logout'); setOk(false); };

  return (
    <div class="wrap adm">
      <div class="row nob adm-head">
        <h2>{E.novios.join(' y ')}</h2>
        <button class="btn ghost sm" onClick={out}><LogOutIcon size={16} />Salir</button>
      </div>
      <div class="tabs" role="tablist" aria-label="Secciones del panel">
        {TABS.map(([k, t, Icon]) => (
          <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            <Icon size={16} />{t}
          </button>
        ))}
      </div>
      {tab === 'g' ? <Guests /> : tab === 'p' ? <Photos /> : <Msgs />}
    </div>
  );
}
