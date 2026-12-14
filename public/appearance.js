try {
  const preferences = document.documentElement.dataset;
  const mode = localStorage.getItem('promptfold.theme');
  if (['dark', 'light', 'system'].includes(mode)) preferences.mode = mode;

  const savedAccent = localStorage.getItem('promptfold.accent');
  const accent = savedAccent === 'teal' ? 'blue' : savedAccent === 'pink' ? 'violet' : savedAccent;
  if (['green', 'blue', 'orange', 'violet', 'graphite'].includes(accent)) preferences.accent = accent;
} catch {
  // The stylesheets provide a usable appearance without local storage.
}
