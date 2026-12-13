import { useEffect, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import Camera from '../components/Camera.jsx';
import { link } from '../lib/nav.js';
import { CamIcon } from '../components/icons.jsx';

const initials = E.novios.map((n) => n[0]).join('');

function Place({ p }) {
  return (
    <section class="block">
      <h3>{p.titulo}</h3>
      <p class="place">{p.lugar}</p>
      <p class="muted">{p.hora}. {p.direccion}</p>
      {p.mapa && <a class="link" href={p.mapa} target="_blank" rel="noopener">Ver cómo llegar</a>}
    </section>
  );
}

function Rsvp({ token, guest, onDone }) {
  const [att, setAtt] = useState(guest.status === 'confirmado' ? true : guest.status === 'no_asiste' ? false : null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const send = async () => {
    if (att === null) return;
    setBusy(true);
    setErr('');
    const { error } = await supabase.rpc('confirm_attendance', { p_token: token, p_attending: att, p_message: msg });
    setBusy(false);
    if (error) setErr('No pudimos guardar tu respuesta. Inténtalo de nuevo.');
    else onDone(att ? 'confirmado' : 'no_asiste');
  };

  return (
    <section class="card rsvp">
      <h3>{guest.status === 'pendiente' ? '¿Nos acompañas?' : 'Tu respuesta'}</h3>
      <div class="choice">
        <button class={att === true ? 'on' : ''} onClick={() => setAtt(true)}>Sí, ahí estaré</button>
        <button class={att === false ? 'on' : ''} onClick={() => setAtt(false)}>No podré asistir</button>
      </div>
      <label for="msg">Mensaje para los novios (opcional)</label>
      <textarea id="msg" maxLength={500} value={msg} onInput={(e) => setMsg(e.target.value)} placeholder={`Escribe unas palabras para ${E.novios.join(' y ')}`} />
      {err && <p class="err">{err}</p>}
      <div class="center top-gap">
        <button class="btn" onClick={send} disabled={att === null || busy}>
          {busy ? 'Enviando…' : guest.status === 'pendiente' ? 'Confirmar asistencia' : 'Actualizar respuesta'}
        </button>
      </div>
    </section>
  );
}

export default function Invitation({ token }) {
  const [g, setG] = useState(null);
  const [bad, setBad] = useState(false);
  const [phase, setPhase] = useState('closed');
  const [cam, setCam] = useState(false);
  const [shots, setShots] = useState(0);

  useEffect(() => {
    supabase.rpc('get_invitation', { p_token: token }).then(({ data }) => {
      const r = data && data[0];
      if (!r) return setBad(true);
      setG(r);
      localStorage.setItem('boda_token', token);
    });
  }, [token]);

  const openEnvelope = () => {
    if (phase !== 'closed') return;
    setPhase('opening');
    setTimeout(() => setPhase('open'), 1100);
  };

  if (bad) return <div class="stage"><div class="card center"><h2>Esta invitación no es válida</h2><p class="muted">Revisa que el enlace esté completo o pídelo de nuevo a los novios.</p></div></div>;
  if (!g) return <div class="stage"><p class="muted">Cargando tu invitación…</p></div>;

  if (phase !== 'open') {
    return (
      <div class="stage">
        <p class="to">Para {g.name}</p>
        <button class={'envelope' + (phase === 'opening' ? ' open' : '')} onClick={openEnvelope} aria-label="Abrir sobre">
          <span class="pocket" />
          <span class="flap" />
          <span class="seal">{initials}</span>
        </button>
        <p class="muted">Toca el sello para abrir</p>
      </div>
    );
  }

  return (
    <div class="invite">
      <section class="card names">
        <p class="small">Te invitamos a nuestra boda</p>
        <h1><span>{E.novios[0]}</span><em>y</em><span>{E.novios[1]}</span></h1>
        <p class="date">{E.fechaTexto}</p>
        <p class="lead">{E.mensaje}</p>
        <p class="muted">{g.name}, reservamos {g.seats === 1 ? 'un lugar' : `${g.seats} lugares`} para ti.</p>
        <Place p={E.ceremonia} />
        <Place p={E.recepcion} />
        <section class="block">
          <h3>Programa</h3>
          <ul class="tl">{E.actividades.map((a) => <li key={a.hora + a.texto}><b>{a.hora}</b><span>{a.texto}</span></li>)}</ul>
        </section>
        <section class="block"><h3>Vestimenta</h3><p class="muted">{E.vestimenta}</p></section>
      </section>

      <Rsvp token={token} guest={g} onDone={(status) => setG({ ...g, status })} />

      {g.status === 'confirmado' && (
        <section class="card center cam-card">
          <h3>Ahora eres nuestro fotógrafo</h3>
          <p class="muted">Toma fotos durante la boda. Las que guardes aparecen en el álbum de todos.</p>
          <button class="btn" onClick={() => setCam(true)}><CamIcon /> Abrir cámara</button>
          {shots > 0 && <p class="ok">{shots} {shots === 1 ? 'foto enviada' : 'fotos enviadas'} al álbum</p>}
        </section>
      )}
      {g.status === 'no_asiste' && <p class="center muted">Gracias por avisarnos. Aun así, puedes ver el álbum.</p>}
      <p class="center"><a class="link" href="/" onClick={link('/')}>Ver el álbum</a></p>

      {cam && <Camera guest={g} token={token} onClose={() => setCam(false)} onSaved={() => setShots((n) => n + 1)} />}
    </div>
  );
}
