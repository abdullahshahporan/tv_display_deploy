import { useEffect, useState, type CSSProperties } from 'react';

import kuetCrest from '../assets/kuet-crest.png';
import kuetCampus from '../assets/kuet-campus.jpg';
import './TvStartupCurtain.css';

type CurtainPhase = 'closed' | 'opening' | 'title' | 'departing' | 'finished';

interface TvStartupCurtainProps {
  ready: boolean;
  target: string;
}

const APPROACH_TIME_MS = 1_900;
const OPENING_TIME_MS = 1_450;
const TITLE_HOLD_TIME_MS = 1_300;
const DEPARTURE_TIME_MS = 500;

const REDUCED_APPROACH_TIME_MS = 160;
const REDUCED_OPENING_TIME_MS = 280;
const REDUCED_TITLE_HOLD_TIME_MS = 350;
const REDUCED_DEPARTURE_TIME_MS = 180;

const SPINNER_DOTS = Array.from({ length: 12 }, (_, i) => i);

/**
 * Lobby loader: campus photo under a green sky shade, the KUET lockup, a
 * "Welcome" line and a dotted spinner. When content is ready the spinner
 * gives way to a "ready" line, then the whole screen fades onto the display.
 * It stays on the first phase until validated content (or the error screen) is ready.
 */
export default function TvStartupCurtain({ ready, target }: TvStartupCurtainProps) {
  const [phase, setPhase] = useState<CurtainPhase>('closed');
  const [approachComplete, setApproachComplete] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReduceMotion(media.matches);
    updatePreference();
    media.addEventListener('change', updatePreference);
    return () => media.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    const approachTimer = window.setTimeout(
      () => setApproachComplete(true),
      reduceMotion ? REDUCED_APPROACH_TIME_MS : APPROACH_TIME_MS,
    );
    return () => window.clearTimeout(approachTimer);
  }, [reduceMotion]);

  useEffect(() => {
    if (ready && approachComplete && phase === 'closed') {
      setPhase('opening');
    }
  }, [approachComplete, phase, ready]);

  useEffect(() => {
    if (phase !== 'opening') return;
    const openingTimer = window.setTimeout(
      () => setPhase('title'),
      reduceMotion ? REDUCED_OPENING_TIME_MS : OPENING_TIME_MS,
    );
    return () => window.clearTimeout(openingTimer);
  }, [phase, reduceMotion]);

  useEffect(() => {
    if (phase !== 'title') return;
    const titleTimer = window.setTimeout(
      () => setPhase('departing'),
      reduceMotion ? REDUCED_TITLE_HOLD_TIME_MS : TITLE_HOLD_TIME_MS,
    );
    return () => window.clearTimeout(titleTimer);
  }, [phase, reduceMotion]);

  useEffect(() => {
    if (phase !== 'departing') return;
    const departureTimer = window.setTimeout(
      () => setPhase('finished'),
      reduceMotion ? REDUCED_DEPARTURE_TIME_MS : DEPARTURE_TIME_MS,
    );
    return () => window.clearTimeout(departureTimer);
  }, [phase, reduceMotion]);

  if (phase === 'finished') return null;

  return (
    <div
      className={`tv-startup-curtain tv-startup-curtain--${phase} ${
        reduceMotion ? 'tv-startup-curtain--reduced' : ''
      }`}
      aria-hidden="true"
    >
      <img className="tv-startup-curtain__photo" src={kuetCampus} alt="" />
      <div className="tv-startup-curtain__shade" />
      <div className="tv-startup-curtain__bands" />

      <div className="tv-startup-curtain__lockup">
        <div className="tv-startup-curtain__brand">
          <span className="tv-startup-curtain__crest"><img src={kuetCrest} alt="" /></span>
          <span className="tv-startup-curtain__divider" />
          <span className="tv-startup-curtain__university">
            Khulna University of <b>Engineering &amp; Technology</b>
          </span>
        </div>

        <h1 className="tv-startup-curtain__title">Department of Computer Science &amp; Engineering</h1>

        <div className="tv-startup-curtain__welcome">
          <i />
          <span>Welcome</span>
          <i />
        </div>

        <div className="tv-startup-curtain__status">
          <div className="tv-startup-curtain__loading">
            <div className="tv-startup-curtain__spinner">
              {SPINNER_DOTS.map((i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}
            </div>
            <p>Loading…</p>
          </div>
          <p className="tv-startup-curtain__ready">Screen {target} is ready</p>
        </div>
      </div>
    </div>
  );
}
