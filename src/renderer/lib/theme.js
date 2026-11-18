// Uygulama temaları. Renkler styles/theme.css içinde; burada yalnızca liste ve uygulama var.
// tone: koyu zeminli temalar için ortak kurallar (:root[data-tone='dark']).

export const THEMES = [
  { id: 'light', name: 'Krem', tone: 'light', swatch: ['#e5dcc6', '#f7f5ef', '#d6caaf', '#6a9f67', '#ee9a97'] },
  { id: 'dark', name: 'Koyu', tone: 'dark', swatch: ['#23221f', '#f7f5ef', '#d6caaf', '#6a9f67', '#ee9a97'] },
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
