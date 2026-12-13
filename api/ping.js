// Cron diario de Vercel: mantiene activo el proyecto de Supabase (el plan gratis lo pausa
// tras una semana sin uso) y avisa si la base o las variables dejaron de responder.
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({ ok: false, error: 'variables de entorno incompletas' });
  }
  const db = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { error } = await db.from('guests').select('id', { head: true, count: 'exact' });
  return res.status(error ? 500 : 200).json({ ok: !error, at: new Date().toISOString() });
}
