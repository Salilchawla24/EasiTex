(function () {
  var btn = document.getElementById('copy-feed-btn');
  var urlEl = document.getElementById('rss-feed-url');
  if (!btn || !urlEl) return;
  var selfPath = btn.getAttribute('data-self-path') || '/rss.xml';
  var url = window.location.origin + selfPath;
  urlEl.textContent = url;
  btn.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(function () {
          btn.textContent = 'Copied URL!';
          setTimeout(function () {
            btn.textContent = 'Copy Feed URL';
          }, 2000);
        })
        .catch(function () {
          window.prompt('Copy RSS Feed URL:', url);
        });
    } else {
      window.prompt('Copy RSS Feed URL:', url);
    }
  });
})();
