import { useEffect, useState } from 'preact/hooks';
import { admin } from '../lib/api.js';
import { photoUrl } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';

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

function Guests() {
  const empty = { name: '', phone: '' };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(empty);
  const [edit, setEdit] = useState(null);
  const [copied, setCopied] = useState(null);

  const load = () => admin('list_guests').then((r) => setRows(r.guests));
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

  return (
    <>
      <div class="stats">{stats.map(([k, v]) => <div class="stat" key={k}><b>{v}</b>{k}</div>)}</div>
      <form class="card form" onSubmit={save}>
        <div><label>Nombre</label><input value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} placeholder="Familia Gómez" required /></div>
        <div><label>WhatsApp</label><input value={localPhone(f.phone)} inputMode="tel" autoComplete="tel-national" pattern="[0-9]{10}" title="10 dígitos, sin el 57" onInput={(e) => setF({ ...f, phone: typePhone(e.target.value) })} placeholder="300 123 4567" /></div>
        <div class="acts">
          <button class="btn" type="submit">{edit ? 'Guardar' : 'Agregar'}</button>
          {edit && <button class="btn ghost" type="button" onClick={() => { setEdit(null); setF(empty); }}>Cancelar</button>}
        </div>
      </form>
      <p class="muted small-t">Los enlaces de invitación apuntan a {SITE}.</p>
      {rows.length === 0 && <p class="empty">Agrega tu primer invitado para generar su invitación.</p>}
      {rows.map((g) => (
        <div class="row" key={g.id}>
          <div>
            <strong>{g.name}</strong> <span class={'badge ' + g.status}>{label[g.status]}</span>
            <div class="muted small-t">{g.companion_name ? `Con ${g.companion_name} (${g.companion_relation})` : 'Sin acompañante'}{g.phone ? `, ${prettyPhone(g.phone)}` : ''}</div>
          </div>
          <div class="acts">
            {g.phone && <a class="btn sm" href={wa(g)} target="_blank" rel="noopener">WhatsApp</a>}
            <button class="btn ghost sm" onClick={() => copy(g)}>{copied === g.id ? 'Copiado' : 'Copiar enlace'}</button>
            <a class="btn ghost sm" href={url(g)} target="_blank" rel="noopener">Ver</a>
            <button class="btn ghost sm" onClick={() => { setEdit(g.id); setF({ name: g.name, phone: localPhone(g.phone) }); scrollTo(0, 0); }}>Editar</button>
            <button class="btn danger sm" onClick={() => del(g)}>Borrar</button>
          </div>
        </div>
      ))}
    </>
  );
}

function Photos() {
  const [rows, setRows] = useState([]);
  const load = () => admin('list_photos').then((r) => setRows(r.photos));
  useEffect(() => { load(); }, []);
  const hide = async (p) => { await admin('toggle_photo', { id: p.id, hidden: !p.hidden }); load(); };
  const del = async (p) => { if (confirm('¿Borrar esta foto para siempre?')) { await admin('delete_photo', { id: p.id }); load(); } };
  return (
    <>
      {rows.length === 0 && <p class="empty">Todavía no hay fotos.</p>}
      <div class="thumbs">
        {rows.map((p) => (
          <div class={'t' + (p.hidden ? ' off' : '')} key={p.id}>
            <img src={photoUrl(p.path)} alt={`Foto de ${p.author}`} loading="lazy" />
            <span class="small-t">{p.author}</span>
            <div class="acts">
              <button class="btn ghost sm" onClick={() => hide(p)}>{p.hidden ? 'Mostrar' : 'Ocultar'}</button>
              <button class="btn danger sm" onClick={() => del(p)}>Borrar</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Msgs() {
  const [rows, setRows] = useState([]);
  const load = () => admin('list_messages').then((r) => setRows(r.messages));
  useEffect(() => { load(); }, []);
  const hide = async (m) => { await admin('toggle_message', { id: m.id, hidden: !m.hidden }); load(); };
  const del = async (m) => { if (confirm('¿Borrar este mensaje?')) { await admin('delete_message', { id: m.id }); load(); } };
  return (
    <>
      {rows.length === 0 && <p class="empty">Todavía no hay mensajes.</p>}
      {rows.map((m) => (
        <div class={'row' + (m.hidden ? ' off' : '')} key={m.id}>
          <div><strong>{m.author}</strong><p>{m.body}</p></div>
          <div class="acts">
            <button class="btn ghost sm" onClick={() => hide(m)}>{m.hidden ? 'Mostrar' : 'Ocultar'}</button>
            <button class="btn danger sm" onClick={() => del(m)}>Borrar</button>
          </div>
        </div>
      ))}
    </>
  );
}

export default function Admin() {
  const [ok, setOk] = useState(null);
  const [tab, setTab] = useState('g');
  useEffect(() => { admin('me').then(() => setOk(true)).catch(() => setOk(false)); }, []);
  if (ok === null) return <div class="stage"><p class="muted">Cargando…</p></div>;
  if (!ok) return <Login onOk={() => setOk(true)} />;
  const out = async () => { await admin('logout'); setOk(false); };

  return (
    <div class="wrap adm">
      <div class="row nob"><h2>{E.novios.join(' y ')}</h2><button class="btn ghost sm" onClick={out}>Salir</button></div>
      <div class="tabs">
        {[['g', 'Invitados'], ['p', 'Fotos'], ['m', 'Mensajes']].map(([k, t]) => (
          <button key={k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      {tab === 'g' ? <Guests /> : tab === 'p' ? <Photos /> : <Msgs />}
    </div>
  );
}
