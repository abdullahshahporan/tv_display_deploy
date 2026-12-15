import { useEffect, useRef, useState } from 'react';

import './ScreenShareLayer.css';

/**
 * Full-screen live view of a window or screen of this PC, chosen in the control panel.
 * The normal TV display keeps running underneath, so stopping a share is instant.
 */
export default function ScreenShareLayer({ target }: { target: string }) {
  const [share, setShare] = useState<ScreenShareInfo | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onScreenShare) return;
    const unsubscribe = api.onScreenShare(setShare);
    // Pick up a share that was already running (window reloaded or reopened).
    void api.getScreenShare(target).then(setShare).catch(() => setShare(null));
    return unsubscribe;
  }, [target]);

  const sourceId = share?.sourceId;
  useEffect(() => {
    const api = window.electronAPI;
    if (!api || !sourceId) return;
    let stream: MediaStream | null = null;
    let cancelled = false;

    void (async () => {
      try {
        // Electron's desktop capture constraint; the source id comes from the main process.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            mandatory: {
              chromeMediaSource: 'desktop',
              chromeMediaSourceId: sourceId,
              maxWidth: 3840,
              maxHeight: 2160,
              maxFrameRate: 30,
            },
          },
        } as unknown as MediaStreamConstraints);
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          void api.reportScreenShare(target, sourceId, 'ended');
        });
        void api.reportScreenShare(target, sourceId, 'live');
      } catch (error) {
        if (!cancelled) {
          void api.reportScreenShare(target, sourceId, 'error', error instanceof Error ? error.message : String(error));
        }
      }
    })();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [sourceId, target]);

  if (!share) return null;
  return (
    <div className="tv-share" role="img" aria-label={`Shared: ${share.name}`}>
      <video ref={videoRef} muted playsInline autoPlay />
    </div>
  );
}
