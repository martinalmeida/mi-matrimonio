import { Component } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import Album from './pages/Album.jsx';
import Invitation from './pages/Invitation.jsx';
import Admin from './pages/Admin.jsx';

class ErrorBoundary extends Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(err) { console.error(err); }
  render() {
    if (this.state.error) {
      return (
        <div class="stage">
          <div class="card center narrow">
            <h2>Algo salió mal</h2>
            <p class="muted">Vuelve a cargar la página para continuar. Tu enlace sigue siendo válido.</p>
            <button class="btn" type="button" onClick={() => location.reload()}>Recargar</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const f = () => setPath(location.pathname);
    addEventListener('popstate', f);
    return () => removeEventListener('popstate', f);
  }, []);

  const m = path.match(/^\/i\/([\w-]+)\/?$/);
  const page = m
    ? <Invitation key={m[1]} token={m[1]} />
    : path.startsWith('/admin')
      ? <Admin />
      : <Album />;

  return <ErrorBoundary key={path}>{page}</ErrorBoundary>;
}
