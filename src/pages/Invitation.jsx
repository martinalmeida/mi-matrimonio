import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import Camera from '../components/Camera.jsx';
import { link } from '../lib/nav.js';
import { ArrowRightIcon, CamIcon, CheckIcon, MusicIcon, RefreshIcon, ShareIcon, VolumeOffIcon, XIcon } from '../components/icons.jsx';
import music from '../assets/music/dios-bendiga-nuestro-amor.mp3';
import flower from '../assets/images/elegant-arrangement-of-cream-rose-and-golden-wedding-rings-on-transparent-setting-png.webp';

const initials = E.novios.map((n) => n[0]).join('');
const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

function downloadBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

function Place({ p }) {
  return (
    <section class="block">
      <h3>{p.titulo}</h3>
      <p class="place">{p.lugar}</p>
      <p class="muted">{p.hora}. {p.direccion}</p>
    </section>
  );
}

const COMPANION = { esposa: 'esposa', esposo: 'esposo', familia: 'familiar' };

function Rsvp({ token, guest, onDone }) {
  const [att, setAtt] = useState(guest.status === 'confirmado' ? true : guest.status === 'no_asiste' ? false : null);
  const [rel, setRel] = useState(guest.companion_relation || '');
  const [plus, setPlus] = useState(guest.companion_name || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);

  const send = async () => {
    if (att === null || busy) return;
    const withCompanion = att && rel !== '';
    if (withCompanion && !plus.trim()) return setErr('Escribe el nombre de tu acompañante.');
    setBusy(true);
    setErr('');
    setSaved(false);
    const { error } = await supabase.rpc('confirm_attendance', {
      p_token: token,
      p_attending: att,
      p_message: msg,
      p_companion_name: withCompanion ? plus.trim() : null,
      p_companion_relation: withCompanion ? rel : null,
    });
    setBusy(false);
    if (error) setErr('No pudimos guardar tu respuesta. Inténtalo de nuevo.');
    else {
      setSaved(true);
      onDone(att ? 'confirmado' : 'no_asiste', withCompanion ? { name: plus.trim(), relation: rel } : null);
    }
  };

  return (
    <section class="card rsvp">
      <h3>{guest.status === 'pendiente' ? '¿Nos acompañas?' : 'Tu respuesta'}</h3>
      <div class="choice">
        <button type="button" class={att === true ? 'on' : ''} aria-pressed={att === true} disabled={busy} onClick={() => { setAtt(true); setSaved(false); setErr(''); }}><CheckIcon size={17} />Sí, ahí estaré</button>
        <button type="button" class={att === false ? 'on' : ''} aria-pressed={att === false} disabled={busy} onClick={() => { setAtt(false); setSaved(false); setErr(''); }}><XIcon size={17} />No podré asistir</button>
      </div>
      {att === true && (
        <div class="companion">
          <label for="rel">¿Vienes con acompañante? (opcional)</label>
          <select id="rel" value={rel} disabled={busy} onChange={(e) => { setRel(e.target.value); setSaved(false); }}>
            <option value="">Vengo solo/a</option>
            <option value="esposa">Con mi esposa</option>
            <option value="esposo">Con mi esposo</option>
            <option value="familia">Con un familiar</option>
          </select>
          {rel !== '' && (
            <>
              <label for="plus">Nombre del acompañante</label>
              <input id="plus" value={plus} maxLength={120} disabled={busy} onInput={(e) => { setPlus(e.target.value); setSaved(false); }} placeholder="Nombre y apellido" />
            </>
          )}
        </div>
      )}
      <label for="msg">Mensaje para los novios (opcional)</label>
      <textarea id="msg" maxLength={500} value={msg} disabled={busy} onInput={(e) => { setMsg(e.target.value); setSaved(false); }} placeholder={`Escribe unas palabras para ${E.novios.join(' y ')}`} />
      {err && <p class="err" role="alert">{err}</p>}
      {saved && <p class="ok ok-line" role="status"><CheckIcon size={16} />Tu respuesta quedó guardada. ¡Gracias!</p>}
      <div class="center top-gap">
        <button class="btn" onClick={send} disabled={att === null || busy} aria-busy={busy}>
          {busy ? 'Enviando…' : <><CheckIcon size={16} />{guest.status === 'pendiente' ? 'Confirmar asistencia' : 'Actualizar respuesta'}</>}
        </button>
      </div>
    </section>
  );
}

