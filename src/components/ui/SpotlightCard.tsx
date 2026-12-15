import React from 'react';

interface SpotlightCardProps extends React.PropsWithChildren {
  className?: string;
  /** Ignored; kept so older callers still compile. */
  spotlightColor?: string;
}

/** Legacy name for the standard surface card. New code should use `Card` from ./Display. */
const SpotlightCard: React.FC<SpotlightCardProps> = ({ children, className = '' }) => (
  <div className={`rounded-xl border border-line bg-surface p-6 shadow-card ${className}`}>
    {children}
  </div>
);

export default SpotlightCard;
