import type { TvFacultyMember } from '../../shared/tv-display/domain';

const DESIGNATION_LABEL: Record<string, string> = {
  PROFESSOR: 'Professor',
  ASSOCIATE_PROFESSOR: 'Associate Professor',
  ASSISTANT_PROFESSOR: 'Assistant Professor',
  LECTURER: 'Lecturer',
};
const DESIGNATION_RANK = Object.keys(DESIGNATION_LABEL);

export type FacultyRow = {
  user_id: string;
  full_name: string;
  designation: string;
  photo_url: string | null;
  is_head: boolean | null;
  profile: { is_active: boolean; role: string } | null;
};

/** Department teachers for the TV Faculty Info panel: head first, then by rank and name. */
export function toFacultyMembers(rows: FacultyRow[], origin: string): TvFacultyMember[] {
  return rows
    .filter((row) => row.profile?.is_active !== false)
    .map((row) => {
      const isHead = Boolean(row.is_head) || row.profile?.role === 'HEAD';
      const label = DESIGNATION_LABEL[row.designation] ?? row.designation;
      const photo = row.photo_url?.trim() || null;
      return {
        id: row.user_id,
        name: row.full_name,
        designation: isHead ? `${label} & Head` : label,
        // Uploaded photos may be stored as a site path; the TV needs a full URL.
        photoUrl: photo && photo.startsWith('/') ? `${origin}${photo}` : photo,
        isHead,
        rank: DESIGNATION_RANK.indexOf(row.designation),
      };
    })
    .sort((a, b) =>
      Number(b.isHead) - Number(a.isHead) ||
      (a.rank < 0 ? 99 : a.rank) - (b.rank < 0 ? 99 : b.rank) ||
      a.name.localeCompare(b.name))
    .map(({ rank: _rank, ...member }) => member);
}
