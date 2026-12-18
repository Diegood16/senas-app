try {
  var pref = localStorage.getItem('senalink-theme');
  var theme =
    pref === 'light' || pref === 'dark'
      ? pref
      : window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
  document.documentElement.dataset.theme = theme;
} catch {
  // Ignora restricciones de almacenamiento local.
}
