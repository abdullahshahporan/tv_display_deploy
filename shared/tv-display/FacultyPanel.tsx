import React, { useEffect, useState } from 'react';
import type { TvFacultyMember } from './domain';

/**
 * TV Faculty Info: the department head stays fixed in the top box; the bottom box shows
 * one teacher at a time with a counter and progress dots. Shared by the TV Player and the
 * dashboard preview, so it only uses inline styles and the player's --tvp-* tokens (with fallbacks).
 */
export function FacultyPanel({ faculty, rotationSec = 8, resolveUrl = (url) => url }: {
  faculty: TvFacultyMember[];
  rotationSec?: number;
  resolveUrl?: (url: string) => string;
}) {
  const head = faculty.find((member) => member.isHead) ?? null;
  const members = faculty.filter((member) => member !== head);
  const [index, setIndex] = useState(0);
  const current = members.length ? members[index % members.length] : null;

  useEffect(() => {
    if (members.length < 2) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % members.length), rotationSec * 1000);
    return () => clearInterval(timer);
  }, [members.length, rotationSec]);

  return (
    <div style={styles.column}>
      <style>{KEYFRAMES}</style>
      {head && (
        <section style={{ ...styles.box, ...styles.headBox }} aria-label="Head of the Department">
          <span style={{ ...styles.chip, ...styles.headChip }}>Head of the Department</span>
          <Person member={head} resolveUrl={resolveUrl} accent="var(--tvp-gold, #f5c542)" compact />
        </section>
      )}
      <section style={{ ...styles.box, flex: 1 }} aria-label="Faculty members">
        <div style={styles.boxHead}>
          <span style={styles.chip}>Faculty Members</span>
          {members.length > 0 && (
            <span style={styles.counter}>
              {String((index % members.length) + 1).padStart(2, '0')} / {String(members.length).padStart(2, '0')}
            </span>
          )}
        </div>
        {current ? (
          <div key={current.id} className="tvf-enter" style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <Person member={current} resolveUrl={resolveUrl} accent="var(--tvp-brand, #0b7a43)" />
          </div>
        ) : (
          <p style={styles.empty}>Faculty list will appear here.</p>
        )}
        {members.length > 1 && (
          members.length <= 24 ? (
            <div style={styles.dots} aria-hidden>
              {members.map((member, i) => (
                <span key={member.id} style={{ ...styles.dot, ...(i === index % members.length ? styles.dotOn : null) }} />
              ))}
            </div>
          ) : (
            <div style={styles.track} aria-hidden>
              <span style={{ ...styles.trackFill, transform: `scaleX(${((index % members.length) + 1) / members.length})` }} />
            </div>
          )
        )}
        {members.length > 1 && (
          // Time left until the next teacher, like the event card's progress bar.
          <span key={index} className="tvf-progress" style={{ ...styles.progress, animationDuration: `${rotationSec}s` }} aria-hidden />
        )}
      </section>
    </div>
  );
}

