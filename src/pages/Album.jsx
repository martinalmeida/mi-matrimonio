import { useEffect, useState } from 'preact/hooks';
import { supabase, photoUrl } from '../lib/supabase.js';
import { EVENT as E } from '../config.js';
import { link } from '../lib/nav.js';
import { CamIcon } from '../components/icons.jsx';

const PAGE = 48;

export default function Album() {
  const [photos, setPhotos] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [more, setMore] = useState(false);
  const [big, setBig] = useState(null);
  const [ready, setReady] = useState(false);
  const token = localStorage.getItem('boda_token');

  const load = async (from) => {
    const { data } = await supabase.from('photos').select('id,author,path,created_at').order('created_at', { ascending: false }).range(from, from + PAGE - 1);
    const rows = data || [];
    setPhotos((p) => (from ? [...p, ...rows] : rows));
    setMore(rows.length === PAGE);
    setReady(true);
  };

  useEffect(() => {
    load(0);
    supabase.from('messages').select('id,author,body,created_at').order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setMsgs(data || []));
    const ch = supabase.channel('album')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'photos' }, ({ new: n }) =>
        setPhotos((p) => (p.some((x) => x.id === n.id) ? p : [n, ...p])))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: n }) =>
        setMsgs((m) => [n, ...m.filter((x) => x.id !== n.id)]))
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, []);

  return (
    <div class="wrap album">
      <header class="hero">
        <p class="small">{E.fechaTexto}</p>
        <h1>
          <span>{E.novios[0]}</span>
          <em>y</em>
          <span>{E.novios[1]}</span>
        </h1>
        <p class="lead">{E.frase}</p>
      </header>

      {ready && photos.length === 0 && (
        <p class="empty">Aún no hay fotos. Cuando los invitados confirmen, sus fotos aparecerán aquí al instante.</p>
      )}

      <div class="masonry">
        {photos.map((p) => (
          <figure class="print" key={p.id} onClick={() => setBig(p)}>
            <img src={photoUrl(p.path)} alt={`Foto de ${p.author}`} loading="lazy" decoding="async" />
            <figcaption>{p.author}</figcaption>
          </figure>
        ))}
      </div>
      {more && <div class="center"><button class="btn ghost" onClick={() => load(photos.length)}>Ver más fotos</button></div>}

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
        <a class="btn fab" href={`/i/${token}`} onClick={link(`/i/${token}`)}><CamIcon /> Tomar foto</a>
      )}

      {big && (
        <div class="lightbox" onClick={() => setBig(null)}>
          <img src={photoUrl(big.path)} alt={`Foto de ${big.author}`} />
          <p>{big.author}</p>
        </div>
      )}
      <footer class="foot">Hecho con las fotos de todos los que nos quieren.</footer>
    </div>
  );
}
