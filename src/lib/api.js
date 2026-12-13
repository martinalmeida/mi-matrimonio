export async function admin(action, data = {}) {
  const r = await fetch('/api/admin', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...data }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && action !== 'login' && action !== 'me') location.reload();
    throw Object.assign(new Error(j.error || 'Error'), { status: r.status });
  }
  return j;
}
