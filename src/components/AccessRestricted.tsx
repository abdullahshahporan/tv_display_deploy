// Permission-denied panel shown by the dashboard page guard.

import { ShieldAlert } from 'lucide-react';
import React from 'react';

interface AccessRestrictedProps {
  /** Which role is required (displayed in the message). */
  requiredRole?: string;
  /** Custom message override. */
  message?: string;
}

const AccessRestricted: React.FC<AccessRestrictedProps> = ({ requiredRole = 'administrators', message }) => (
  <div className="mx-auto mt-10 max-w-md rounded-xl border border-line bg-surface px-8 py-10 text-center shadow-card">
    <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
      <ShieldAlert className="h-6 w-6" aria-hidden />
    </span>
    <h2 className="text-lg font-semibold text-ink">Access restricted</h2>
    <p className="mt-1.5 text-sm text-ink-muted">
      {message || `This section is only available to ${requiredRole}.`}
    </p>
  </div>
);

export default AccessRestricted;