function Person({ member, resolveUrl, accent, compact = false }: {
  member: TvFacultyMember;
  resolveUrl: (url: string) => string;
  accent: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const photo = member.photoUrl && !failed ? resolveUrl(member.photoUrl) : null;
  return (
    <div style={{ ...styles.person, ...(compact ? styles.personCompact : null) }}>
      <div style={{ ...styles.frame, ...(compact ? styles.frameCompact : null), borderColor: accent }}>
        {photo ? (
          <img src={photo} alt="" style={styles.photo} onError={() => setFailed(true)} />
        ) : (
          // Stand-in until a photo is added in Teacher Info.
          <span style={styles.initials} aria-hidden>{initialsOf(member.name)}</span>
        )}
      </div>
      <div style={{ ...styles.text, ...(compact ? styles.textCompact : null) }}>
        <div style={{ ...styles.name, ...(compact ? styles.nameCompact : null) }}>{member.name}</div>
        <span style={{ ...styles.rule, background: accent }} />
        <div style={styles.designation}>{member.designation}</div>
      </div>
    </div>
  );
}

function initialsOf(name: string): string {
  const parts = name.replace(/^(dr|prof|mr|mrs|ms|engr)\.?\s+/i, '').split(/[\s.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const KEYFRAMES = `
@keyframes tvf-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
.tvf-enter { animation: tvf-in 450ms cubic-bezier(0.2, 0, 0, 1) both; }
@media (prefers-reduced-motion: reduce) { .tvf-enter { animation: tvf-fade 200ms linear both; } }
@keyframes tvf-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tvf-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
.tvf-progress { animation-name: tvf-grow; animation-timing-function: linear; animation-fill-mode: both; }
@media (prefers-reduced-motion: reduce) { .tvf-progress { animation: none; transform: scaleX(0); } }
`;

const ink = 'var(--tvp-ink, #10231a)';
const muted = 'var(--tvp-ink-subtle, #5b6b63)';

const styles: Record<string, React.CSSProperties> = {
  column: { display: 'flex', flexDirection: 'column', gap: 16, height: '100%', minHeight: 0, minWidth: 0 },
  box: {
    position: 'relative', display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0, padding: '18px 22px 20px',
    background: 'var(--tvp-surface, #ffffff)', border: '1px solid var(--tvp-line, #dde5df)', borderRadius: 18,
    boxShadow: 'var(--tvp-shadow, 0 6px 18px rgba(6, 55, 31, 0.08))', overflow: 'hidden',
  },
  headBox: { flex: '0 0 auto', borderTop: '5px solid var(--tvp-gold, #f5c542)' },
  boxHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  chip: {
    alignSelf: 'flex-start', padding: '5px 14px', borderRadius: 999, fontSize: 19, fontWeight: 700, lineHeight: 1.2,
    color: 'var(--tvp-brand-900, #06371f)', background: 'var(--tvp-brand-soft, #e3f2e9)',
  },
  headChip: { background: 'var(--tvp-gold, #f5c542)', color: 'var(--tvp-on-gold, #3d2b00)' },
  counter: { fontSize: 20, fontWeight: 700, color: muted, fontVariantNumeric: 'tabular-nums' },
  person: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' },
  personCompact: { flexDirection: 'row', alignItems: 'center', textAlign: 'left', gap: 20 },
  frame: {
    flex: '1 1 auto', minHeight: 0, aspectRatio: '4 / 5', maxWidth: '100%', borderRadius: 16, border: '3px solid',
    overflow: 'hidden', background: 'var(--tvp-brand-soft, #e3f2e9)', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  frameCompact: { flex: '0 0 auto', height: 190 },
  photo: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  initials: { fontSize: 64, fontWeight: 800, color: 'var(--tvp-brand, #0b7a43)', letterSpacing: 2 },
  text: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, minWidth: 0, maxWidth: '100%' },
  textCompact: { alignItems: 'flex-start', flex: 1 },
  name: {
    fontSize: 30, fontWeight: 800, lineHeight: 1.18, color: ink, overflowWrap: 'break-word', minWidth: 0,
    display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden',
  },
  nameCompact: { fontSize: 28 },
  rule: { width: 64, height: 4, borderRadius: 2 },
  designation: { fontSize: 22, fontWeight: 600, color: muted, lineHeight: 1.25 },
  empty: { margin: 'auto', fontSize: 22, color: muted },
  dots: { display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 7 },
  dot: { width: 11, height: 11, borderRadius: 999, background: 'var(--tvp-line, #cfd9d2)', transition: 'transform 300ms, background-color 300ms' },
  dotOn: { background: 'var(--tvp-brand, #0b7a43)', transform: 'scale(1.35)' },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 5, background: 'var(--tvp-brand, #0b7a43)', transformOrigin: 'left' },
  track: { height: 6, borderRadius: 999, background: 'var(--tvp-line, #cfd9d2)', overflow: 'hidden' },
  trackFill: { display: 'block', height: '100%', background: 'var(--tvp-brand, #0b7a43)', transformOrigin: 'left', transition: 'transform 400ms cubic-bezier(0.2, 0, 0, 1)' },
};
