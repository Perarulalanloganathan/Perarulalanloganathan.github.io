/* Shared behaviour: theme, scroll progress, reveals, live experience clock, live GitHub and PyPI data. */
(function () {
  var doc = document.documentElement;
  var GH_USER = 'Perarulalanloganathan';
  var FEATURED_REPO = 'tabledig';
  var PYPI_PACKAGE = 'tabledig';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* theme */
  try { var saved = localStorage.getItem('theme'); if (saved) doc.setAttribute('data-theme', saved); } catch (e) {}
  var tb = document.getElementById('theme');
  if (tb) tb.addEventListener('click', function () {
    var cur = doc.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var next = cur === 'dark' ? 'light' : 'dark';
    doc.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  /* scroll progress */
  var bar = document.getElementById('progress');
  if (bar) {
    var tick = false;
    var upd = function () {
      var h = doc.scrollHeight - innerHeight;
      bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0) + ')';
      tick = false;
    };
    addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* reveals: headings rise, cards then slide in from the sides */
  var rv = [].slice.call(document.querySelectorAll('.rv'));
  if (!('IntersectionObserver' in window) || reduce) {
    rv.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  }

  /* live experience clock, from real start dates */
  function span(from) {
    var n = new Date(), f = new Date(from + 'T00:00:00');
    var m = (n.getFullYear() - f.getFullYear()) * 12 + n.getMonth() - f.getMonth();
    if (n.getDate() < f.getDate()) m--;
    if (m < 0) m = 0;
    var y = Math.floor(m / 12), mo = m % 12, p = [];
    if (y) p.push(y + (y === 1 ? ' yr' : ' yrs'));
    if (mo || !y) p.push(mo + (mo === 1 ? ' mo' : ' mos'));
    return p.join(' ');
  }
  [].forEach.call(document.querySelectorAll('[data-since]'), function (el) { el.textContent = span(el.getAttribute('data-since')); });
  [].forEach.call(document.querySelectorAll('[data-until]'), function (el) {
    var gone = new Date() > new Date(el.getAttribute('data-until') + 'T23:59:59');
    el.textContent = el.getAttribute(gone ? 'data-expired' : 'data-valid');
  });
  [].forEach.call(document.querySelectorAll('[data-year]'), function (el) { el.textContent = new Date().getFullYear(); });

  /* live data helpers */
  function getJSON(url, key, ttl) {
    try {
      var c = JSON.parse(localStorage.getItem(key));
      if (c && Date.now() - c.t < ttl) return Promise.resolve(c.d);
    } catch (e) {}
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
      return d;
    });
  }
  function ago(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    var u = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's') + ' ago'; };
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    if (s < 86400 * 45) return u(Math.round(s / 86400), 'day');
    if (s < 86400 * 600) return u(Math.round(s / 86400 / 30), 'month');
    return u(Math.round(s / 86400 / 365), 'year');
  }
  function setLive(name, text) {
    [].forEach.call(document.querySelectorAll('[data-live="' + name + '"]'), function (el) {
      el.textContent = text;
      var p = el.closest('.pill'); if (p) p.hidden = false;
    });
  }
  var TTL = 3600 * 1000;

  getJSON('https://pypi.org/pypi/' + PYPI_PACKAGE + '/json', 'pypi-' + PYPI_PACKAGE, TTL)
    .then(function (d) { setLive('pypi', 'v' + d.info.version); }).catch(function () {});
  getJSON('https://api.github.com/repos/' + GH_USER + '/' + FEATURED_REPO, 'gh-repo-' + FEATURED_REPO, TTL)
    .then(function (d) {
      if (d.stargazers_count > 0) setLive('stars', String(d.stargazers_count));
      setLive('pushed', ago(d.pushed_at));
    }).catch(function () {});
  getJSON('https://api.github.com/repos/' + GH_USER + '/' + FEATURED_REPO + '/releases/latest', 'gh-rel-' + FEATURED_REPO, TTL)
    .then(function (d) { setLive('release', d.tag_name + ' · ' + ago(d.published_at)); }).catch(function () {});

  /* repositories tagged with the GitHub topic "portfolio" appear on their own */
  var grid = document.getElementById('gh-projects');
  if (grid) {
    getJSON('https://api.github.com/users/' + GH_USER + '/repos?per_page=100&sort=pushed', 'gh-repos', TTL).then(function (repos) {
      var list = repos.filter(function (r) {
        return !r.fork && !r.archived && r.name.toLowerCase() !== FEATURED_REPO && (r.topics || []).indexOf('portfolio') > -1;
      }).sort(function (a, b) { return new Date(b.pushed_at) - new Date(a.pushed_at); });
      if (!list.length) return;
      var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      grid.innerHTML = list.map(function (r, i) {
        var tags = [r.language].concat((r.topics || []).filter(function (t) { return t !== 'portfolio'; })).filter(Boolean).slice(0, 5);
        return '<article class="card rv in" style="--d:' + (i * 0.08) + 's"><h3><a href="' + esc(r.html_url) + '">' + esc(r.name) + '</a></h3>' +
          '<p>' + esc(r.description || 'Open-source project.') + '</p>' +
          '<ul class="tags">' + tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          '<div class="meta">updated ' + ago(r.pushed_at) + (r.stargazers_count ? ' · ★ ' + r.stargazers_count : '') +
          (r.homepage ? ' · <a href="' + esc(r.homepage) + '">live</a>' : '') + '</div></article>';
      }).join('');
      var wrap = document.getElementById('gh-wrap'); if (wrap) wrap.hidden = false;
    }).catch(function () {});
  }

  /* cursor spotlight on cards */
  document.addEventListener('pointermove', function (e) {
    var el = e.target.closest && e.target.closest('.card,.cc,.feat,.cfeat,.stat');
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  /* neural-network canvas behind the hero */
  var cv = document.getElementById('net');
  if (cv && !reduce && cv.getContext) {
    var ctx = cv.getContext('2d'), W, H, pts = [], vis = true, mouse = { x: -999, y: -999 };
    var size = function () {
      var r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      var n = Math.round(Math.min(70, W * H / 16000)); pts = [];
      for (var k = 0; k < n; k++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35 });
    };
    size(); addEventListener('resize', size);
    cv.parentElement.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    new IntersectionObserver(function (es) { vis = es[0].isIntersecting; }).observe(cv);
    (function loop() {
      requestAnimationFrame(loop); if (!vis) return;
      ctx.clearRect(0, 0, W, H);
      for (var a = 0; a < pts.length; a++) {
        var p = pts[a]; p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1;
        for (var b = a + 1; b < pts.length; b++) {
          var q = pts[b], dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
          if (d2 < 15000) { ctx.strokeStyle = 'rgba(108,99,255,' + (0.28 * (1 - d2 / 15000)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
        var mx = p.x - mouse.x, my = p.y - mouse.y, md = mx * mx + my * my;
        if (md < 26000) { ctx.strokeStyle = 'rgba(0,210,255,' + (0.45 * (1 - md / 26000)) + ')'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
        ctx.fillStyle = a % 3 ? 'rgba(162,155,254,.8)' : 'rgba(0,210,255,.9)';
        ctx.beginPath(); ctx.arc(p.x, p.y, a % 3 ? 1.6 : 2.2, 0, 6.3); ctx.fill();
      }
    })();
  }

  /* rotating role line: type, hold, erase, next */
  var role = document.getElementById('role');
  if (role && !reduce) {
    var roles = role.getAttribute('data-roles').split('|'), ri = 0, ci = roles[0].length, mode = 'hold', wait = 40;
    setInterval(function () {
      if (mode === 'hold') { if (--wait <= 0) mode = 'erase'; return; }
      if (mode === 'erase') { ci--; if (ci <= 0) { ri = (ri + 1) % roles.length; mode = 'type'; } }
      else { ci++; if (ci >= roles[ri].length) { mode = 'hold'; wait = 40; } }
      role.textContent = roles[ri].slice(0, Math.max(0, ci));
    }, 55);
  }

  /* copy buttons */
  [].forEach.call(document.querySelectorAll('[data-copy]'), function (b) {
    b.addEventListener('click', function () {
      var done = function (t) { var o = b.textContent; b.textContent = t; setTimeout(function () { b.textContent = o; }, 1600); };
      try { navigator.clipboard.writeText(b.getAttribute('data-copy')).then(function () { done('Copied'); }, function () { done('Select text'); }); }
      catch (e) { done('Select text'); }
    });
  });
})();
