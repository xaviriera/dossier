/* Los tres arranques, vividos. Lee arranques.json (línea de tiempo) y la reproduce con reloj único desde el segundo 0 del anuncio.
   Un tramo: {s:[ini,fin], foto, velo, fondo, sitio, letra:[[texto,clases,segundo]], suena, es, gesto}. Un gesto: {tipo, ..., pide, espera, ramas:{x:{dice, deja, se_ve}}} */
(() => {
  const $ = (s, d = document) => d.querySelector(s);
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.textContent = h; return e; };
  const CORAZON = '<svg viewBox="0 0 24 24"><path d="M12 20.4C5.2 15.5 3 12.3 3 8.9 3 6.2 5.1 4.2 7.6 4.2c1.8 0 3.4 1 4.4 2.7 1-1.7 2.6-2.7 4.4-2.7C18.9 4.2 21 6.2 21 8.9c0 3.4-2.2 6.6-9 11.5z"/></svg>';
  const FLECHA = '<svg viewBox="0 0 24 24"><path d="M4 12h15M13 5.5 19.5 12 13 18.5"/></svg>';
  const BORRA = '<svg viewBox="0 0 24 24"><path d="M9 5h12v14H9l-6-7zM12.5 9.5l5 5m0-5-5 5"/></svg>';
  let datos, vivo = 0, mudo = false, ac, salida, fondo;
  const log = window.__log = [];

  /* ---------- sonido, hecho aquí mismo ---------- */
  function abreSonido() {
    if (mudo) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      ac.resume();
      if (!salida) { salida = ac.createGain(); salida.gain.value = .9; salida.connect(ac.destination); }
    } catch (e) { ac = null; }
  }
  function tono(f, dur, vol, tipo = 'sine', en = 0, sube = .01) {
    if (!ac || mudo) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + en;
    o.type = tipo; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + sube); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(salida); o.start(t); o.stop(t + dur + .05);
  }
  const SON = {
    golpe: () => { tono(58, 1.9, .5); tono(87, 1.5, .16); },
    nota: () => { tono(196, 3.4, .1, 'sine', 0, .5); tono(294, 3.2, .06, 'sine', .12, .6); },
    alivio: () => { tono(220, 4.2, .1, 'sine', 0, .7); tono(330, 4, .07, 'sine', .35, .8); tono(440, 3.6, .04, 'sine', .8, .9); },
    vibra: () => { for (const d of [0, .16]) tono(154, .13, .22, 'square', d); },
    toque: () => { tono(660, .09, .14); tono(990, .07, .06, 'sine', .03); },
    pasa: () => { tono(300, .18, .07, 'triangle'); tono(210, .2, .06, 'triangle', .06); },
    tecla: () => tono(1250, .03, .05, 'square'),
    envio: () => { tono(440, .1, .1); tono(660, .14, .09, 'sine', .07); }
  };
  const suena = k => k && SON[k] && SON[k]();
  function ambiente(si) {
    if (fondo) { try { fondo.g.gain.linearRampToValueAtTime(0, ac.currentTime + .8); fondo.n.stop(ac.currentTime + 1); } catch (e) { /* ya parado */ } fondo = null; }
    if (!si || !ac || mudo) return;
    const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0);
    let v = 0; for (let i = 0; i < d.length; i++) { v = (v + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3; }
    const n = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    n.buffer = b; n.loop = true; f.type = 'lowpass'; f.frequency.value = 340;
    g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(.16, ac.currentTime + 2);
    n.connect(f).connect(g).connect(salida); n.start(); fondo = { n, g };
  }

  /* ---------- reloj ---------- */
  let t0 = 0;
  const ahora = () => (performance.now() - t0) / 1000;
  const apunta = (ev, mas) => log.push({ ev, t: +ahora().toFixed(2), ...mas });
  const espera = (s, v) => new Promise((ok, no) => setTimeout(() => v === vivo ? ok() : no('fuera'), Math.max(0, s * 1000)));

  function pintaLetra(tr, v) {
    const L = $('#letra'); L.replaceChildren(); L.className = tr.sitio || '';
    (tr.letra || []).forEach(([x, c = '', en = 0]) => {
      const p = el('p', c, x); L.append(p);
      if (!en) { p.style.transition = 'none'; p.classList.add('ya'); }
      else setTimeout(() => v === vivo && p.classList.add('ya'), en * 1000);
    });
  }
  function pintaFondo(tr) {
    const M = $('#marco'); M.classList.toggle('crema', tr.fondo === 'crema');
    document.querySelectorAll('.foto').forEach(f => { const hay = [].concat(tr.foto || []); f.style.transition = tr.s[0] ? '' : 'none'; f.classList.toggle('ya', hay.includes(f.dataset.f)); f.classList.toggle('fondo', hay.length > 1 && f.dataset.f !== 'xavi'); });
    $('#velo').style.opacity = tr.fondo === 'crema' ? 1 : (tr.velo ?? .35);
  }
  const di = (x, pide) => { const d = $('#dice'); d.classList.remove('ya'); if (!x) return; setTimeout(() => { d.textContent = x; d.className = (pide ? 'pide ' : '') + 'ya'; }, 220); };

  /* ---------- los tres gestos: lo que ella ya hace en su móvil ---------- */
  function arrastra(n, fin, ejes) {
    let a = null;
    n.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; a = [e.clientX, e.clientY]; n.setPointerCapture(e.pointerId); n.style.transition = 'none'; });
    n.addEventListener('pointermove', e => { if (!a) return; const x = ejes.includes('x') ? e.clientX - a[0] : 0, y = ejes.includes('y') ? Math.min(0, e.clientY - a[1]) : 0; n.style.transform = `translate(${x}px,${y}px)`; });
    const suelta = e => {
      if (!a) return; const x = e.clientX - a[0], y = e.clientY - a[1]; a = null; n.style.transition = '';
      if (ejes.includes('x') && Math.abs(x) > 60) { n.style.transform = `translateX(${x > 0 ? 130 : -130}%)`; fin('pasa'); }
      else if (ejes.includes('y') && y < -50) { n.style.transform = 'translateY(-130%)'; fin('pasa'); }
      else { n.style.transform = ''; if (Math.hypot(x, y) < 8) fin('toca'); }
    };
    n.addEventListener('pointerup', suelta); n.addEventListener('pointercancel', suelta);
  }
  const TIPOS = {
    publicacion(g, fin) {
      const n = el('div', 'pub ent'), h = el('header'); h.append(el('i', '', g.de[0]), el('span', '', g.de), el('small', '', g.hace || ''));
      const f = el('footer'), c = el('button'), p = el('button', '', 'Pasar'); c.innerHTML = CORAZON; c.setAttribute('aria-label', 'Me gusta'); c.dataset.g = 'toca'; p.dataset.g = 'pasa'; f.append(c, p);
      n.append(h, el('div', 'cuerpo', g.texto), f);
      c.onclick = () => { n.classList.add('si'); fin('toca'); };
      p.onclick = () => { n.style.transform = 'translateY(-130%)'; n.style.opacity = 0; fin('pasa'); };
      arrastra(n, k => { if (k === 'pasa') { n.style.opacity = 0; fin(k); } }, 'y');
      return { n, nada() { n.style.transform = 'translateY(-130%)'; n.style.opacity = 0; } };
    },
    aviso(g, fin) {
      const n = el('div', 'avi ent'), h = el('header'), e = el('span', '', (g.etiquetas || ['ahora'])[0]); h.append(el('span', '', g.de), e); n.append(h, el('b', '', g.texto));
      const pie = el('footer'), ab = el('button', '', g.botones[0]), lu = el('button', '', g.botones[1]); ab.dataset.g = 'toca'; lu.dataset.g = 'pasa'; pie.append(ab, lu); n.append(pie);
      ab.onclick = () => { if (fin('toca')) n.classList.add('visto'); };
      lu.onclick = () => { if (fin('pasa')) { n.style.transform = 'translateX(130%)'; n.style.opacity = 0; } };
      arrastra(n, k => { if (k === 'pasa') n.style.opacity = 0; else n.classList.add('visto'); fin(k); }, 'xy');
      const ts = (g.etiquetas || []).slice(1).map((x, i) => setTimeout(() => { e.textContent = x; }, (i + 1) * 3000));
      return { n, nada() { n.classList.add('visto'); }, para() { ts.forEach(clearTimeout); } };
    },
    chat(g, fin) {
      const n = el('div', 'chat ent'), caja = el('div', 'caja'), s = el('span', '', g.caja), b = el('button'), e = el('button');
      b.innerHTML = BORRA; e.innerHTML = FLECHA; b.setAttribute('aria-label', 'Borrar'); e.setAttribute('aria-label', 'Enviar'); b.dataset.g = 'pasa'; e.dataset.g = 'toca';
      caja.append(s, b, e); n.append(el('p', 'de', g.de), ...[].concat(g.entra).map(x => el('p', 'b ella', x)), caja);
      e.onclick = () => { if (!fin('toca')) return; s.textContent = ''; caja.before(el('p', 'b yo', g.caja)); };
      b.onclick = () => { if (!fin('pasa')) return; const q = setInterval(() => { s.textContent = s.textContent.slice(0, -1); SON.tecla(); if (!s.textContent) clearInterval(q); }, 55); };
      return { n, llega(x) { caja.before(el('p', 'b ella', x)); }, nada() { /* la frase se queda en la caja */ } };
    }
  };
  async function gesto(tr, v) {
    const g = tr.gesto, G = $('#gesto'); G.replaceChildren();
    let hecho = null, avisa; const llega = new Promise(ok => { avisa = ok; });
    const fin = k => { if (hecho || !g.ramas[k]) return false; hecho = k; suena(g.suena_al?.[k] || 'toque'); avisa(); return true; };
    const c = TIPOS[g.tipo](g, fin); G.append(c.n); suena(g.suena); apunta('gesto_sale');
    requestAnimationFrame(() => requestAnimationFrame(() => c.n.classList.add('ya')));
    di(g.pide, true);
    const dura = tr.s[1] - tr.s[0], lee = g.respuesta_s || 5;
    await Promise.race([llega, espera(dura - lee, v)]);
    if (v !== vivo) throw 'fuera';
    if (!hecho) { hecho = 'nada'; c.nada(); }
    c.para?.();
    const r = g.ramas[hecho]; apunta('cambia', { rama: hecho, ve: r.dice });
    if (r.llega) setTimeout(() => v === vivo && (c.llega(r.llega), suena('nota')), 900);
    setTimeout(() => v === vivo && suena('nota'), 300);
    di(r.dice);
    await espera(lee, v);
    c.n.classList.remove('ya'); di(''); await espera(.35, v); G.replaceChildren();
    return hecho;
  }

  /* ---------- reproducir ---------- */
  async function vive(id) {
    const a = datos.arranques.find(x => x.id === id), v = ++vivo;
    log.length = 0; $('#escena').hidden = false; $('#final').className = ''; $('#gesto').replaceChildren(); di('');
    document.querySelectorAll('.foto').forEach(f => f.remove());
    [...new Set(a.tramos.flatMap(t => t.foto || []))].sort((x, y) => (y === 'xavi') - (x === 'xavi')).forEach(f => { const i = el('img', 'foto' + (f === 'xavi' ? ' xavi' : '')); i.src = `m/${f}.webp`; i.alt = ''; i.dataset.f = f; $('#marco').prepend(i); });
    await Promise.all([...['500 36px Cor', 'italic 500 36px Cor', '600 46px Cor', '500 19px Ral', '600 19px Ral'].map(f => document.fonts.load(f)), ...[...document.querySelectorAll('.foto')].map(i => i.decode().catch(() => 0))]);
    const total = a.tramos.at(-1).s[1], h = $('#hilo');
    t0 = performance.now(); ambiente(true); apunta('empieza', { id });
    try {
      for (const tr of a.tramos) {
        const ini = performance.now();
        $('#rotulo').textContent = tr.s[0] < a.web_desde ? datos.rotulo_anuncio : datos.rotulo_web;
        h.style.transition = 'none'; h.style.transform = `scaleX(${tr.s[0] / total})`; void h.offsetWidth;
        h.style.transition = `transform ${tr.s[1] - tr.s[0]}s linear`; h.style.transform = `scaleX(${tr.s[1] / total})`;
        pintaFondo(tr); pintaLetra(tr, v); suena(tr.suena); apunta('tramo', { s: tr.s[0], es: tr.es || '' });
        if (tr.gesto) await gesto(tr, v); else await espera(tr.s[1] - tr.s[0] - (performance.now() - ini) / 1000, v);
      }
      apunta('acaba'); $('#final').className = 'ya'; ambiente(false);
    } catch (e) { if (e !== 'fuera') throw e; }
  }
  function cierra() { vivo++; ambiente(false); $('#escena').hidden = true; document.querySelectorAll('.foto').forEach(f => f.remove()); }

  async function arranca() {
    datos = await (await fetch('arranques.json', { cache: 'no-store' })).json();
    let ultimo;
    document.querySelectorAll('[data-vive]').forEach(b => { b.onclick = () => { ultimo = b.dataset.vive; abreSonido(); vive(ultimo); }; });
    $('#fuera').onclick = cierra; $('#otra').onclick = () => vive(ultimo); $('#volver').onclick = cierra;
    document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
    document.documentElement.dataset.listo = '1';
  }
  arranca();
})();
