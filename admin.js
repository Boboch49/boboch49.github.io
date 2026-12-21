/* Éditeur visuel du site. Chargé uniquement quand on ouvre l'Admin. */
(function () {
  'use strict';
  var REPO = 'Boboch49/boboch49.github.io', BRANCH = 'main', FILE = 'data/site.json';
  var API = 'https://api.github.com/', KEY = 'arcade-admin-token', MAX = 25 * 1024 * 1024;
  var Site = window.Site, make = Site.make;
  var token = '', user = null, baseSha = '', baseline = '', files = {}, dirty = false, busy = false;
  var bar, tools, status, langInfo, publishBtn, current = null, saved = null;

  /* ---------- Petits outils ---------- */
  function store(v) { try { if (v == null) return localStorage.getItem(KEY) || ''; if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} return ''; }
  function button(text, cls, fn, title) { var b = make('button', cls, text); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.addEventListener('click', fn); return b; }
  function langName() { var s = document.getElementById('langue'); return s.options[s.selectedIndex].text; }
  function say(text, kind) { status.textContent = text; status.className = 'adm-status' + (kind ? ' ' + kind : ''); }
  function touch() { dirty = true; publishBtn.disabled = false; say('Modifications non publiées'); }
  function project(e) { var c = e.closest('[data-project]'); return c && Site.data.projects.find(function (p) { return p.id === c.dataset.project; }); }

  function dialog(title, content, actions) {
    return new Promise(function (done) {
      var d = make('dialog', 'adm adm-dialog'), result = null, h = make('h2', '', title), f = make('div', 'adm-actions');
      d.appendChild(h); content.forEach(function (n) { d.appendChild(n); });
      actions.forEach(function (a) {
        f.appendChild(button(a.text, 'adm-btn ' + (a.cls || ''), function () {
          if (!a.run) { result = a.value; d.close(); return; }
          Promise.resolve(a.run()).then(function (r) { if (r !== false) { result = r; d.close(); } });
        }));
      });
      d.appendChild(f);
      d.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file') { e.preventDefault(); f.querySelector('.main').click(); }
      });
      d.addEventListener('close', function () { d.remove(); done(result); });
      document.body.appendChild(d); d.showModal();
    });
  }
  function field(label, value, type) {
    var l = make('label', 'adm-field'), i = make('input'); i.type = type || 'text'; i.value = value || ''; i.autocomplete = 'off'; i.spellcheck = false;
    l.appendChild(make('span', '', label)); l.appendChild(i); l.input = i; return l;
  }

  /* ---------- GitHub ---------- */
  function gh(path, opt) {
    opt = opt || {};
    return fetch(API + path, {
      method: opt.method || 'GET', cache: 'no-store',
      headers: Object.assign({ Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token }, opt.body ? { 'Content-Type': 'application/json' } : {}),
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.ok) return r.json();
      var e = new Error(r.status === 401 ? 'Token refusé par GitHub : il est faux ou expiré.'
        : r.status === 403 || r.status === 404 ? "Ce token n'a pas le droit d'écrire dans " + REPO + '. Vérifie « Contents : Read and write ».'
        : 'GitHub a répondu par une erreur (' + r.status + ').');
      e.status = r.status; throw e;
    }, function () { throw new Error('Connexion à GitHub impossible. Vérifie ta connexion Internet.'); });
  }
  function repo(path, opt) { return gh('repos/' + REPO + '/' + path, opt); }
  function readSite(ref) {
    return repo('contents/' + FILE + '?ref=' + encodeURIComponent(ref)).then(function (f) {
      var bin = atob(f.content.replace(/\s/g, ''));
      return { sha: f.sha, data: JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); }))) };
    });
  }
  /* Vérifie le token, le droit d'écriture (un bloc vide, sans effet sur le site), puis lit la dernière version publiée. */
  function connect(t) {
    token = t;
    return gh('user').then(function (u) { user = u; return repo('git/blobs', { method: 'POST', body: { content: '', encoding: 'utf-8' } }); })
      .then(function () { return readSite(BRANCH); })
      .then(function (s) { baseSha = s.sha; baseline = JSON.stringify(s.data); Site.data = s.data; });
  }

  /* ---------- Connexion ---------- */
  function login(message) {
    var f = field('Token GitHub', '', 'password'), err = make('p', 'adm-error', message || ''), ol = make('ol', 'adm-steps');
    f.input.placeholder = 'github_pat_…'; err.setAttribute('role', 'alert');
    var a = make('a', '', 'Créer un token GitHub'); a.href = 'https://github.com/settings/personal-access-tokens/new'; a.target = '_blank'; a.rel = 'noopener noreferrer';
    function step(parts) { var li = make('li'); parts.forEach(function (p) { li.appendChild(typeof p === 'string' ? document.createTextNode(p) : p); }); ol.appendChild(li); }
    step(['Ouvre ', a, '.']);
    step(['Choisis ', make('strong', '', 'Only select repositories'), ', puis sélectionne uniquement ', make('strong', '', 'boboch49.github.io'), '.']);
    step(['Dans ', make('strong', '', 'Repository permissions'), ', mets ', make('strong', '', 'Contents'), ' sur ', make('strong', '', 'Read and write'), ', génère le token et colle-le ici.']);
    var note = make('p', 'adm-note', 'Le token reste dans ce navigateur. Il n’est jamais enregistré dans le dépôt.');
    return dialog('Connexion à l’éditeur', [f, err, ol, note], [
      { text: 'Annuler', value: false },
      { text: 'Se connecter', cls: 'main', run: function () {
        var t = f.input.value.trim();
        if (!t) { err.textContent = 'Colle ton token dans le champ.'; return false; }
        err.textContent = 'Vérification…';
        return connect(t).then(function () { store(t); return true; }, function (e) { err.textContent = e.message; return false; });
      } }
    ]);
  }
  function open() {
    if (Site.admin || busy) return;
    var t = store(); busy = true;
    var p = t ? connect(t).then(function () { return true; }, function (e) { if (e.status === 401) store(''); return login(e.message); }) : login();
    p.then(function (ok) { busy = false; if (ok) start(); });
  }

  /* ---------- Mode édition ---------- */
  function start() {
    Site.admin = true; dirty = false; files = {};
    document.documentElement.classList.add('admin');
    buildBar(); buildTools();
    try { document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    Site.onRender = decorate; Site.render();
    say('Clique sur un texte ou une image pour le modifier');
  }
  function stop() {
    Site.admin = false; Site.onRender = null; current = null;
    document.documentElement.classList.remove('admin');
    bar.remove(); tools.remove();
    Site.each('[contenteditable]', function (e) { e.removeAttribute('contenteditable'); e.removeAttribute('data-ph'); e.removeAttribute('role'); e.removeAttribute('aria-label'); });
    Site.each('[data-img]', function (e) { e.removeAttribute('tabindex'); });
    Site.each('.adm-ui', function (e) { e.remove(); });
    Site.data = JSON.parse(baseline); Site.render();
    if (new URLSearchParams(location.search).has('admin')) history.replaceState(null, '', location.pathname);
  }
  function quit() {
    if (busy) return;
    if (!dirty) { stop(); return; }
    dialog('Quitter sans publier ?', [make('p', '', 'Tes modifications non publiées seront perdues.')], [
      { text: 'Continuer à modifier', value: false }, { text: 'Tout annuler et quitter', cls: 'danger main', value: true }
    ]).then(function (ok) { if (ok) stop(); });
  }

  function buildBar() {
    bar = make('div', 'adm adm-bar'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Éditeur du site');
    var info = make('div', 'adm-info'); langInfo = make('strong'); status = make('span', 'adm-status'); status.setAttribute('role', 'status');
    info.appendChild(langInfo); info.appendChild(status);
    publishBtn = button('Enregistrer et publier sur GitHub', 'adm-btn main', publish); publishBtn.disabled = true;
    bar.appendChild(info);
    bar.appendChild(button('+ Ajouter un projet', 'adm-btn add', addProject));
    var q = button('Annuler / Quitter', 'adm-btn quit', quit); q.appendChild(make('span', '', ' le mode Admin')); bar.appendChild(q);
    bar.appendChild(publishBtn);
    bar.appendChild(button('Oublier le token', 'adm-link forget', function () { store(''); say('Token effacé de ce navigateur. Il sera redemandé à la prochaine ouverture.'); }));
    document.body.appendChild(bar);
  }

  /* Le <span class="cyan"> enregistré devient une couleur modifiable par la barre d'outils. */
  function toEdit(html, blocks) {
    var d = make('div'); d.innerHTML = Site.clean(html, blocks);
    d.querySelectorAll('span.cyan,span.amber').forEach(function (s) {
      var f = make('font'); f.setAttribute('color', s.className === 'cyan' ? '#00D2FF' : '#FFAA00');
      while (s.firstChild) f.appendChild(s.firstChild); s.replaceWith(f);
    });
    return d.innerHTML;
  }

  /* Où est rangé le texte d'un élément. */
  function slot(e) {
    var L = Site.lang, D = Site.data, p, o;
    if (e.dataset.i18n) return { get: function () { var v = D.texts[L][e.dataset.i18n]; return v == null ? D.texts.fr[e.dataset.i18n] : v; }, set: function (v) { D.texts[L][e.dataset.i18n] = v; } };
    if (e.dataset.common) return { get: function () { return D.common[e.dataset.common]; }, set: function (v) { D.common[e.dataset.common] = v; } };
    p = project(e); if (!p) return null;
    if (e.dataset.field === 'creator') return { plain: true, get: function () { return p.creator; }, set: function (v) { p.creator = v; }, ph: 'Nom du créateur' };
    if (e.dataset.field === 'label') { var b = p.buttons[+e.closest('[data-button]').dataset.button]; o = b.label; return { get: function () { return o[L] || (Site.pick(o) ? '' : defaultLabel(b)); }, set: function (v) { if (v && v !== defaultLabel(b)) o[L] = v; else delete o[L]; }, ph: Site.pick(o) || defaultLabel(b) }; }
    o = p[e.dataset.field];
    return { blocks: e.dataset.field === 'desc', get: function () { return o[L] || ''; }, set: function (v) { if (v) o[L] = v; else delete o[L]; }, ph: strip(Site.pick(o)) || (e.dataset.field === 'desc' ? 'Description du projet' : 'Titre du projet') };
  }
  function defaultLabel(b) { return Site.data.texts[Site.lang][b.kind === 'download' ? 'btnDownload' : 'btnGithub'] || ''; }
  function strip(h) { var d = make('div'); d.innerHTML = Site.clean(h); return d.textContent; }

  function decorate() {
    langInfo.textContent = 'Langue modifiée : ' + langName();
    tools.hidden = true; current = null;
    Site.each('[data-i18n],[data-common],[data-field]', function (e) {
      if (e.closest('.skip')) return;
      var s = slot(e); if (!s) return;
      e.contentEditable = 'true'; e.setAttribute('role', 'textbox');
      if (s.plain) e.textContent = s.get() || ''; else e.innerHTML = toEdit(s.get(), s.blocks);
      if (s.ph) { e.dataset.ph = s.ph; e.setAttribute('aria-label', s.ph); }
      var a = e.closest('a'); if (a) a.draggable = false;
    });
    Site.each('[data-img],[data-gallery]', function (i) { i.tabIndex = 0; i.draggable = false; });
    Site.each('[data-video]', function (v) {
      if (!v.parentNode.querySelector('.adm-video')) v.after(button('Remplacer la vidéo', 'adm-ui adm-mini adm-video', function () { editVideo(v.dataset.video); }));
    });
    Site.each('[data-project]', projectControls);
    Site.each('#telecharger', function (a) { if (Site.safeUrl(Site.data.links.studio)) a.href = Site.data.links.studio; });
  }

  /* ---------- Saisie ---------- */
  function host(n) { n = n && (n.nodeType === 1 ? n : n.parentElement); return n && n.closest ? n.closest('[contenteditable=true]') : null; }
  function multi(e) { return /^(P|DD|DIV)$/.test(e.tagName); }
  function onInput(ev) {
    var e = host(ev.target), s = e && Site.admin && slot(e); if (!s) return;
    if (!e.textContent.trim() && !e.querySelector('li')) e.innerHTML = '';
    s.set(s.plain ? e.textContent.trim() : Site.clean(e.innerHTML, s.blocks).trim());
    if (e.dataset.common) Site.each('[data-mirror="' + e.dataset.common + '"]', function (m) { m.textContent = e.textContent; });
    touch(); place();
  }
  function onKey(ev) {
    if (!Site.admin) return;
    var img = ev.target.closest && ev.target.closest('[data-img],[data-gallery]');
    if (img && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); editImage(img); return; }
    var e = host(ev.target); if (!e) return;
    if (ev.key === 'Escape') { e.blur(); tools.hidden = true; }
    if (ev.key === 'k' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); link(); }
    if (ev.key === 'Enter' && !inList() && !(e.dataset.field === 'desc')) {
      ev.preventDefault(); if (multi(e)) document.execCommand('insertLineBreak');
    }
  }
  function inList() { var s = getSelection(), n = s.anchorNode; n = n && (n.nodeType === 1 ? n : n.parentElement); return !!(n && n.closest('li') && host(n) && host(n).contains(n.closest('li'))); }
  function onPaste(ev) {
    var e = Site.admin && host(ev.target); if (!e) return;
    ev.preventDefault();
    var f = ev.clipboardData.files, t = ev.clipboardData.getData('text/plain');
    if (!t && f.length && project(e)) { addGallery(project(e), f); return; }
    if (!multi(e)) t = t.replace(/\s+/g, ' ');
    document.execCommand('insertText', false, t);
  }
  function onClick(ev) {
    if (!Site.admin || ev.target.closest('.adm,.adm-ui')) return;
    var img = ev.target.closest('[data-img],[data-gallery]');
    if (img) { ev.preventDefault(); editImage(img); return; }
    if (ev.target.closest('a')) ev.preventDefault();
  }

  /* ---------- Barre d'outils flottante ---------- */
  function buildTools() {
    tools = make('div', 'adm adm-tools'); tools.hidden = true; tools.setAttribute('role', 'toolbar'); tools.setAttribute('aria-label', 'Mise en forme');
    function t(text, cls, title, fn, cmd) {
      var b = button(text, cls, function () { fn(); refresh(); }, title); if (cmd) b.dataset.cmd = cmd;
      tools.appendChild(b); return b;
    }
    function ex(c, v) { return function () { document.execCommand(c, false, v); }; }
    t('G', 'b', 'Gras', ex('bold'), 'bold');
    t('I', 'i', 'Italique', ex('italic'), 'italic');
    t('S', 'u', 'Souligné', ex('underline'), 'underline');
    t('A', 'cy', 'Couleur cyan', ex('foreColor', '#00D2FF'));
    t('A', 'am', 'Couleur ambre', ex('foreColor', '#FFAA00'));
    t('• Liste', 'list', 'Liste à puces', ex('insertUnorderedList'), 'insertUnorderedList');
    t('Lien', 'lk', 'Insérer un lien', link);
    t('Effacer', 'rm', 'Effacer la mise en forme', function () { document.execCommand('removeFormat'); document.execCommand('unlink'); });
    tools.addEventListener('mousedown', function (e) { e.preventDefault(); });
    document.body.appendChild(tools);
  }
  function refresh() {
    tools.querySelectorAll('[data-cmd]').forEach(function (b) { var on = false; try { on = document.queryCommandState(b.dataset.cmd); } catch (e) {} b.setAttribute('aria-pressed', String(on)); });
    place();
  }
  function outerLink(e) { return e && e.closest('[data-link],[data-button]'); }
  function onSelect() {
    if (!Site.admin) return;
    var s = getSelection(), e = s.rangeCount && host(s.anchorNode);
    if (document.querySelector('dialog[open]')) return;
    if (!e || !e.contains(s.focusNode)) { tools.hidden = true; current = null; return; }
    current = e; saved = s.getRangeAt(0).cloneRange();
    var a = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
    tools.hidden = s.isCollapsed && !outerLink(e) && !a.closest('[contenteditable] a');
    tools.querySelector('.list').hidden = !multi(e) || !!outerLink(e);
    tools.querySelector('.lk').textContent = outerLink(e) ? 'Lien du bouton' : 'Lien';
    if (!tools.hidden) refresh();
  }
  function place() {
    if (!tools || tools.hidden || !current) return;
    var s = getSelection(), r = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0).getBoundingClientRect() : current.getBoundingClientRect();
    var w = tools.offsetWidth, h = tools.offsetHeight, top = r.top - h - 10, min = document.querySelector('.bar').offsetHeight + 4;
    if (top < min || matchMedia('(pointer:coarse)').matches) top = r.bottom + 12;
    tools.style.top = Math.max(min, Math.min(innerHeight - bar.offsetHeight - h - 8, top)) + 'px';
    tools.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  }
  function normal(u) { u = u.trim(); if (u && !/^(https?:|mailto:|#|assets\/)/i.test(u)) u = /^[^\s@\/]+@[^\s@]+\.\w+$/.test(u) ? 'mailto:' + u : 'https://' + u; return Site.safeUrl(u) && !/\s/.test(u) ? u : ''; }

  function link() {
    var e = current; if (!e) return;
    var outer = outerLink(e);
    if (outer) { editTarget(outer); return; }
    var range = saved, n = range.startContainer; n = n.nodeType === 1 ? n : n.parentElement;
    var a = n.closest('a'); if (a && !e.contains(a)) a = null;
    if (!a && range.collapsed) return;
    var f = field('Adresse du lien', a ? a.getAttribute('href') : ''), err = make('p', 'adm-error'); f.input.placeholder = 'https://';
    var acts = [{ text: 'Annuler', value: null }];
    if (a) acts.push({ text: 'Retirer le lien', value: { remove: true } });
    acts.push({ text: 'Valider', cls: 'main', run: function () { var u = normal(f.input.value); if (!u) { err.textContent = 'Cette adresse n’est pas valable.'; return false; } return { url: u }; } });
    dialog(a ? 'Modifier le lien' : 'Insérer un lien', [f, err], acts).then(function (r) {
      e.focus(); if (!r) return;
      if (a) { range = document.createRange(); range.selectNodeContents(a); }
      var s = getSelection(); s.removeAllRanges(); s.addRange(range);
      document.execCommand(r.remove ? 'unlink' : 'createLink', false, r.url);
      onInput({ target: e });
    });
  }
  /* Adresse d'un bouton, ou fichier envoyé depuis le PC. */
  function editTarget(a) {
    var p = project(a), b = p && p.buttons[+a.dataset.button], key = a.dataset.link, chosen = null;
    var f = field('Adresse du bouton', b ? b.url : Site.data.links[key]), err = make('p', 'adm-error'), up = field('Ou un fichier de ton PC (ZIP, PDF, STL, UF2…)', '', 'file');
    f.input.placeholder = 'https://'; up.input.accept = '.zip,.pdf,.stl,.step,.3mf,.uf2,.bin,.hex,.exe,.7z';
    up.input.addEventListener('change', function () { chosen = up.input.files[0] || null; err.textContent = chosen ? 'Fichier choisi : ' + chosen.name : ''; });
    var acts = [{ text: 'Annuler', value: null }];
    if (b) acts.push({ text: 'Supprimer le bouton', cls: 'danger', value: { del: true } });
    acts.push({ text: 'Valider', cls: 'main', run: function () {
      if (chosen) {
        var m = chosen.name.match(/\.(zip|pdf|stl|step|3mf|uf2|bin|hex|exe|7z)$/i);
        if (!m) { err.textContent = 'Ce type de fichier n’est pas accepté.'; return false; }
        if (chosen.size > MAX) { err.textContent = 'Fichier trop lourd : 25 Mo au maximum.'; return false; }
        return { url: addFile(chosen, chosen.name, m[1].toLowerCase()) };
      }
      var u = normal(f.input.value); if (!u) { err.textContent = 'Cette adresse n’est pas valable.'; return false; } return { url: u };
    } });
    dialog('Lien du bouton', [f, up, err], acts).then(function (r) {
      if (!r) return;
      if (r.del) p.buttons.splice(+a.dataset.button, 1); else if (b) b.url = r.url; else Site.data.links[key] = r.url;
      touch(); Site.render();
    });
  }

  /* ---------- Fichiers et images ---------- */
  function addFile(blob, name, ext) {
    var base = name.replace(/\.[^.]*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'fichier';
    var path = 'assets/' + base + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + '.' + ext;
    files[path] = blob; Site.blobs[path] = URL.createObjectURL(blob); return path;
  }
  function toBlob(c, type, q) { return new Promise(function (ok) { c.toBlob(ok, type, q); }); }
  /* Les photos sont ramenées à 1920 px et réenregistrées, ce qui retire aussi la position GPS. Les GIF restent intacts. */
  function prepare(file) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return Promise.reject(new Error('Choisis une image PNG, JPG, WebP ou GIF.'));
    if (file.size > MAX) return Promise.reject(new Error('Image trop lourde : 25 Mo au maximum.'));
    return createImageBitmap(file).then(function (b) {
      if (file.type === 'image/gif') return { blob: file, w: b.width, h: b.height, ext: 'gif', name: file.name };
      var k = Math.min(1, 1920 / Math.max(b.width, b.height)), c = make('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      var png = file.type === 'image/png', type = png ? 'image/png' : 'image/jpeg';
      if (file.type === 'image/webp') type = 'image/webp';
      return toBlob(c, type, 0.86).then(function (o) { return { blob: o, w: c.width, h: c.height, ext: { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[o.type], name: file.name }; });
    }, function () { throw new Error('Cette image est illisible.'); });
  }
  function editImage(img, file) {
    var key = img.dataset.img, p = key ? null : project(img), idx = p ? +img.dataset.gallery : -1, item = p ? p.images[idx] : Site.data.images[key];
    var altKey = img.dataset.i18nAlt, ready = null, L = Site.lang;
    var drop = make('label', 'adm-drop'), view = make('img'), inp = make('input'), err = make('p', 'adm-error');
    view.src = Site.asset(item.src); view.alt = ''; inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
    drop.appendChild(view); drop.appendChild(make('span', '', 'Dépose une image ici, ou clique pour la choisir')); drop.appendChild(inp);
    function take(f) {
      if (!f) return; err.textContent = 'Préparation…';
      prepare(f).then(function (r) { ready = r; view.src = URL.createObjectURL(r.blob); err.textContent = ''; }, function (e) { err.textContent = e.message; });
    }
    inp.addEventListener('change', function () { take(inp.files[0]); });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    var body = [drop, err], alt = null, acts = [{ text: 'Annuler', value: null }];
    if (altKey || p) { alt = field('Description pour les malvoyants', altKey ? Site.data.texts[L][altKey] : (item.alt || {})[L]); body.push(alt); }
    if (p) {
      if (idx > 0) acts.push({ text: 'Déplacer avant', value: { move: -1 } });
      if (idx < p.images.length - 1) acts.push({ text: 'Déplacer après', value: { move: 1 } });
      acts.push({ text: 'Supprimer', cls: 'danger', value: { del: true } });
    }
    acts.push({ text: 'Valider', cls: 'main', value: { ok: true } });
    if (file) take(file);
    dialog('Remplacer l’image', body, acts).then(function (r) {
      if (!r) return;
      if (r.del) p.images.splice(idx, 1);
      else if (r.move) p.images.splice(idx + r.move, 0, p.images.splice(idx, 1)[0]);
      else {
        if (ready) { item.src = addFile(ready.blob, ready.name, ready.ext); item.w = ready.w; item.h = ready.h; }
        if (alt) { var v = alt.input.value.trim(); if (altKey) Site.data.texts[L][altKey] = v; else { item.alt = item.alt || {}; if (v) item.alt[L] = v; else delete item.alt[L]; } }
      }
      touch(); Site.render();
    });
  }
  function addGallery(p, list) {
    say('Préparation des images…');
    Promise.all(Array.from(list).map(function (f) { return prepare(f).then(function (r) { return r; }, function (e) { return { error: e.message }; }); })).then(function (rs) {
      var bad = null;
      rs.forEach(function (r) { if (r.error) bad = r.error; else p.images.push({ src: addFile(r.blob, r.name, r.ext), w: r.w, h: r.h, alt: {} }); });
      touch(); Site.render(); if (bad) say(bad, 'bad');
    });
  }
  function editVideo(key) {
    var f = field('Vidéo MP4 (25 Mo au maximum)', '', 'file'), err = make('p', 'adm-error'); f.input.accept = 'video/mp4';
    dialog('Remplacer la vidéo', [f, err], [{ text: 'Annuler', value: null }, { text: 'Valider', cls: 'main', run: function () {
      var v = f.input.files[0];
      if (!v || v.type !== 'video/mp4') { err.textContent = 'Choisis un fichier MP4.'; return false; }
      if (v.size > MAX) { err.textContent = 'Vidéo trop lourde : 25 Mo au maximum.'; return false; }
      err.textContent = 'Préparation…';
      return poster(v).then(function (img) { return { v: v, img: img }; }, function () { err.textContent = 'Cette vidéo est illisible par le navigateur.'; return false; });
    } }]).then(function (r) {
      if (!r) return;
      Site.data.videos[key] = { src: addFile(r.v, r.v.name, 'mp4'), poster: { src: addFile(r.img.blob, r.v.name, 'jpg'), w: r.img.w, h: r.img.h } };
      touch(); Site.render();
    });
  }
  /* Image d'attente prise au début de la vidéo. */
  function poster(file) {
    return new Promise(function (ok, no) {
      var v = document.createElement('video'), u = URL.createObjectURL(file); v.muted = true; v.preload = 'auto';
      v.onerror = no; v.onloadeddata = function () { v.currentTime = Math.min(1, v.duration / 2); };
      v.onseeked = function () { var c = make('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); URL.revokeObjectURL(u); toBlob(c, 'image/jpeg', 0.85).then(function (b) { ok({ blob: b, w: c.width, h: c.height }); }); };
      v.src = u;
    });
  }
  function hasFiles(e) { return e.dataTransfer && Array.from(e.dataTransfer.types).indexOf('Files') >= 0; }
  function onDrag(e) {
    if (!Site.admin) return;
    if (!hasFiles(e)) { if (e.type === 'drop' && host(e.target)) e.preventDefault(); return; }
    e.preventDefault();
    Site.each('.adm-over', function (x) { x.classList.remove('adm-over'); });
    if (e.target.closest('dialog')) return;
    var img = e.target.closest('[data-img],[data-gallery]'), card = e.target.closest('[data-project]'), z = img || card;
    if (e.type === 'dragover') { if (z) z.classList.add('adm-over'); return; }
    if (e.type !== 'drop') return;
    if (img && e.dataTransfer.files.length === 1) editImage(img, e.dataTransfer.files[0]);
    else if (card) addGallery(project(card), e.dataTransfer.files);
    else say('Dépose le fichier sur une image ou sur un projet.', 'bad');
  }

  /* ---------- Projets ---------- */
  function addProject() {
    var p = { id: 'p' + Date.now().toString(36), title: {}, creator: '', desc: {}, images: [], buttons: [{ kind: 'download', label: {}, url: '' }, { kind: 'github', label: {}, url: '' }] };
    Site.data.projects.push(p); touch(); Site.render();
    var c = document.querySelector('[data-project="' + p.id + '"]');
    c.scrollIntoView({ block: 'center' }); c.querySelector('[data-field=title]').focus({ preventScroll: true });
  }
  function projectControls(card) {
    var list = Site.data.projects, p = project(card), i = list.indexOf(p), row = make('div', 'adm-ui adm-row');
    function move(d) { return function () { list.splice(i, 1); list.splice(i + d, 0, p); touch(); Site.render(); document.querySelector('[data-project="' + p.id + '"]').scrollIntoView({ block: 'center' }); }; }
    var up = button('↑ Monter', 'adm-mini', move(-1)), down = button('↓ Descendre', 'adm-mini', move(1)); up.disabled = i === 0; down.disabled = i === list.length - 1;
    row.appendChild(up); row.appendChild(down);
    row.appendChild(button('Supprimer', 'adm-mini danger', function () {
      dialog('Supprimer ce projet ?', [make('p', '', '« ' + (strip(Site.pick(p.title)) || 'Projet sans titre') + ' » sera retiré du site à la prochaine publication.')], [{ text: 'Garder', value: false }, { text: 'Supprimer', cls: 'danger main', value: true }])
        .then(function (ok) { if (ok) { list.splice(list.indexOf(p), 1); touch(); Site.render(); } });
    }));
    card.prepend(row);
    var tile = make('label', 'adm-ui adm-tile'), inp = make('input'); inp.type = 'file'; inp.multiple = true; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
    inp.addEventListener('change', function () { if (inp.files.length) addGallery(p, inp.files); });
    tile.appendChild(make('span', '', '+ Ajouter des images ou GIF')); tile.appendChild(inp); card.querySelector('.gallery').appendChild(tile);
    var act = card.querySelector('.actions');
    p.buttons.forEach(function (b, n) { if (!Site.safeUrl(b.url)) act.querySelector('[data-button="' + n + '"]').classList.add('adm-nolink'); });
    [['+ Téléchargement', 'download'], ['+ Lien GitHub', 'github']].forEach(function (k) {
      act.appendChild(button(k[0], 'adm-ui adm-mini', function () { p.buttons.push({ kind: k[1], label: {}, url: '' }); touch(); Site.render(); }));
    });
    act.querySelectorAll('[data-button]').forEach(function (a) { var g = make('span', 'adm-pair'); a.before(g); g.appendChild(a); g.appendChild(button('Régler le lien', 'adm-ui adm-mini', function () { editTarget(a); })); });
  }

  /* ---------- Publication : un seul commit avec le contenu et les fichiers ---------- */
  function base64(blob) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result.split(',')[1]); }; r.onerror = no; r.readAsDataURL(blob); }); }
  function publish() {
    if (busy || !dirty) return;
    if (Site.data.projects.some(function (p) { return !Site.pick(p.title); })) { say('Donne un titre à chaque projet avant de publier.', 'bad'); return; }
    var json = JSON.stringify(Site.data, null, 1) + '\n', used = Object.keys(files).filter(function (f) { return json.indexOf('"' + f + '"') >= 0 || json.indexOf(f) >= 0; });
    var head, commit; busy = true; lock(true); say('Publication…');
    repo('git/ref/heads/' + BRANCH).then(function (r) { head = r.object.sha; return Promise.all([repo('git/commits/' + head), readSite(head)]); })
      .then(function (r) {
        commit = r[0];
        if (r[1].sha === baseSha) return true;
        return dialog('Le site a changé entre-temps', [make('p', '', 'Une autre version a été publiée depuis l’ouverture de l’éditeur. Publier maintenant remplacera ses textes et ses projets.')], [{ text: 'Ne pas publier', cls: 'main', value: false }, { text: 'Remplacer', cls: 'danger', value: true }]);
      })
      .then(function (ok) {
        if (!ok) { var e = new Error('Publication annulée. Tes modifications sont toujours à l’écran.'); throw e; }
        var tree = [{ path: FILE, mode: '100644', type: 'blob', content: json }], n = 0;
        return used.reduce(function (p, f) {
          return p.then(function () { say('Envoi des fichiers ' + (++n) + '/' + used.length + '…'); return base64(files[f]); })
            .then(function (b) { return repo('git/blobs', { method: 'POST', body: { content: b, encoding: 'base64' } }); })
            .then(function (b) { tree.push({ path: f, mode: '100644', type: 'blob', sha: b.sha }); });
        }, Promise.resolve()).then(function () { return repo('git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: tree } }); });
      })
      .then(function (t) {
        var who = { name: 'Cédric Boboch', email: commit.author.name === 'Cédric Boboch' ? commit.author.email : user.id + '+' + user.login + '@users.noreply.github.com' };
        return repo('git/commits', { method: 'POST', body: { message: 'Mise à jour du contenu du site', tree: t.sha, parents: [head], author: who, committer: who } });
      })
      .then(function (c) { return repo('git/refs/heads/' + BRANCH, { method: 'PATCH', body: { sha: c.sha, force: false } }).then(function () { return readSite(c.sha); }); })
      .then(function (s) { baseSha = s.sha; baseline = JSON.stringify(s.data); files = {}; dirty = false; busy = false; lock(false); publishBtn.disabled = true; say('Publié. Le site en ligne se met à jour en une minute environ.', 'good'); })
      .catch(function (e) { busy = false; lock(false); say(e.status === 422 ? 'Une autre publication vient de passer. Réessaie.' : e.message, 'bad'); });
  }
  function lock(on) { document.documentElement.classList.toggle('adm-lock', on); bar.querySelectorAll('button').forEach(function (b) { b.disabled = on; }); }

  document.addEventListener('input', onInput);
  document.addEventListener('keydown', onKey);
  document.addEventListener('paste', onPaste);
  document.addEventListener('click', onClick, true);
  document.addEventListener('selectionchange', onSelect);
  ['dragover', 'dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, onDrag); });
  addEventListener('scroll', place, { passive: true }); addEventListener('resize', place);
  addEventListener('beforeunload', function (e) { if (Site.admin && dirty) { e.preventDefault(); e.returnValue = ''; } });
  window.SiteAdmin = { open: open };
})();
