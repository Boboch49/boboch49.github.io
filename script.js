(function () {
  'use strict';
  var root = document.documentElement;

  /* Contenu : tout vient de data/site.json. Le HTML de la page ne sert que de secours. */
  var select = document.getElementById('langue');
  var RELEASES = 'https://github.com/Boboch49/Smash-Makers/releases/';
  var Site = window.Site = { data: null, lang: 'fr', admin: false, blobs: {}, onRender: null };
  function each(sel, fn) { document.querySelectorAll(sel).forEach(fn); }
  function make(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* N'accepte que des adresses sûres (web, mail, ancre, fichier de assets/). */
  function safeUrl(u) {
    u = String(u || '').trim();
    return /^(https?:\/\/|mailto:|#)/i.test(u) || /^assets\/[\w.\-]+$/.test(u) ? u : '';
  }
  function asset(p) { p = String(p || ''); return /^assets\/[\w.\-]+$/.test(p) ? (Site.blobs[p] || p) : ''; }

  /* Ne garde que la mise en forme autorisée : gras, italique, souligné, couleurs, listes, liens. */
  function clean(html, blocks) {
    var src = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html').body, out = document.createElement('div');
    function color(e) {
      if (e.classList.contains('cyan')) return 'cyan';
      if (e.classList.contains('amber')) return 'amber';
      var c = ((e.getAttribute('color') || '') + ' ' + (e.style ? e.style.color : '')).toLowerCase().replace(/\s/g, '');
      return /#00d2ff|rgb\(0,210,255\)/.test(c) ? 'cyan' : /#ffaa00|#fa0\b|rgb\(255,170,0\)/.test(c) ? 'amber' : '';
    }
    function walk(from, to) {
      from.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1) return;
        var t = n.tagName, e = null, c;
        if (/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|SVG|MATH|NOSCRIPT)$/i.test(t)) return;
        if (t === 'B' || t === 'STRONG') e = make('strong');
        else if (t === 'I' || t === 'EM') e = make('em');
        else if (t === 'U') e = make('u');
        else if (t === 'BR') { to.appendChild(make('br')); return; }
        else if (t === 'UL' || t === 'OL') e = make('ul');
        else if (t === 'LI') e = make('li');
        else if (t === 'A') { if ((c = safeUrl(n.getAttribute('href')))) { e = make('a'); e.setAttribute('href', c); } }
        else if (t === 'FONT' || t === 'SPAN') { if ((c = color(n))) e = make('span', c); }
        else if (/^(P|DIV|H[1-6])$/.test(t)) {
          if (blocks) e = make('p');
          else if (to.hasChildNodes()) to.appendChild(make('br'));
        }
        if (e) { walk(n, e); if (e.hasChildNodes()) to.appendChild(e); } else walk(n, to);
      });
    }
    walk(src, out);
    if (blocks) {
      var run = null;
      Array.from(out.childNodes).forEach(function (n) {
        if (/^(P|UL)$/.test(n.nodeName)) { run = null; return; }
        if (!run) { if (n.nodeType === 3 && !n.nodeValue.trim()) return; run = make('p'); out.insertBefore(run, n); }
        run.appendChild(n);
      });
    }
    return out.innerHTML.replace(/&nbsp;(?=\S)/g, function (m, i, s) { return /\d$/.test(s.slice(0, i)) || /^[:;!?»%]/.test(s.slice(i + 6)) || /«$/.test(s.slice(0, i)) ? m : ' '; });
  }
  Site.clean = clean; Site.safeUrl = safeUrl; Site.asset = asset; Site.make = make; Site.each = each;

  /* Texte d'un projet dans la langue affichée, sinon anglais, sinon français, sinon la première disponible. */
  function pick(o) {
    o = o || {};
    var order = [Site.lang, 'en', 'fr'].concat(Object.keys(o));
    for (var i = 0; i < order.length; i++) if (o[order[i]]) return o[order[i]];
    return '';
  }
  Site.pick = pick;

  function renderProjects(t) {
    var box = document.getElementById('liste-projets'), n = 0;
    box.textContent = '';
    Site.data.projects.forEach(function (p) {
      if (!Site.admin && !pick(p.title)) return;
      n++;
      var card = make('article', 'card project'), body = make('div', 'pbody'), gal = make('div', 'gallery');
      card.dataset.project = p.id;
      p.images.forEach(function (im, i) {
        var g = make('img'); g.src = asset(im.src); g.alt = pick(im.alt); g.loading = 'lazy';
        if (im.w) { g.width = im.w; g.height = im.h; }
        g.dataset.gallery = i; gal.appendChild(g);
      });
      if (p.images.length || Site.admin) card.appendChild(gal);
      var h = make('h3'); h.dataset.field = 'title'; h.innerHTML = clean(pick(p.title)); body.appendChild(h);
      if (p.creator || Site.admin) {
        var by = make('p', 'badge'); by.appendChild(make('span', '', t.projectBy + ' '));
        var c = make('span', '', p.creator); c.dataset.field = 'creator'; by.appendChild(c); body.appendChild(by);
      }
      var d = make('div', 'rich'); d.dataset.field = 'desc'; d.innerHTML = clean(pick(p.desc), true); body.appendChild(d);
      var act = make('div', 'actions');
      p.buttons.forEach(function (b, i) {
        var u = safeUrl(b.url); if (!u && !Site.admin) return;
        var a = make('a', 'btn' + (b.kind === 'download' ? ' amber' : '')); a.href = Site.blobs[u] || u || '#';
        if (/^assets\//.test(u)) a.setAttribute('download', '');
        a.dataset.button = i;
        var s = make('span'); s.dataset.field = 'label'; s.innerHTML = clean(pick(b.label)) || (b.kind === 'download' ? t.btnDownload : t.btnGithub);
        a.appendChild(s); act.appendChild(a);
      });
      if (act.hasChildNodes() || Site.admin) body.appendChild(act);
      card.appendChild(body); box.appendChild(card);
    });
    document.getElementById('projets').hidden = document.getElementById('nav-projets').hidden = !n && !Site.admin;
  }

  function render() {
    var D = Site.data, t = D.texts[Site.lang], fr = D.texts.fr;
    function T(k) { return t[k] != null ? t[k] : fr[k] || ''; }
    root.lang = Site.lang;
    document.title = T('title');
    document.querySelector('meta[name=description]').content = T('description');
    each('[data-i18n]', function (e) { var k = e.dataset.i18n; if (t[k] != null || fr[k] != null) e.innerHTML = clean(T(k)); });
    each('[data-common]', function (e) { e.innerHTML = clean(D.common[e.dataset.common]); });
    each('[data-mirror]', function (e) { e.innerHTML = clean(D.common[e.dataset.mirror]); e.textContent = e.textContent; });
    each('[data-i18n-alt]', function (e) { e.alt = T(e.dataset.i18nAlt); });
    each('[data-i18n-label]', function (e) { e.setAttribute('aria-label', T(e.dataset.i18nLabel)); });
    each('[data-link]', function (e) { var u = safeUrl(D.links[e.dataset.link]); if (u) e.href = u; });
    each('[data-img]', function (e) {
      var i = D.images[e.dataset.img], s = i && asset(i.src);
      if (!s) return;
      if (e.getAttribute('src') !== s) e.src = s;
      e.width = i.w; e.height = i.h;
    });
    each('[data-video]', function (v) {
      var d = (D.videos || {})[v.dataset.video]; if (!d) return;
      var so = v.querySelector('source'), vs = asset(d.src), po = asset(d.poster.src);
      if (po && v.getAttribute('poster') !== po) v.poster = po;
      if (d.poster.w) { v.width = d.poster.w; v.height = d.poster.h; }
      if (vs && so.getAttribute('src') !== vs) { so.src = vs; v.load(); }
    });
    document.getElementById('fichier').textContent = decodeURIComponent((D.links.studio || '').split('/').pop());
    renderProjects({ projectBy: T('projectBy'), btnDownload: T('btnDownload'), btnGithub: T('btnGithub') });
    select.setAttribute('aria-label', T('language'));
    select.value = Site.lang;
    if (Site.onRender) Site.onRender();
  }
  Site.render = render;

  /* Langue : choix mémorisé, sinon langue du navigateur, sinon anglais. */
  function detect(dict) {
    var saved; try { saved = localStorage.getItem('langue'); } catch (e) {}
    if (dict[saved]) return saved;
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'fr'];
    for (var i = 0; i < list.length; i++) { var c = list[i].slice(0, 2).toLowerCase(); if (dict[c]) return c; }
    return 'en';
  }
  select.addEventListener('change', function () {
    if (!Site.data) return;
    Site.lang = select.value; render();
    try { localStorage.setItem('langue', select.value); } catch (e) {}
  });

  /* Le bouton du Studio suit la dernière Release, sauf si un autre lien a été choisi dans l'éditeur. */
  function followRelease() {
    if (String(Site.data.links.studio).indexOf(RELEASES) !== 0) return;
    fetch('https://api.github.com/repos/Boboch49/Smash-Makers/releases/latest')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (r) {
        var a = r && (r.assets || []).find(function (x) { return /\.exe$/i.test(x.name); });
        if (!a || a.browser_download_url.indexOf(RELEASES) !== 0 || Site.admin) return;
        document.getElementById('telecharger').href = a.browser_download_url;
        document.getElementById('fichier').textContent = a.name;
      }).catch(function () {});
  }

  /* L'éditeur n'est chargé que sur demande. */
  function openAdmin() {
    if (!Site.data) return;
    if (window.SiteAdmin) { window.SiteAdmin.open(); return; }
    if (document.getElementById('admin-js')) return;
    var l = make('link'); l.rel = 'stylesheet'; l.href = 'admin.css?v=2'; document.head.appendChild(l);
    var s = make('script'); s.id = 'admin-js'; s.src = 'admin.js?v=2'; s.onload = function () { window.SiteAdmin.open(); };
    document.body.appendChild(s);
  }
  document.getElementById('admin-ouvrir').addEventListener('click', openAdmin);

  fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      Site.data = d; Site.lang = detect(d.texts);
      render(); root.classList.remove('wait'); followRelease();
      if (new URLSearchParams(location.search).get('admin') === '1') openAdmin();
    })
    .catch(function () { root.classList.remove('wait'); });

  /* Vidéo 3D : tourne seule quand elle est à l'écran, sauf si le visiteur l'a mise en pause ou préfère moins d'animations. */
  (function () {
    var v = document.querySelector('[data-video=table3d]'), auto = false, stopped = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { v.autoplay = false; v.pause(); return; }
    if (!('IntersectionObserver' in window)) return;
    v.addEventListener('pause', function () { if (!auto && !document.hidden) stopped = true; auto = false; });
    v.addEventListener('play', function () { stopped = false; });
    new IntersectionObserver(function (e) {
      if (e[0].isIntersecting) { if (!stopped && v.paused) { var p = v.play(); if (p) p.catch(function () {}); } }
      else if (!v.paused) { auto = true; v.pause(); }
    }, { threshold: 0.25 }).observe(v);
  })();

  /* Terrain : la balle rebondit et le contour LED s'allume à l'impact, comme sur la table. */
  var cv = document.getElementById('terrain'), c = cv.getContext('2d');
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var W, H, leds = [], hits = [], raf = 0, last = 0, visible = true;
  var M = 13, ball = { x: 0, y: 0, vx: 1, vy: 0.62 }, L = 0, R = 0;

  function size() {
    var r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    var fx = W ? ball.x / W : 0.16, fy = H ? ball.y / H : 0.3;
    W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
    ball.x = fx * W; ball.y = fy * H; L = R = ball.y;
    leds = [];
    var nx = Math.round((W - 2 * M) / 13), ny = Math.round((H - 2 * M) / 13), i;
    for (i = 0; i <= nx; i++) { var x = M + (W - 2 * M) * i / nx; leds.push([x, M], [x, H - M]); }
    for (i = 1; i < ny; i++) { var y = M + (H - 2 * M) * i / ny; leds.push([M, y], [W - M, y]); }
    draw();
  }
  function step(dt) {
    var s = W * 0.3, pad = 46, top = 30;
    ball.x += ball.vx * s * dt; ball.y += ball.vy * s * dt;
    var tl = ball.vx < 0 ? ball.y : H / 2, tr = ball.vx > 0 ? ball.y : H / 2;
    L += (tl - L) * Math.min(1, dt * 6); R += (tr - R) * Math.min(1, dt * 6);
    if (ball.y < top && ball.vy < 0) { ball.vy *= -1; hits.push({ x: ball.x, y: M, t: 0 }); }
    if (ball.y > H - top && ball.vy > 0) { ball.vy *= -1; hits.push({ x: ball.x, y: H - M, t: 0 }); }
    if (ball.x < pad && ball.vx < 0) { ball.vx = 1; ball.vy = (ball.vy < 0 ? -1 : 1) * (0.4 + Math.random() * 0.4); hits.push({ x: M, y: ball.y, t: 0 }); }
    if (ball.x > W - pad && ball.vx > 0) { ball.vx = -1; ball.vy = (ball.vy < 0 ? -1 : 1) * (0.4 + Math.random() * 0.4); hits.push({ x: W - M, y: ball.y, t: 0 }); }
    hits.forEach(function (h) { h.t += dt; });
    hits = hits.filter(function (h) { return h.t < 1.3; });
  }
  function draw() {
    c.clearRect(0, 0, W, H);
    var reach = Math.max(180, W * 0.36);
    leds.forEach(function (p) {
      var a = 0.24;
      hits.forEach(function (h) {
        var d = Math.abs(p[0] - h.x) + Math.abs(p[1] - h.y), front = h.t * reach / 0.8;
        a = Math.max(a, (1 - h.t / 1.3) * Math.exp(-Math.pow((d - front) / 48, 2)), h.t < 0.35 ? (1 - h.t / 0.35) * Math.exp(-d / 40) : 0);
      });
      var col = p[0] < W / 2 ? '0,210,255' : '255,170,0';
      if (a > 0.35) { c.fillStyle = 'rgba(' + col + ',' + a * 0.28 + ')'; c.beginPath(); c.arc(p[0], p[1], 9, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(' + col + ',' + a + ')'; c.beginPath(); c.arc(p[0], p[1], 2.7, 0, 7); c.fill();
    });
    var ph = Math.max(44, H * 0.17), lim = function (y) { return Math.max(26 + ph / 2, Math.min(H - 26 - ph / 2, y)) - ph / 2; };
    c.fillStyle = '#00D2FF'; c.fillRect(28, lim(L), 8, ph);
    c.fillStyle = '#FFAA00'; c.fillRect(W - 36, lim(R), 8, ph);
    c.fillStyle = '#fff'; c.fillRect(ball.x - 6, ball.y - 6, 12, 12);
  }
  function loop(t) {
    step(Math.min(0.04, (t - last) / 1000 || 0)); last = t; draw();
    raf = requestAnimationFrame(loop);
  }
  function run() {
    cancelAnimationFrame(raf); raf = 0;
    if (visible && !still.matches && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } else draw();
  }
  size(); run();
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', run);
  if (still.addEventListener) still.addEventListener('change', run);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; run(); }).observe(cv);
})();
