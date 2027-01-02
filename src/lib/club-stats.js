// Single source of truth for the club numbers shown on Home + About.
// Values are dashboard-controlled (Dashboard → About Page → Numbers, Setting
// 'about'.stats); normalizeClubStats() maps whatever is stored there onto the
// canonical five slots below — same labels, same order on both pages — and
// fills any missing slot with the default, so the pages can never disagree.
export const DEFAULT_CLUB_STATS = [
  { key: 'members', value: '500+', label: 'Active Members' },
  { key: 'events', value: '30+', label: 'Events Organized' },
  { key: 'projects', value: '100+', label: 'Student Projects' },
  { key: 'workshops', value: '20+', label: 'Workshops' },
  { key: 'since', value: '2024', label: 'Since' },
];

// Stored rows may use older labels/order (e.g. "Students", Workshops before
// Projects, no Since row) — match each slot by label keywords, keep its value.
const MATCHERS = {
  members: /member|student(?! project)|students/i,
  events: /event/i,
  projects: /project/i,
  workshops: /workshop/i,
  since: /since|founded|established/i,
};

export function normalizeClubStats(stats) {
  const rows = (Array.isArray(stats) ? stats : []).filter((r) => r && String(r.value ?? '').trim());
  return DEFAULT_CLUB_STATS.map((slot) => {
    const stored = rows.find((r) => MATCHERS[slot.key].test(String(r.label || '')));
    return { ...slot, value: stored ? String(stored.value).trim() : slot.value };
  });
}

// "500+" → { value: 500, suffix: '+' }; "2024" → { value: 2024, suffix: '' };
// anything non-numeric returns null (render the text as-is).
export function parseStatValue(value) {
  const match = String(value ?? '').trim().match(/^(\d[\d,]*)(.*)$/);
  if (!match) return null;
  return { value: Number(match[1].replace(/,/g, '')), suffix: match[2] || '' };
}
