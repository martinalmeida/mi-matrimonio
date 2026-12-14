import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase.js';
import { compress } from '../lib/image.js';
import { CamIcon, FlipIcon, SaveIcon, TrashIcon, XIcon } from './icons.jsx';

const inApp = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)/i.test(navigator.userAgent);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function Camera({ guest, token, onClose, onSaved }) {
  const video = useRef();
  const stream = useRef();
  const file = useRef();
  const shotRef = useRef(null);
  const [facing, setFacing] = useState('environment');
  const [shot, setShot] = useState(null);
  const [err, setErr] = useState('');
  const [saveErr, setSaveErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [sent, setSent] = useState(0);
  const [fileErr, setFileErr] = useState(false);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  // Abre la camara (trasera o frontal) con la maxima resolucion que permita el dispositivo.
  useEffect(() => {
    let dead = false;
    (async () => {
      stop();
      if (!navigator.mediaDevices?.getUserMedia) return setErr('unavailable');
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 4096 }, height: { ideal: 4096 }, frameRate: { ideal: 30 } },
        });
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        video.current.srcObject = s;
        await video.current.play();
        setErr('');
      } catch (e) {
        if (!dead) setErr(e.name === 'NotAllowedError' ? 'denied' : 'unavailable');
      }
    })();
    return () => { dead = true; stop(); };
  }, [facing]);

  const putShot = (b) => {
    if (!b) return;
    if (shotRef.current) URL.revokeObjectURL(shotRef.current.url);
    const s = { blob: b, url: URL.createObjectURL(b) };
    shotRef.current = s;
    setShot(s);
  };

  // Libera la vista previa al desmontar.
  useEffect(() => () => {
    if (shotRef.current) URL.revokeObjectURL(shotRef.current.url);
    shotRef.current = null;
  }, []);

  const snap = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    setFlash(true);
    setTimeout(() => setFlash(false), 260);
    const k = Math.min(1, 2000 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    c.toBlob(putShot, 'image/jpeg', 0.82);
  };

  const discard = () => {
    if (shotRef.current) URL.revokeObjectURL(shotRef.current.url);
    shotRef.current = null;
    setShot(null);
    setSaveErr(false);
  };

  const save = async () => {
    setBusy(true);
    setSaveErr(false);
    try {
      const path = `${guest.id}/${crypto.randomUUID()}.jpg`;
      let up;
      for (let i = 0; i < 3; i++) {
        up = await supabase.storage.from('album').upload(path, shot.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (!up.error) break;
        await sleep(900 * (i + 1));
      }
      if (up.error) throw up.error;
      const { error } = await supabase.rpc('register_photo', { p_token: token, p_path: path });
      if (error) throw error;
      discard();
      setSent((n) => n + 1);
      onSaved();
    } catch {
      setSaveErr(true);
    }
    setBusy(false);
  };

  const pick = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setFileErr(false);
    try {
      putShot(await compress(f));
    } catch {
      setFileErr(true);
    }
  };

  const noCam = err && !shot;

  return (
    <div class="cam">
      <div class="top">
        <button class="round" onClick={onClose} aria-label="Cerrar cámara"><XIcon size={20} /></button>
        {sent > 0 && <span class="sent">{sent} {sent === 1 ? 'foto enviada' : 'fotos enviadas'}</span>}
      </div>

      <video ref={video} playsInline muted hidden={!!shot || !!err} style={facing === 'user' ? 'transform:scaleX(-1)' : ''} />
      {shot && <img class="prev" src={shot.url} alt="Foto tomada" />}
      <div class={'flash' + (flash ? ' on' : '')} />

      {noCam && (
        <div class="msg">
          <h3>{err === 'denied' ? 'Falta el permiso de la cámara' : 'No pudimos abrir la cámara'}</h3>
          <p>
            {err === 'denied'
              ? 'Permite la cámara desde el candado junto a la dirección del navegador y vuelve a abrirla.'
              : inApp
                ? 'Estás dentro de otra app. Abre este enlace en Safari o Chrome para usar la cámara.'
                : 'Tu navegador no dejó acceder a la cámara. Puedes usar la cámara del teléfono.'}
          </p>
          <button class="btn" onClick={() => file.current.click()}><CamIcon size={18} /> Usar la cámara del teléfono</button>
        </div>
      )}
      <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={pick} />

      {saveErr && <p class="save-err">No se pudo enviar. Revisa tu conexión y vuelve a tocar Guardar.</p>}
      {fileErr && <p class="save-err">Ese archivo no se pudo leer. Prueba con otra foto.</p>}

      <div class="bar">
        {shot ? (
          <>
            <button class="btn ghost light" onClick={discard} disabled={busy}><TrashIcon size={16} /> Borrar</button>
            <button class="btn" onClick={save} disabled={busy} aria-busy={busy}>{busy ? 'Enviando…' : <><SaveIcon size={16} /> Guardar en el álbum</>}</button>
          </>
        ) : (
          <>
            <button class="round" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')} aria-label="Cambiar de cámara" disabled={!!err}>
              <FlipIcon />
            </button>
            <button class="shutter" onClick={snap} aria-label="Tomar foto" disabled={!!err}><i /></button>
            <span class="spacer" />
          </>
        )}
      </div>
    </div>
  );
}
