"use client";

import { Tabs } from '@/components/ui/Display';
import { Select } from '@/components/ui/Form';
import { SECTIONS, SESSIONS, TERMS } from './constants';

interface RoutineFiltersProps {
  selectedTerm: string;
  selectedSession: string;
  selectedSection: string;
  onTermChange: (term: string) => void;
  onSessionChange: (session: string) => void;
  onSectionChange: (section: string) => void;
}

export default function RoutineFilters({
  selectedTerm,
  selectedSession,
  selectedSection,
  onTermChange,
  onSessionChange,
  onSectionChange,
}: RoutineFiltersProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label="Term"
        value={selectedTerm}
        onChange={(e) => onTermChange(e.target.value)}
        wrapperClassName="w-auto min-w-[200px]"
      >
        {TERMS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
      </Select>

      <Select
        label="Session"
        value={selectedSession}
        onChange={(e) => onSessionChange(e.target.value)}
        wrapperClassName="w-auto min-w-[150px]"
      >
        {SESSIONS.map((s) => <option key={s} value={s}>{s}</option>)}
      </Select>

      <div>
        <p className="mb-1.5 text-[13px] font-medium text-ink">Section</p>
        <Tabs
          variant="segmented"
          ariaLabel="Section"
          value={selectedSection}
          onChange={onSectionChange}
          items={SECTIONS.map((sec) => ({ value: sec, label: `Section ${sec}` }))}
        />
      </div>
    </div>
  );
}
