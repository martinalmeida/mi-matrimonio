import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase, photoUrl } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import { link } from '../lib/nav.js';
import {
  CamIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, RefreshIcon, XIcon,
} from '../components/icons.jsx';

const PAGE = 48;

const extOf = (path) => (String(path).match(/\.(jpe?g|png|webp)$/i) || [])[1] || 'jpg';
const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

async function savePhoto(p) {
  const url = photoUrl(p.path);
  const name = `boda-${slug(p.author) || 'foto'}-${p.id.slice(0, 8)}.${extOf(p.path)}`;
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('fetch');
    const blob = await r.blob();
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 5000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

export default function Album() {
  const [photos, setPhotos] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [more, setMore] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [touchX, setTouchX] = useState(null);
  const [ready, setReady] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const loaded = useRef(0);
  const closeRef = useRef(null);
  const lastFocus = useRef(null);
  const token = localStorage.getItem('boda_token');

  const openIdx = photos.findIndex((p) => p.id === openId);
  const photo = openIdx >= 0 ? photos[openIdx] : null;

  const step = (d) => {
    if (openIdx < 0 || photos.length < 2) return;
    setOpenId(photos[(openIdx + d + photos.length) % photos.length].id);
  };

  const openPhoto = (id) => {
    lastFocus.current = document.activeElement;
    setOpenId(id);
  };

  const closePhoto = () => {
    setOpenId(null);
    setTimeout(() => lastFocus.current?.focus?.(), 0);
  };

  const load = async (from) => {
    if (from) setLoadingMore(true);
    setLoadErr(false);
    const { data, error } = await supabase
      .from('photos')
      .select('id,author,path,created_at')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) {
      setLoadErr(true);
      setReady(true);
      setLoadingMore(false);
      return;
    }
    const rows = data || [];
    loaded.current = from + rows.length;
    setPhotos((p) => {
      if (!from) return rows;
      const seen = new Set(p.map((x) => x.id));
      return [...p, ...rows.filter((r) => !seen.has(r.id))];
    });
    setMore(rows.length === PAGE);
    setReady(true);
    setLoadingMore(false);
  };

  useEffect(() => {
    load(0);
    supabase.from('messages').select('id,author,body,created_at').order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setMsgs(data || []));
    const ch = supabase.channel('album')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'photos' }, ({ new: n }) =>
        setPhotos((p) => (p.some((x) => x.id === n.id) ? p : [n, ...p])))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'photos' }, ({ new: n }) =>
        setPhotos((p) => (n.hidden ? p.filter((x) => x.id !== n.id) : p.map((x) => (x.id === n.id ? { ...x, ...n } : x)))))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'photos' }, ({ old: o }) =>
        setPhotos((p) => p.filter((x) => x.id !== o.id)))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: n }) =>
        setMsgs((m) => [n, ...m.filter((x) => x.id !== n.id)]))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, ({ new: n }) =>
        setMsgs((m) => (n.hidden ? m.filter((x) => x.id !== n.id) : m.map((x) => (x.id === n.id ? { ...x, ...n } : x)))))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old: o }) =>
        setMsgs((m) => m.filter((x) => x.id !== o.id)))
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, []);

  // Teclado, foco y bloqueo del scroll mientras la foto está abierta.
  useEffect(() => {
    if (openIdx < 0) return;
    // Precarga vecinas para que el paso sea instantáneo.
    [1, -1].forEach((d) => {
      const n = photos[(openIdx + d + photos.length) % photos.length];
      if (n && photos.length > 1) new Image().src = photoUrl(n.path);
    });
    const onKey = (e) => {
      if (e.key === 'Escape') closePhoto();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Tab') {
        const items = [...document.querySelectorAll('.lightbox button')].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [openId, photos]);

  useEffect(() => {
    if (openId) closeRef.current?.focus();
  }, [openId]);

  return (
    <div class="wrap album">
      <header class="hero">
        <p class="small">{E.fechaTexto}</p>
        <div class="hero-names">
          <h1>
            <span>{E.novios[0]}</span>
            <em>y</em>
            <span>{E.novios[1]}</span>
          </h1>
          <span class="album-flower" aria-hidden="true" />
        </div>
        <p class="lead">{E.frase}</p>
      </header>

      {!ready && (
        <div class="masonry sk" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => <div class="sk-item" key={i} />)}
        </div>
      )}

      {ready && !loadErr && photos.length === 0 && (
        <div class="empty-state">
          <span class="empty-icon"><CamIcon size={26} /></span>
          <h3>El álbum espera su primera foto</h3>
          <p class="muted">Comparte los momentos que captures el día de la boda. Aparecerán aquí al instante.</p>
          {token && (
            <a class="btn" href={`/i/${token}`} onClick={link(`/i/${token}`)}><CamIcon size={18} /> Tomar la primera foto</a>
          )}
        </div>
      )}

      {ready && loadErr && photos.length === 0 && (
        <div class="empty-state" role="alert">
          <h3>No pudimos cargar el álbum</h3>
          <p class="muted">Revisa tu conexión e inténtalo de nuevo.</p>
          <button class="btn" onClick={() => load(0)}><RefreshIcon size={17} /> Reintentar</button>
        </div>
      )}

      {ready && photos.length > 0 && (
        <p class="album-count" role="status">{photos.length} {photos.length === 1 ? 'recuerdo' : 'recuerdos'}</p>
      )}

      <div class="masonry">
        {photos.map((p) => (
          <figure
            class="print"
            key={p.id}
            role="button"
            tabIndex={0}
            aria-label={`Ampliar foto de ${p.author}`}
            aria-haspopup="dialog"
            onClick={() => openPhoto(p.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openPhoto(p.id);
              }
            }}
          >
            <img src={photoUrl(p.path)} alt={`Foto de ${p.author}`} loading="lazy" decoding="async" />
            <figcaption title={p.author}>{p.author}</figcaption>
          </figure>
        ))}
      </div>

      {loadErr && photos.length > 0 && (
        <p class="center err small-t" role="alert">No pudimos cargar más fotos. Revisa tu conexión.</p>
      )}
      {more && (
        <div class="center">
          <button class="btn ghost" onClick={() => load(loaded.current)} disabled={loadingMore}>
            <ChevronDownIcon size={17} /> {loadingMore ? 'Cargando…' : 'Ver más fotos'}
          </button>
        </div>
      )}

      {msgs.length > 0 && (
        <section>
          <h2 class="sec">Mensajes para los novios</h2>
          <div class="notes">
            {msgs.map((m) => (
              <blockquote class="note" key={m.id}>
                <p>{m.body}</p>
                <footer>{m.author}</footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {token && (
        <a class="btn fab" href={`/i/${token}`} onClick={link(`/i/${token}`)}><CamIcon size={18} /> Tomar foto</a>
      )}

      {photo && (
        <div
          class="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Foto ampliada"
          onClick={closePhoto}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            setTouchX(null);
            if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
          }}
        >
          <button ref={closeRef} class="lb-x" onClick={closePhoto} aria-label="Cerrar"><XIcon size={22} /></button>
          {photos.length > 1 && (
            <button class="lb-arrow prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Foto anterior"><ChevronLeftIcon size={24} /></button>
          )}
          <figure class="lb-fig" onClick={(e) => e.stopPropagation()}>
            <img src={photoUrl(photo.path)} alt={`Foto de ${photo.author}`} />
            <figcaption>
              <span>{photo.author}</span>
              <button class="btn ghost sm lb-dl" onClick={() => savePhoto(photo)}><DownloadIcon size={16} /> Descargar</button>
            </figcaption>
          </figure>
          {photos.length > 1 && (
            <button class="lb-arrow next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Foto siguiente"><ChevronRightIcon size={24} /></button>
          )}
          {photos.length > 1 && <p class="lb-count">{openIdx + 1} / {photos.length}</p>}
        </div>
      )}
      <footer class="foot">Hecho con las fotos de todos los que nos quieren.</footer>
    </div>
  );
}
