// Funcion serverless de Vercel: unico lugar donde se usa la service role key y se valida el PIN.
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const { SUPABASE_SERVICE_ROLE_KEY, ADMIN_PIN, SESSION_SECRET } = process.env;
const TTL = 12 * 3600 * 1000;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

const db = URL_ && SUPABASE_SERVICE_ROLE_KEY
  ? createClient(URL_, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  : null;

const sign = (v) => crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('base64url');
const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const authed = (req) => {
  const m = /(?:^|; )adm=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  return Number(exp) > Date.now() && !!sig && same(sig, sign(exp));
};
const setCookie = (res, v, maxAge) =>
  res.setHeader('Set-Cookie', `adm=${v}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=${maxAge}`);
const isId = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const badId = (res) => res.status(400).json({ error: 'Id inválido' });

async function removeFiles(paths) {
  if (paths.length) await db.storage.from('album').remove(paths);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo no permitido' });
  if (!db || !/^\d{4}$/.test(ADMIN_PIN || '') || !SESSION_SECRET)
    return res.status(500).json({ error: 'Servidor sin configurar (revisa las variables de entorno).' });

  let b;
  try {
    b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  const { action } = b;

  try {
    // ---------- sesion ----------
    if (action === 'login') {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';
      const { data: a } = await db.from('admin_attempts').select('*').eq('ip', ip).maybeSingle();
      if (a?.locked_until && new Date(a.locked_until) > new Date())
        return res.status(429).json({ error: `Demasiados intentos. Espera ${LOCK_MIN} minutos.` });

      if (same(String(b.pin || ''), ADMIN_PIN)) {
        await db.from('admin_attempts').delete().eq('ip', ip);
        const exp = String(Date.now() + TTL);
        setCookie(res, `${exp}.${sign(exp)}`, TTL / 1000);
        return res.json({ ok: true });
      }
      const fails = (a?.fails || 0) + 1;
      const locked = fails >= MAX_FAILS;
      await db.from('admin_attempts').upsert({
        ip,
        fails: locked ? 0 : fails,
        locked_until: locked ? new Date(Date.now() + LOCK_MIN * 60000).toISOString() : null,
      });
      return res.status(401).json({ error: locked ? `Bloqueado ${LOCK_MIN} minutos.` : 'PIN incorrecto.' });
    }

    if (action === 'logout') { setCookie(res, '', 0); return res.json({ ok: true }); }
    if (!authed(req)) return res.status(401).json({ error: 'No autorizado' });
    if (action === 'me') return res.json({ ok: true });

    // ---------- invitados ----------
    if (action === 'list_guests') {
      const { data, error } = await db.from('guests').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return res.json({ guests: data });
    }
    if (action === 'save_guest') {
      const g = b.guest || {};
      if (g.id && !isId(g.id)) return badId(res);
      const row = {
        name: String(g.name || '').trim().slice(0, 160),
        phone: String(g.phone || '').replace(/[^\d+]/g, '').slice(0, 20) || null,
        companion_relation: ['esposa', 'esposo', 'familia'].includes(g.companion_relation) ? g.companion_relation : null,
      };
      if (!row.name) return res.status(400).json({ error: 'Falta el nombre' });
      const q = g.id
        ? db.from('guests').update(row).eq('id', g.id)
        : db.from('guests').insert({ ...row, token: crypto.randomBytes(9).toString('base64url') });
      const { error } = await q;
      if (error) throw error;
      return res.json({ ok: true });
    }
    if (action === 'delete_guest') {
      if (!isId(b.id)) return badId(res);
      const { data: files } = await db.storage.from('album').list(b.id, { limit: 1000 });
      await removeFiles((files || []).map((f) => `${b.id}/${f.name}`));
      const { error } = await db.from('guests').delete().eq('id', b.id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    // ---------- fotos ----------
    if (action === 'list_photos') {
      const { data, error } = await db.from('photos').select('id,author,path,hidden,created_at').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return res.json({ photos: data });
    }
    if (action === 'toggle_photo') {
      if (!isId(b.id)) return badId(res);
      const { error } = await db.from('photos').update({ hidden: !!b.hidden }).eq('id', b.id);
      if (error) throw error;
      return res.json({ ok: true });
    }
    if (action === 'delete_photo') {
      if (!isId(b.id)) return badId(res);
      const { data } = await db.from('photos').select('path').eq('id', b.id).maybeSingle();
      if (data) await removeFiles([data.path]);
      const { error } = await db.from('photos').delete().eq('id', b.id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    // ---------- mensajes ----------
    if (action === 'list_messages') {
      const { data, error } = await db.from('messages').select('id,author,body,hidden,created_at').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return res.json({ messages: data });
    }
    if (action === 'toggle_message') {
      if (!isId(b.id)) return badId(res);
      const { error } = await db.from('messages').update({ hidden: !!b.hidden }).eq('id', b.id);
      if (error) throw error;
      return res.json({ ok: true });
    }
    if (action === 'delete_message') {
      if (!isId(b.id)) return badId(res);
      const { error } = await db.from('messages').delete().eq('id', b.id);
      if (error) throw error;
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: 'Accion desconocida' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'Error del servidor' });
  }
}
