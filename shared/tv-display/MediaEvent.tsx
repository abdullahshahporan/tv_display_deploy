import React from 'react';
import { mediaPresentation } from './media';

interface MediaEventData {
  title: string;
  image_url: string | null;
  subtitle?: string | null;
  description?: string | null;
  badge_text?: string | null;
  event_date?: string | null;
  event_time?: string | null;
  location?: string | null;
  speaker_name?: string | null;
  speaker_image_url?: string | null;
  media_fit?: string | null;
  media_scale?: number | null;
}

/** The same media frame and caption proportions on browser previews and TV players. */
export function MediaEvent({ event, mediaUrl, speakerMediaUrl, video, loopVideo, onVideoEnded }: {
  event: MediaEventData; mediaUrl?: string; speakerMediaUrl?: string; video: boolean; loopVideo: boolean; onVideoEnded: () => void;
}) {
  const { fit, scale } = mediaPresentation(event);
  const clamp = { display: '-webkit-box', WebkitBoxOrient: 'vertical' as const, overflow: 'hidden', WebkitLineClamp: 2 };
  return <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#091428', color: '#fff', containerType: 'size' }}>
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {video ? <video src={mediaUrl || event.image_url || ''} autoPlay muted playsInline loop={loopVideo} onEnded={onVideoEnded} onError={onVideoEnded} style={{ width: `${scale}%`, height: `${scale}%`, objectFit: fit }} />
        : <img src={mediaUrl || event.image_url || ''} alt={event.title} style={{ width: `${scale}%`, height: `${scale}%`, objectFit: fit }} />}
    </div>
    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: '2cqw', padding: '0.8cqh 2cqw', minHeight: 0, maxHeight: '18cqh', overflow: 'hidden', background: 'linear-gradient(transparent, rgba(4, 20, 12, 0.45))', textShadow: '0 1px 3px rgba(0, 0, 0, 0.9)' }}>
      <div style={{ minWidth: 0 }}>
        {(event.badge_text || event.subtitle) && <div style={{ ...clamp, WebkitLineClamp: 1, fontSize: '2.3cqh', opacity: 0.8 }}>{[event.badge_text, event.subtitle].filter(Boolean).join(' · ')}</div>}
        <div style={{ ...clamp, WebkitLineClamp: 1, fontSize: '3.2cqh', lineHeight: 1.15, fontWeight: 700 }}>{event.title}</div>
        {event.description && <div style={{ ...clamp, WebkitLineClamp: 1, fontSize: '2.3cqh', lineHeight: 1.25, marginTop: '0.4cqh' }}>{event.description}</div>}
      </div>
      <div style={{ minWidth: 0, textAlign: 'right', fontSize: '2.5cqh', lineHeight: 1.3, overflow: 'hidden' }}>
        {event.event_date && <div>{new Date(`${event.event_date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>}
        {event.event_time && <div>{event.event_time}</div>}
        {event.location && <div style={clamp}>{event.location}</div>}
        {event.speaker_name && <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.7cqw', marginTop: '0.7cqh' }}>
          {event.speaker_image_url && <img src={speakerMediaUrl || event.speaker_image_url} alt="" style={{ width: '4cqh', height: '4cqh', objectFit: 'cover', borderRadius: '50%' }} />}
          <span style={clamp}>{event.speaker_name}</span>
        </div>}
      </div>
    </div>
  </div>;
}
