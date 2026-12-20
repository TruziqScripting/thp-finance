/* thema vóór de eerste paint. data-theme=dark | (licht)
   localStorage thp-finance-theme = dark | light; anders prefers-color-scheme. */
(function () {
  var d = document.documentElement;
  var KEY = 'thp-finance-theme';
  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function prefersDark() {
    try { return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
  }
  function setTheme(dark) {
    if (dark) d.dataset.theme = 'dark'; else delete d.dataset.theme;
    var c = dark ? '#000000' : '#FFFFFF';
    var ms = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < ms.length; i++) ms[i].setAttribute('content', c);
    d.style.backgroundColor = c;
    if (document.body) document.body.style.backgroundColor = c;
  }
  function persist(dark) {
    try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (e) {}
  }
  var pref = stored();
  setTheme(pref ? pref === 'dark' : prefersDark());
  try {
    if (window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)) {
      d.classList.add('standalone');
    }
  } catch (e) {}
  try {
    if (!pref && window.matchMedia) {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
        if (!stored()) setTheme(e.matches);
      });
    }
  } catch (e) {}
  window.thpTheme = function (dark) { persist(!!dark); setTheme(!!dark); };
  window.thpThemeIsDark = function () { return d.dataset.theme === 'dark'; };
})();
