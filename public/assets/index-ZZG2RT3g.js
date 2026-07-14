(function rescueOldHelloTawilBuild() {
  var target = "/?helloTawilFresh=" + Date.now();

  function goFresh() {
    if (window.location.pathname === "/" && window.location.search.indexOf("helloTawilFresh=") !== -1) {
      window.location.reload();
      return;
    }
    window.location.replace(target);
  }

  function clearCaches() {
    var jobs = [];

    if ("serviceWorker" in navigator) {
      jobs.push(
        navigator.serviceWorker.getRegistrations()
          .then(function (registrations) {
            return Promise.all(registrations.map(function (registration) {
              return registration.unregister();
            }));
          })
          .catch(function () {})
      );
    }

    if ("caches" in window) {
      jobs.push(
        caches.keys()
          .then(function (keys) {
            return Promise.all(keys.map(function (key) {
              return caches.delete(key);
            }));
          })
          .catch(function () {})
      );
    }

    return Promise.all(jobs);
  }

  document.documentElement.innerHTML = "<head><title>HelloTawil Updating</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f172a;color:#e2e8f0;font-family:Segoe UI,Arial,sans-serif}.box{max-width:520px;padding:28px;border:1px solid rgba(255,255,255,.14);border-radius:24px;background:rgba(255,255,255,.06);text-align:center;box-shadow:0 24px 80px rgba(0,0,0,.35)}h1{margin:0 0 10px;font-size:28px}p{margin:0;color:#94a3b8}</style></head><body><div class='box'><h1>Updating HelloTawil...</h1><p>Cleaning the old cached version automatically.</p></div></body>";

  clearCaches().then(function () {
    setTimeout(goFresh, 600);
  }).catch(goFresh);
}());
