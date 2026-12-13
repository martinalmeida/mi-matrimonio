import { useEffect, useState } from 'preact/hooks';
import Album from './pages/Album.jsx';
import Invitation from './pages/Invitation.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const f = () => setPath(location.pathname);
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);

  const m = path.match(/^\/i\/([\w-]+)\/?$/);
  if (m) return <Invitation token={m[1]} />;
  if (path.startsWith('/admin')) return <Admin />;
  return <Album />;
}
