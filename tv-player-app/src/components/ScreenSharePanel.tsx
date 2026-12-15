import { useEffect, useState } from 'react';
import { AppWindow, Cast, MonitorUp, RefreshCw, Square, X } from 'lucide-react';

interface ScreenSharePanelProps {
  tvNames: string[];
  status: AppStatus;
  onChanged: () => Promise<void> | void;
  showMessage: (text: string) => void;
}

/**
 * Send any window (an app, or a Chrome window holding one tab) or a whole screen
 * of this PC to a TV, like screen sharing in a video call. Each TV can show a different source.
 */
export default function ScreenSharePanel({ tvNames, status, onChanged, showMessage }: ScreenSharePanelProps) {
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [sources, setSources] = useState<ShareSource[]>([]);
  const [loading, setLoading] = useState(false);
  const [kind, setKind] = useState<'window' | 'screen'>('window');
  const [busyTarget, setBusyTarget] = useState<string | null>(null);

  const api = window.electronAPI;

  const loadSources = async () => {
    if (!api) return;
    setLoading(true);
    const result = await api.listShareSources();
    setLoading(false);
    if (!result.success) {
      showMessage(result.error || 'Could not list windows and screens.');
      return;
    }
    setSources(result.sources ?? []);
  };

  const openPicker = (target: string) => {
    setPickerFor(target);
    setKind('window');
    void loadSources();
  };

  useEffect(() => {
    if (!pickerFor) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPickerFor(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerFor]);

  const share = async (source: ShareSource) => {
    if (!api || !pickerFor) return;
    const target = pickerFor;
    setBusyTarget(target);
    const result = await api.startScreenShare(target, source.id);
    setBusyTarget(null);
    if (!result.success) {
      showMessage(result.error || 'Could not start sharing.');
      return;
    }
    setPickerFor(null);
    showMessage(`${target} now shows “${source.name}”.`);
    await onChanged();
  };

  const stop = async (target: string) => {
    if (!api) return;
    setBusyTarget(target);
    await api.stopScreenShare(target);
    setBusyTarget(null);
    showMessage(`${target} is back to its normal display.`);
    await onChanged();
  };

  if (!api) return <p className="ctrl-text-muted">Screen sharing needs the installed TV Player.</p>;

  const visible = sources.filter((source) => source.kind === kind);

  return (
    <>
      <div className="ctrl-share-list">
        {tvNames.map((name) => {
          const share = status.screenShares?.[name];
          const sharing = share && share.status !== 'off';
          const running = status.tvStatus[name] === 'running';
          return (
            <div key={name} className={`ctrl-share-row ${sharing ? 'is-sharing' : ''}`}>
              <div className="ctrl-share-info">
                <strong>{name}</strong>
                <span>
                  {!running
                    ? 'TV window is not open'
                    : sharing
                      ? `${share.status === 'live' ? 'Showing' : 'Starting'}: ${share.name}`
                      : 'Normal display'}
                </span>
                {share?.error && !sharing && <span className="ctrl-share-error">{share.error}</span>}
              </div>
              <div className="ctrl-share-actions">
                <button type="button" onClick={() => openPicker(name)} disabled={!running || busyTarget === name}>
                  <Cast className="w-3.5 h-3.5" aria-hidden />
                  {sharing ? 'Change' : 'Share window or screen'}
                </button>
                {sharing && (
                  <button type="button" className="ctrl-btn-danger" onClick={() => stop(name)} disabled={busyTarget === name}>
                    <Square className="w-3.5 h-3.5" aria-hidden />
                    Stop sharing
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {pickerFor && (
        <div className="ctrl-modal-backdrop" onClick={() => setPickerFor(null)}>
          <div
            className="ctrl-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-picker-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="ctrl-modal-head">
              <h3 id="share-picker-title">Show on {pickerFor}</h3>
              <button type="button" className="ctrl-icon-btn" onClick={() => setPickerFor(null)} aria-label="Close">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>

            <div className="ctrl-modal-toolbar">
              <div className="ctrl-segmented" role="tablist" aria-label="Source type">
                <button type="button" role="tab" aria-selected={kind === 'window'} onClick={() => setKind('window')}>
                  <AppWindow className="w-3.5 h-3.5" aria-hidden /> Windows
                </button>
                <button type="button" role="tab" aria-selected={kind === 'screen'} onClick={() => setKind('screen')}>
                  <MonitorUp className="w-3.5 h-3.5" aria-hidden /> Entire screen
                </button>
              </div>
              <button type="button" className="ctrl-icon-btn" onClick={() => void loadSources()} disabled={loading} aria-label="Refresh list">
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
              </button>
            </div>

            <p className="ctrl-text-muted ctrl-modal-hint">
              {kind === 'window'
                ? 'To show one Chrome tab, drag that tab out into its own window first, then pick that window here. Keep the shared window open and not minimised.'
                : 'TV screens are not listed, so a TV never shows itself.'}
            </p>

            <div className="ctrl-source-grid" aria-busy={loading}>
              {loading && visible.length === 0 ? (
                <p className="ctrl-text-muted">Looking for windows…</p>
              ) : visible.length === 0 ? (
                <p className="ctrl-text-muted">{kind === 'window' ? 'No open windows found.' : 'No other screen is available.'}</p>
              ) : (
                visible.map((source) => (
                  <button
                    type="button"
                    key={source.id}
                    className="ctrl-source"
                    onClick={() => void share(source)}
                    disabled={busyTarget === pickerFor}
                  >
                    <span className="ctrl-source-thumb">
                      {source.thumbnail ? <img src={source.thumbnail} alt="" /> : <AppWindow className="w-6 h-6" aria-hidden />}
                    </span>
                    <span className="ctrl-source-name" title={source.name}>{source.name}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
