import { lazy, Suspense, useEffect, useState } from 'react';

import ScreenShareLayer from './components/ScreenShareLayer';

const ControlPage = lazy(() => import('./pages/ControlPage'));
const PlayerPage = lazy(() => import('./pages/PlayerPage'));

export default function App() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1).split('?')[0] || '/');

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash.slice(1).split('?')[0] || '/');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return (
    <Suspense fallback={<div className="h-screen bg-[#060e1c]" />}>
      {route === '/player' ? (
        <>
          <PlayerPage />
          <ScreenShareLayer target={new URLSearchParams(window.location.hash.split('?')[1] || '').get('target') || 'TV1'} />
        </>
      ) : <ControlPage />}
    </Suspense>
  );
}
