// Uygulama temaları. Renkler styles/theme.css içinde; burada yalnızca liste ve uygulama var.
// tone: koyu zeminli temalar için ortak kurallar (:root[data-tone='dark']).

export const THEMES = [
  { id: 'light', name: 'Krem', tone: 'light', swatch: ['#e5dcc6', '#efe7d4', '#a7a294', '#e0662b'] },
  { id: 'dark', name: 'Koyu', tone: 'dark', swatch: ['#23221f', '#efe7d4', '#43413c', '#e0662b'] },
  { id: 'arcade', name: 'Salon', tone: 'light', swatch: ['#c9efec', '#6a55b0', '#aaf6f4', '#ff86b5'] },
  { id: 'arcade-night', name: 'Gece Salonu', tone: 'dark', swatch: ['#1d1438', '#3e2f78', '#6fe3e0', '#ff6fae'] },
];

export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  const root = document.documentElement;
  root.dataset.theme = t.id;
  root.dataset.tone = t.tone;
  return t.id;
}