export default function Invitation({ token }) {
  const [g, setG] = useState(null);
  const [bad, setBad] = useState(false);
  const [err, setErr] = useState(false);
  const [phase, setPhase] = useState('closed');
  const [cam, setCam] = useState(false);
  const [shots, setShots] = useState(0);
  const audio = useRef(null);
  const [musicOn, setMusicOn] = useState(false);
  const cardRef = useRef(null);
  const cardBlob = useRef(null);
  const toastTimer = useRef(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (m) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 4200);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const renderCard = async () => {
    const { toBlob } = await import('html-to-image');
    const node = cardRef.current;
    if (!node) throw new Error('Tarjeta no disponible');
    const blob = await toBlob(node, {
      pixelRatio: 2,
      backgroundColor: '#F7F2EF',
      cacheBust: true,
      filter: (n) => !(n.nodeType === 1 && n.hasAttribute('data-no-capture')),
    });
    if (!blob) throw new Error('No se pudo crear la imagen');
    return blob;
  };

  const shareCard = async () => {
    if (shareBusy) return;
    setShareBusy(true);
    try {
      let blob = cardBlob.current;
      if (!blob) {
        blob = await renderCard();
        cardBlob.current = blob;
      }
      const filename = `invitacion-${slug(g.name) || 'boda'}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      const text = `Te comparto la invitación de ${E.novios.join(' y ')}.`;
      let canShareFiles = false;
      try { canShareFiles = !!navigator.canShare?.({ files: [file] }); } catch { /* sin soporte */ }
      if (canShareFiles && navigator.share) {
        try {
          await navigator.share({ files: [file], title: `Invitación · ${E.novios.join(' y ')}`, text });
          showToast('Imagen compartida.');
        } catch (e) {
          if (e?.name === 'AbortError') return;
          downloadBlob(blob, filename);
          showToast('Imagen descargada. Ya puedes enviarla por WhatsApp.');
        }
      } else {
        downloadBlob(blob, filename);
        showToast('Imagen descargada. Ya puedes enviarla por WhatsApp.');
      }
    } catch {
      showToast('No pudimos crear la imagen. Inténtalo otra vez.');
    } finally {
      setShareBusy(false);
    }
  };

  // La música se prepara al abrir la invitación y arranca con el toque del sobre
  // (ese gesto es lo que permite el autoplay en móviles).
  useEffect(() => {
    const a = new Audio(music);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0.55;
    audio.current = a;
    return () => {
      a.pause();
      a.src = '';
      audio.current = null;
    };
  }, []);

  const load = () => {
    setErr(false);
    supabase.rpc('get_invitation', { p_token: token }).then(({ data, error }) => {
      if (error) return setErr(true);
      const r = data && data[0];
      if (!r) return setBad(true);
      setG(r);
      localStorage.setItem('boda_token', token);
    });
  };

  useEffect(load, [token]);

  // Prepara la imagen de la invitación en segundo plano para que el botón comparta al instante.
  useEffect(() => {
    if (phase !== 'open' || !g) return;
    cardBlob.current = null;
    let dead = false;
    const t = setTimeout(async () => {
      try {
        const b = await renderCard();
        if (!dead) cardBlob.current = b;
      } catch {
        // Si falla, el botón vuelve a intentarlo cuando se toque.
      }
    }, 900);
    return () => { dead = true; clearTimeout(t); };
  }, [phase, g?.name, g?.companion_name, g?.companion_relation]);

  const openEnvelope = () => {
    if (phase !== 'closed') return;
    audio.current?.play().then(() => setMusicOn(true)).catch(() => {});
    setPhase('opening');
    setTimeout(() => setPhase('open'), 1100);
  };

  const toggleMusic = () => {
    const a = audio.current;
    if (!a) return;
    if (musicOn) {
      a.pause();
      setMusicOn(false);
    } else {
      a.play().then(() => setMusicOn(true)).catch(() => setMusicOn(false));
    }
  };

  if (err) return (
    <div class="stage">
      <div class="card center">
        <h2>No pudimos abrir tu invitación</h2>
        <p class="muted">Revisa tu conexión e inténtalo otra vez. Tu enlace sigue siendo válido.</p>
        <button class="btn" onClick={load}><RefreshIcon size={16} />Reintentar</button>
      </div>
    </div>
  );
  if (bad) return <div class="stage"><div class="card center"><h2>Esta invitación no es válida</h2><p class="muted">Revisa que el enlace esté completo o pídelo de nuevo a los novios.</p></div></div>;
  if (!g) return <div class="stage"><p class="muted">Cargando tu invitación…</p></div>;

  if (phase !== 'open') {
    return (
      <div class="stage">
        <p class="to">Para {g.name}</p>
        <button class={'envelope' + (phase === 'opening' ? ' open' : '')} onClick={openEnvelope} aria-label="Abrir sobre">
          <span class="pocket" />
          <span class="flap" />
          <span class="env-flower" aria-hidden="true" />
          <span class="seal">{initials}</span>
        </button>
        <p class="muted">Toca el sello para abrir</p>
      </div>
    );
  }

  return (
    <div class="invite">
      <section class="card names" ref={cardRef}>
        <button type="button" class="share-card" data-no-capture onClick={shareCard} disabled={shareBusy} aria-busy={shareBusy} title="Compartir la invitación como imagen">
          <ShareIcon size={16} /> {shareBusy ? 'Creando…' : 'Compartir'}
        </button>
        <img class="names-flower" src={flower} alt="" aria-hidden="true" />
        <p class="small">Te invitamos a nuestra boda</p>
        <h1><span>{E.novios[0]}</span><em>y</em><span>{E.novios[1]}</span></h1>
        <p class="date">{E.fechaTexto}</p>
        <p class="lead">{E.mensaje}</p>
        <p class="muted" data-no-capture>Invitación personal para {g.name}.</p>
        {g.companion_name && (
          <p class="ok" data-no-capture>Acompañante: {g.companion_name} ({COMPANION[g.companion_relation] || g.companion_relation})</p>
        )}
        <Place p={E.ceremonia} />
        <Place p={E.recepcion} />
        <section class="block">
          <h3>Programa</h3>
          <ul class="tl">{E.actividades.map((a) => <li key={a.hora + a.texto}><b>{a.hora}</b><span>{a.texto}</span></li>)}</ul>
        </section>
        <p class="regalos">{E.regalos}</p>
      </section>

      <Rsvp token={token} guest={g} onDone={(status, companion) => setG({ ...g, status, companion_name: companion ? companion.name : null, companion_relation: companion ? companion.relation : null })} />

      {g.status === 'confirmado' && (
        <section class="card center cam-card">
          <h3>Ahora eres nuestro fotógrafo</h3>
          <p class="muted">Toma fotos durante la boda. Las que guardes aparecen en el álbum de todos.</p>
          <button class="btn" onClick={() => setCam(true)}><CamIcon size={18} /> Abrir cámara</button>
          {shots > 0 && <p class="ok">{shots} {shots === 1 ? 'foto enviada' : 'fotos enviadas'} al álbum</p>}
        </section>
      )}
      {g.status === 'no_asiste' && <p class="center muted">Gracias por avisarnos. Aun así, puedes ver el álbum.</p>}
      <p class="center"><a class="link link-icon" href="/" onClick={link('/')}>Ver el álbum <ArrowRightIcon size={15} /></a></p>
      <button type="button" class={'music' + (musicOn ? '' : ' off')} onClick={toggleMusic} aria-pressed={musicOn} aria-label={musicOn ? 'Silenciar música' : 'Activar música'} title={musicOn ? 'Silenciar música' : 'Activar música'}>
        {musicOn ? <MusicIcon size={18} /> : <VolumeOffIcon size={18} />}
      </button>

      {toast && <p class="toast" role="status">{toast}</p>}

      {cam && <Camera guest={g} token={token} onClose={() => setCam(false)} onSaved={() => setShots((n) => n + 1)} />}
    </div>
  );
}
