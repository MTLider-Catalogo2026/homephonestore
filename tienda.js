/* Tienda en línea pública · Catálogos Digitales
   Un solo script para todos los negocios. Cada negocio tiene una página mínima en /tienda/<slug>/
   que define window.TIENDA = { slug, logo? } y carga el config.js del negocio (SB_URL, SB_KEY, marca).
   Lee productos con rpc_tienda_publica y manda pedidos con rpc_tienda_pedido_crear (el servidor
   vuelve a calcular precios y total). 100% cliente final: sin mayoreo. */
(function(){
'use strict';
const T = window.TIENDA || {};
const SLUG = T.slug || new URLSearchParams(location.search).get('t') || 'tienda';
const SB_URL = window.SB_URL, SB_KEY = window.SB_KEY;
const NOMBRE_CAT = {TV:'Pantallas', TELEFONIA:'Telefonía', STREMING:'Streaming', STREAMING:'Streaming', CAMARA:'Cámaras', TOYS:'Juguetes', PLAYER:'Reproductores'};
const SIGLAS = /^(TV|JBL|TCL|LG|HD|FHD|UHD|4K|8K|USB|LED|QLED|OLED|GE|RCA|JVC|HP|BT|GO|IQ|XL|PRO|MAX|ONN|ROKU|5G|4G|JLAB|GOPRO|GB|TB|RAM|SSD|HDMI|NFC|GPS|AC|DC|MF\d+|\d+[A-Z]*|[A-Z]+\d+[A-Z0-9-]*)$/;
const MENORES = /^(de|del|la|el|los|las|y|o|con|para|por|en|a|al|sin|pulgadas|pulgada|tipo|color|marca)$/;
let D = null, P = [], CAT = '', CARRO = {}, PREVIA = null, VISTA = 'lista', ULTIMO = null, FOCO = null;

const $ = id => document.getElementById(id);

// Carpeta de los juegos. Por defecto cuelga de /tienda/<cliente>/, pero cuando la
// tienda vive en la raíz de su propio dominio el index la define como 'juego/'.
const RUTA_JUEGOS = (window.TIENDA && window.TIENDA.juegos) || '../juego/';
const mxn = n => '$' + Number(n||0).toLocaleString('es-MX', {maximumFractionDigits: Number(n) % 1 ? 2 : 0});
const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const norm = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function titulo(s){
  return String(s||'').replace(/\s+\d{8,}\b/g,'').replace(/\s+-\s+[A-Z0-9]{6,}$/,'').split(/\s+/).filter(Boolean).map((w,i) => {
    const u = w.toUpperCase(), l = w.toLowerCase();
    if(SIGLAS.test(u) && w === u) return u;
    if(i > 0 && MENORES.test(l)) return l;
    return w === u || w === l ? l.charAt(0).toUpperCase() + l.slice(1) : w;
  }).join(' ').trim();
}
const cat = c => { const u = norm(c).toUpperCase(); return NOMBRE_CAT[u] || (c && c === c.toUpperCase() ? titulo(c) : (c || 'Varios')); };
const tienda = k => (D && D.tienda && D.tienda[k]) || '';
const waNum = () => String((D && D.negocio && D.negocio.whatsapp) || '').replace(/\D/g,'');
const waLiga = txt => 'https://wa.me/' + waNum() + '?text=' + encodeURIComponent(txt);
const clave = (sku, mod) => sku + '|' + (mod || '');
// Color de neón a partir de la marca del negocio: mismo tono, saturado y luminoso.
function neonDe(hex, giro){
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex||''));
  let h = 190, s = 1;
  if(m){
    let x = m[1]; if(x.length === 3) x = x.split('').map(c => c + c).join('');
    const r = parseInt(x.slice(0,2),16)/255, g = parseInt(x.slice(2,4),16)/255, b = parseInt(x.slice(4,6),16)/255;
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn;
    s = mx ? d / mx : 0;
    if(d) h = Math.round(60 * (mx === r ? ((g-b)/d + (g < b ? 6 : 0)) : mx === g ? ((b-r)/d + 2) : ((r-g)/d + 4)));
  }
  if(s < .18) h = 190;                                   // marca gris o negra: cian
  if(giro) h = (h >= 185 && h <= 262) ? 318 : 190;        // segundo neón: magenta o cian, el que contraste
  const L = .66, C = (1 - Math.abs(2*L - 1)) * 1, X = C * (1 - Math.abs(((h/60) % 2) - 1)), M = L - C/2;
  const t = [[C,X,0],[X,C,0],[0,C,X],[0,X,C],[X,0,C],[C,0,X]][Math.floor((h % 360)/60)];
  const rgb = t.map(v => Math.round((v + M) * 255));
  return { css: 'rgb(' + rgb.join(',') + ')', rgb: rgb.join(',') };
}
function aplicarEstilo(){
  const t = String((D && D.tienda && D.tienda.tema) || '').toLowerCase();
  document.body.className = t && t !== 'minimal' ? 'tema-' + t.replace(/[^a-z0-9-]/g,'') : '';
  if(t === 'retro'){
    if(!document.getElementById('f-retro')){
      const l = document.createElement('link'); l.id = 'f-retro'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@110,500;110,600;110,700&display=swap';
      document.head.appendChild(l);
    }
    const m = document.querySelector('meta[name=theme-color]'); if(m) m.content = '#0a0813';
  }
}
const prod = sku => P.find(x => x.sku === sku);
function linea(k){ const [sku, mod] = k.split('|'); const p = prod(sku); if(!p) return null;
  const v = mod ? (p.variantes||[]).find(x => x.sku === mod) : null; if(mod && !v) return null;
  const precio = v && Number(v.precio) > 0 ? Number(v.precio) : p.precio;
  return { p, v, sku, mod: mod || null, precio, nombre: p.t + (v ? ' · ' + v.modelo : ''), disponible: v ? v.disponible : p.disponible, pocas: v ? v.pocas : p.pocas }; }

async function rpc(fn, body){
  const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, { method:'POST', headers:{ apikey: SB_KEY, Authorization:'Bearer ' + SB_KEY, 'Content-Type':'application/json' }, body: JSON.stringify(body || {}) });
  return r.json();
}
let tAv; function aviso(t){ const a = $('aviso'); if(!a) return; a.textContent = t; a.classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => a.classList.remove('on'), 2600); }
function guardarCarro(){ try { localStorage.setItem('tienda_carro_' + SLUG, JSON.stringify(CARRO)); } catch(e){} }
function leerCarro(){ try { const c = JSON.parse(localStorage.getItem('tienda_carro_' + SLUG) || '{}'); if(c && typeof c === 'object') CARRO = c; } catch(e){} }

// ── Estructura de la página ──────────────────────────────────────────────────
function marcaHTML(){
  const logo = T.logo || (D && D.negocio && D.negocio.logo), n = esc((D && D.negocio && D.negocio.nombre) || window.TENANT_NAME_LARGO || '');
  return '<a class="marca" href="./" aria-label="' + n + '">' + (logo ? '<img src="' + esc(logo) + '" alt="' + n + '">' : '<b>' + n + '</b>') + '</a>';
}
function montar(){
  const wa = waNum(), n = esc(D.negocio.nombre || '');
  const datos = Array.isArray(D.tienda.datos) && D.tienda.datos.length ? D.tienda.datos.slice(0,4) : [
    { t:'Existencia real', s:'Conectada al inventario de la tienda' },
    { t:'Garantía en tienda', s:'Respaldo directo, sin intermediarios' },
    wa ? { t:'Asesoría por WhatsApp', s:'Te ayudamos a elegir' } : null,
    { t: tienda('entrega') ? 'Entrega' : 'Recoge en tienda', s: tienda('entrega') || 'Tu pedido listo el mismo día' } ].filter(Boolean);
  $('app').innerHTML =
    (D.previa ? '<div class="previa">Vista previa: la tienda todavía no está publicada. Sólo tú la ves.</div>' : '')
  + '<div class="linea">' + esc(tienda('cinta') || 'Existencias reales, actualizadas al momento') + '</div>'
  + '<header><div class="wrap head">' + marcaHTML() + '<nav id="nav" aria-label="Categorías"></nav><div class="acc">'
  +   '<label class="busca"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg><input id="q" type="search" placeholder="Buscar" autocomplete="off" aria-label="Buscar productos"></label>'
  +   (D.tienda.juego ? '<button data-a="juego">🕹 Arcade</button>' : '')
  +   (wa ? '<a class="solo-pc" target="_blank" rel="noopener" href="' + esc(waLiga('Hola, tengo una pregunta.')) + '">Contacto</a>' : '')
  +   '<button id="b-carro">Pedido (<span id="cnt">0</span>)</button></div></div></header>'
  + '<main class="wrap">'
  +   '<section class="hero" id="portada"><div><div class="sobre">' + n + '</div><h1>' + esc(tienda('titular') || 'Todo lo que buscas, listo para entrega.') + '</h1></div>'
  +     '<div><p>' + esc(tienda('texto') || 'Lo que ves aquí es lo que hay hoy en tienda.') + '</p><button class="b" id="b-cat">Ver catálogo</button>'
  +     (wa ? '<a class="t" target="_blank" rel="noopener" href="' + esc(waLiga('Hola, quiero información.')) + '">Escríbenos por WhatsApp</a>' : '')
  +     '<div class="vivo" id="vivo"></div></div><div class="tvz" id="tvz"></div></section>'
  +   '<section class="mos" id="mos"></section>'
  +   '<section class="datos" id="datos">' + datos.map(d => '<div><b>' + esc(d.t) + '</b><span>' + esc(d.s) + '</span></div>').join('') + '</section>'
  +   '<div id="secciones"></div>'
  +   '<div class="sec" id="todo"><h2 id="tit">Todo el catálogo</h2></div>'
  +   '<div class="barra"><select id="orden" aria-label="Ordenar"><option value="rel">Ordenar: relevancia</option><option value="men">Precio, menor a mayor</option><option value="may">Precio, mayor a menor</option><option value="nom">Nombre, A a Z</option></select>'
  +     '<label><input type="checkbox" id="solo" checked> Sólo con existencia</label><span class="n" id="n"></span></div>'
  +   '<div class="grid" id="grid"></div>'
  +   (wa ? '<section class="ayuda"><div><h2>¿Dudas antes de comprar?</h2><p>Escríbenos y te ayudamos a elegir. Te confirmamos existencia y forma de entrega al momento.</p></div>'
        + '<a class="b" target="_blank" rel="noopener" href="' + esc(waLiga('Hola, necesito ayuda para elegir.')) + '">Escribir por WhatsApp</a></section>' : '')
  + '</main>' + pieHTML()
  + '<div class="ov" id="ov"><div class="ficha" id="ficha" role="dialog" aria-modal="true"></div></div>'
  + '<div class="ov" id="ov2"><div class="modal" id="modal" role="dialog" aria-modal="true"></div></div>'
  + '<aside class="car" id="car" aria-label="Tu pedido"></aside><div class="aviso" id="aviso" role="status"></div>';

  $('b-carro').onclick = () => carrito(true);
  $('b-cat').onclick = irCatalogo;
  $('q').addEventListener('input', pintar); $('orden').addEventListener('change', pintar); $('solo').addEventListener('change', pintar);
  $('ov').addEventListener('click', e => { if(e.target === $('ov')) cerrarFicha(); });
  $('ov2').addEventListener('click', e => { if(e.target === $('ov2')) cerrarModal(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape'){ cerrarModal(); cerrarFicha(); carrito(false); } });
  window.addEventListener('popstate', () => { const s = new URLSearchParams(location.search).get('p'); if(s && prod(s)) ficha(s, true); else cerrarFicha(true); });
  document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if(el) accion(el, e); });
}
function pieHTML(){
  const c = [], n = esc(D.negocio.nombre || ''), wa = waNum();
  const tda = [tienda('direccion') ? (tienda('mapa_url') ? '<a target="_blank" rel="noopener" href="' + esc(tienda('mapa_url')) + '">' + esc(tienda('direccion')) + '</a>' : esc(tienda('direccion'))) : '',
               esc(tienda('horario')), esc(tienda('pagos'))].filter(Boolean);
  if(tda.length) c.push('<div><b>Tienda</b>' + tda.map(x => '<p>' + x + '</p>').join('') + '</div>');
  const ay = [tienda('garantia') ? '<button data-a="garantia">Garantías y cambios</button>' : '', esc(tienda('entrega')),
              D.tienda.juego ? '<button data-a="juego">🕹 Arcade: juega y deja tu récord</button>' : ''].filter(Boolean);
  if(ay.length) c.push('<div><b>Ayuda</b>' + ay.map(x => '<p>' + x + '</p>').join('') + '</div>');
  const red = [['facebook','Facebook'],['instagram','Instagram'],['tiktok','TikTok'],['mercadolibre','Mercado Libre']].filter(r => tienda(r[0]))
    .map(r => '<a target="_blank" rel="noopener" href="' + esc(tienda(r[0])) + '">' + r[1] + '</a>');
  if(wa) red.unshift('<a target="_blank" rel="noopener" href="' + esc(waLiga('Hola.')) + '">WhatsApp</a>');
  if(red.length) c.push('<div><b>Contacto</b>' + red.map(x => '<p>' + x + '</p>').join('') + '</div>');
  return '<footer><div class="wrap"><div class="pie"><div>' + marcaHTML() + '</div>' + c.join('') + '</div>'
    + '<div class="fin"><span>© ' + new Date().getFullYear() + ' ' + n + '</span><span id="sub"></span></div></div></footer>';
}

// ── Catálogo ─────────────────────────────────────────────────────────────────
function estado(x){ if(!x.disponible) return 'Agotado'; const s = Number(x.pocas||0); return s > 0 ? (s === 1 ? 'Última pieza' : 'Últimas ' + s) : ''; }
function tarjeta(p){
  const e = estado(p), vars = (p.variantes||[]).length > 0;
  return '<article class="card' + (p.disponible ? '' : ' ago') + '" data-a="ficha" data-sku="' + esc(p.sku) + '" tabindex="0" role="button" aria-label="' + esc(p.t) + '">'
    + '<div class="ph">' + (p.foto ? '<img loading="lazy" src="' + esc(p.foto) + '" alt="">' : '')
    + (p.nuevo && p.disponible ? '<span class="eti">Nuevo</span>' : '')
    + (p.disponible && !vars ? '<button class="mas" data-a="mas" data-sku="' + esc(p.sku) + '" aria-label="Agregar al pedido">+</button>' : '') + '</div>'
    + '<div class="nom">' + esc(p.t) + '</div><span class="pre">' + (vars && p.desde ? 'Desde ' : '') + mxn(p.precio) + '</span>' + (e ? '<span class="est">' + e + '</span>' : '') + '</article>';
}
function cuentaCats(){ const cu = {}; P.forEach(p => { if(p.disponible) cu[p.categoria] = (cu[p.categoria]||0) + 1; }); return cu; }
function pintarNav(){
  const cu = cuentaCats(), lista = Object.keys(cu).sort((a,b) => cu[b]-cu[a]).slice(0, 6);
  if(CAT && lista.indexOf(CAT) < 0) lista.push(CAT);
  $('nav').innerHTML = '<button class="' + (CAT===''?'on':'') + '" data-a="cat" data-c="">Todo</button>'
    + lista.map(c => '<button class="' + (CAT===c?'on':'') + '" data-a="cat" data-c="' + esc(c) + '">' + esc(cat(c)) + '</button>').join('');
}
function irCatalogo(){ window.scrollTo({ top: $('todo').getBoundingClientRect().top + scrollY - 110, behavior: 'smooth' }); }
function setCat(c){ CAT = c; pintarNav(); pintar(); if(c) irCatalogo(); else window.scrollTo({ top: 0, behavior: 'smooth' }); }
function pintarPortada(){
  const ok = P.filter(p => p.foto && p.disponible), cu = cuentaCats();
  const top = c => ok.filter(p => p.categoria === c).sort((a,b) => b.precio - a.precio);
  let cats = Array.isArray(D.tienda.portada) ? D.tienda.portada.filter(c => top(c).length) : [];
  if(cats.length < 3) Object.keys(cu).sort((a,b) => cu[b]-cu[a]).forEach(c => { if(cats.length < 3 && cats.indexOf(c) < 0 && top(c).length) cats.push(c); });
  cats = cats.slice(0, 3);
  $('mos').innerHTML = cats.map(c => { const x = top(c)[0], t = cat(c);
    return '<button data-a="cat" data-c="' + esc(c) + '"><b>' + esc(t) + '</b><small>' + cu[c] + (cu[c] === 1 ? ' modelo' : ' modelos') + ' en existencia</small><img src="' + esc(x.foto) + '" alt=""><span>Ver ' + esc(t.toLowerCase()) + '</span></button>'; }).join('');
  $('mos').classList.toggle('oculto', !cats.length);
  const fila = (t, xs, c) => xs.length < 4 ? '' : '<div class="sec"><h2>' + esc(t) + '</h2>' + (c ? '<button class="t" data-a="cat" data-c="' + esc(c) + '">Ver todo</button>' : '') + '</div><div class="fila">' + xs.slice(0, 12).map(tarjeta).join('') + '</div>';
  $('secciones').innerHTML = fila('Recién llegado', ok.filter(p => p.nuevo))
    + fila('Lo más vendido', ok.filter(p => p.top).sort((a,b) => a.top - b.top))
    + cats.map(c => fila(cat(c), top(c), c)).join('');
}
const TV_MARCO = '<svg class="caja" viewBox="0 0 560 420" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">'
  + '<defs>'
  +   '<linearGradient id="tv-cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2d0a4e"/><stop offset="55%" stop-color="#5b1070"/><stop offset="100%" stop-color="#12032a"/></linearGradient>'
  +   '<linearGradient id="tv-sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffe14d"/><stop offset="45%" stop-color="#ff7ac0"/><stop offset="100%" stop-color="var(--neon)"/></linearGradient>'
  +   '<linearGradient id="tv-borde" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--neon2)"/><stop offset="100%" stop-color="var(--neon)"/></linearGradient>'
  +   '<filter id="tv-glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
  +   '<clipPath id="tv-recorte"><rect width="560" height="420" rx="12"/></clipPath>'
  +   '<mask id="tv-hueco"><rect width="560" height="420" fill="#fff"/><rect x="62" y="92" width="380" height="256" rx="18" fill="#000"/></mask>'
  + '</defs>'
  + '<g clip-path="url(#tv-recorte)" mask="url(#tv-hueco)">'
  +   '<rect width="560" height="420" fill="url(#tv-cielo)"/>'
  +   '<circle cx="280" cy="118" r="104" fill="url(#tv-sol)" filter="url(#tv-glow)"/>'
  +   '<g fill="#2d0a4e"><rect x="168" y="136" width="224" height="7"/><rect x="168" y="152" width="224" height="9"/><rect x="168" y="170" width="224" height="11"/><rect x="168" y="190" width="224" height="13"/></g>'
  +   '<g stroke="var(--neon2)" stroke-width="1.4" opacity=".8" filter="url(#tv-glow)">'
  +     '<line x1="-160" y1="420" x2="220" y2="358"/><line x1="-10" y1="420" x2="248" y2="358"/><line x1="140" y1="420" x2="268" y2="358"/>'
  +     '<line x1="290" y1="420" x2="288" y2="358"/><line x1="440" y1="420" x2="308" y2="358"/><line x1="590" y1="420" x2="330" y2="358"/><line x1="740" y1="420" x2="356" y2="358"/>'
  +     '<line x1="0" y1="360" x2="560" y2="360"/><line x1="0" y1="370" x2="560" y2="370"/><line x1="0" y1="384" x2="560" y2="384"/><line x1="0" y1="404" x2="560" y2="404"/>'
  +   '</g>'
  +   '<g filter="url(#tv-glow)">'
  +     '<path d="M214 76L150 18M346 76L410 18" stroke="var(--neon2)" stroke-width="4" stroke-linecap="round"/>'
  +     '<circle cx="150" cy="18" r="6" fill="var(--neon)"/><circle cx="410" cy="18" r="6" fill="var(--neon)"/>'
  +     '<rect x="40" y="70" width="480" height="300" rx="20" fill="#0d0520" stroke="url(#tv-borde)" stroke-width="4"/>'
  +     '<rect x="56" y="86" width="392" height="268" rx="22" fill="none" stroke="var(--neon2)" stroke-width="2" opacity=".65"/>'
  +     '<circle cx="482" cy="130" r="14" fill="#0d0520" stroke="var(--neon)" stroke-width="3"/><circle cx="482" cy="130" r="4" fill="var(--neon)"/>'
  +     '<circle cx="482" cy="178" r="14" fill="#0d0520" stroke="var(--neon)" stroke-width="3"/><circle cx="482" cy="178" r="4" fill="var(--neon)"/>'
  +     '<rect x="466" y="214" width="32" height="76" rx="7" fill="#0d0520" stroke="var(--neon2)" stroke-width="2.4"/>'
  +     '<path d="M474 228h16M474 242h16M474 256h16M474 270h16" stroke="var(--neon2)" stroke-width="2" opacity=".75"/>'
  +     '<path d="M120 370v22M440 370v22" stroke="var(--neon2)" stroke-width="7" stroke-linecap="round"/>'
  +     '<path d="M96 394h72M392 394h72" stroke="url(#tv-borde)" stroke-width="8" stroke-linecap="round"/>'
  +   '</g>'
  + '</g></svg>';
let TV = null;
// El televisor de la portada: los productos del inventario pasan como anuncio y cada uno abre su ficha.
function pintarTV(){
  const z = $('tvz'), hero = $('portada');
  if(!z || !hero) return;
  if(TV){ clearInterval(TV); TV = null; }
  const xs = P.filter(p => p.foto && p.disponible);
  if(!document.body.classList.contains('tema-retro') || xs.length < 2){ z.innerHTML = ''; hero.classList.remove('con-tv'); return; }
  const rango = p => p.top ? 0 : (p.nuevo ? 1 : 2);
  const lista = xs.slice().sort((a,b) => rango(a) - rango(b) || (a.top||99) - (b.top||99) || b.precio - a.precio).slice(0, 5);
  z.innerHTML = '<div class="tv">' + TV_MARCO + '<div class="pantalla">'
    + lista.map((p, i) => {
        const e = estado(p), vars = (p.variantes||[]).length > 0;
        return '<button type="button" class="dia' + (i ? '' : ' on') + '" data-a="ficha" data-sku="' + esc(p.sku) + '" aria-label="Ver ' + esc(p.t) + '">'
          + '<img class="fondo" src="' + esc(p.foto) + '" alt="" aria-hidden="true">'
          + '<img class="art" src="' + esc(p.foto) + '" alt="">'
          + (e ? '<span class="gz">' + esc(e) + '</span>' : '')
          + '<span class="txt"><span class="nm">' + esc(p.t) + '</span>'
          + '<span class="pz">' + (vars && p.desde ? 'Desde ' : '') + mxn(p.precio) + '</span></span></button>';
      }).join('')
    + '<div class="ruido"></div></div><div class="canal">CH 01</div></div>';
  hero.classList.add('con-tv');
  if(lista.length < 2) return;
  const dias = z.querySelectorAll('.dia'), ruido = z.querySelector('.ruido'), canal = z.querySelector('.canal');
  let i = 0;
  TV = setInterval(() => {
    if(document.hidden) return;                                   // pestaña en segundo plano
    if($('ov') && $('ov').classList.contains('on')) return;       // ficha abierta
    if(z.querySelector('.tv:hover')) return;                      // el cliente está mirándolo
    ruido.classList.remove('flash'); void ruido.offsetWidth; ruido.classList.add('flash');
    setTimeout(() => {
      dias[i].classList.remove('on');
      i = (i + 1) % dias.length;
      dias[i].classList.add('on');
      canal.textContent = 'CH 0' + (i + 1);
    }, 110);
  }, 3600);
}
function pintar(){
  const q = norm($('q').value).split(/\s+/).filter(Boolean), solo = $('solo').checked, o = $('orden').value;
  let xs = P.filter(p => (!CAT || p.categoria === CAT) && (!solo || p.disponible) && q.every(w => p.h.includes(w)));
  if(o === 'men') xs.sort((a,b) => a.precio - b.precio);
  else if(o === 'may') xs.sort((a,b) => b.precio - a.precio);
  else if(o === 'nom') xs.sort((a,b) => a.t.localeCompare(b.t));
  else xs.sort((a,b) => (b.foto?1:0) - (a.foto?1:0) || (b.disponible?1:0) - (a.disponible?1:0) || (a.top||99) - (b.top||99));
  const filtrando = q.length > 0 || !!CAT;
  $('tit').textContent = q.length ? 'Resultados' : (CAT ? cat(CAT) : 'Todo el catálogo');
  $('n').textContent = xs.length + (xs.length === 1 ? ' producto' : ' productos');
  $('grid').innerHTML = xs.length ? xs.map(tarjeta).join('') : '<div class="vacio">No encontramos productos con esa búsqueda.</div>';
  ['portada','mos','datos','secciones'].forEach(id => { const e = $(id); if(e) e.style.display = filtrando ? 'none' : ''; });
  $('todo').style.marginTop = filtrando ? '48px' : '';
}

// ── Ficha de producto ────────────────────────────────────────────────────────
let F = { sku: null, mod: null, qty: 1 };
function ficha(sku, sinHistorial){
  const p = prod(sku); if(!p) return;
  F = { sku, mod: null, qty: 1 };
  const vs = p.variantes || []; if(vs.length){ const v = vs.find(x => x.disponible); F.mod = v ? v.sku : null; }
  if(!sinHistorial){ try { history.pushState({ p: sku }, '', '?p=' + encodeURIComponent(sku)); } catch(e){} }
  FOCO = document.activeElement;
  pintarFicha(); $('ov').classList.add('on'); document.title = p.t + ' · ' + (D.negocio.nombre || '');
  const x = $('ficha').querySelector('.x'); if(x) x.focus();
}
function pintarFicha(){
  const p = prod(F.sku); if(!p) return;
  const vs = p.variantes || [], l = linea(clave(F.sku, F.mod)) || { precio: p.precio, disponible: vs.length ? false : p.disponible, pocas: p.pocas, nombre: p.t };
  const fotos = (p.fotos && p.fotos.length ? p.fotos : [p.foto]).filter(Boolean), s = Number(l.pocas||0);
  const ex = !l.disponible ? 'Agotado por ahora' : (s > 0 ? (s === 1 ? 'Última pieza disponible' : 'Últimas ' + s + ' piezas') : 'Disponible para entrega');
  const max = s > 0 ? s : 99; if(F.qty > max) F.qty = max;
  const wa = waNum(), liga = location.origin + location.pathname + '?p=' + encodeURIComponent(p.sku);
  $('ficha').setAttribute('aria-label', p.t);
  $('ficha').innerHTML = '<button class="x" data-a="cerrar-ficha" aria-label="Cerrar">✕</button>'
    + '<div class="gal">' + (fotos.length ? '<img class="g" id="fg" src="' + esc(fotos[0]) + '" alt="' + esc(p.t) + '">' : '')
    + (fotos.length > 1 ? '<div class="minis">' + fotos.map((f,i) => '<button class="' + (i?'':'on') + '" data-a="foto" data-f="' + esc(f) + '" aria-label="Foto ' + (i+1) + '"><img src="' + esc(f) + '" alt=""></button>').join('') + '</div>' : '') + '</div>'
    + '<div class="inf"><div class="sobre" style="margin:0">' + esc(cat(p.categoria)) + '</div><h3>' + esc(p.t) + '</h3>'
    + '<div class="pre">' + mxn(l.precio) + '</div><div class="exi' + (l.disponible && s > 0 ? ' poc' : '') + '">' + ex + '</div>'
    + (vs.length ? '<div class="mods">' + vs.map(v => '<button data-a="mod" data-m="' + esc(v.sku) + '" class="' + (v.sku === F.mod ? 'on' : '') + '"' + (v.disponible ? '' : ' disabled') + '>' + esc(v.modelo) + '</button>').join('') + '</div>' : '')
    + (l.disponible ? '<div class="comp"><div class="qty"><button data-a="qty" data-d="-1" aria-label="Menos">−</button><span id="cq">' + F.qty + '</span><button data-a="qty" data-d="1" aria-label="Más">+</button></div>'
        + '<button class="b" data-a="agregar">Agregar al pedido</button></div>' : '')
    + '<div class="ligas">' + (wa ? '<a class="t" target="_blank" rel="noopener" href="' + esc(waLiga('Hola, me interesa: ' + p.t + '\n' + liga)) + '">Preguntar por WhatsApp</a>' : '')
    +   '<button class="t" data-a="compartir">Compartir</button></div>'
    + (tienda('mercadolibre') ? '<div class="ren"><b>Mercado Libre</b>También disponible en <a class="t" target="_blank" rel="noopener" href="' + esc(tienda('mercadolibre')) + '">nuestra tienda oficial</a>, con el mismo inventario.</div>' : '')
    + (p.descripcion ? '<div class="ren"><b>Descripción</b><div class="des">' + esc(String(p.descripcion).replace(/^#+\s*/gm,'').replace(/\*\*/g,'')) + '</div></div>' : '')
    + (tienda('garantia') ? '<div class="ren"><button class="t" data-a="garantia">Garantías y cambios</button></div>' : '')
    + '<div class="ren" style="color:var(--ink3)">Código ' + esc(F.mod || p.sku) + '</div></div>';
}
function cerrarFicha(sinHistorial){
  if(!$('ov') || !$('ov').classList.contains('on')) return;
  $('ov').classList.remove('on'); document.title = T.titulo || ((D.negocio.nombre || '') + ' · Tienda en línea');
  if(!sinHistorial && new URLSearchParams(location.search).get('p')){ try { history.pushState({}, '', location.pathname); } catch(e){} }
  if(FOCO && FOCO.focus) FOCO.focus();
}
function modal(t, html, ancho){ const m = $('modal'); m.className = 'modal' + (ancho ? ' ancho' : '');
  m.innerHTML = '<button class="x" data-a="cerrar-modal" aria-label="Cerrar">✕</button><h3>' + esc(t) + '</h3>' + html; $('ov2').classList.add('on'); }
function cerrarModal(){ if($('ov2')) $('ov2').classList.remove('on'); }
const limpio = t => String(t||'').replace(/\t+/g,' ').split('\n').map(x => x.trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();

// ── Arcade: juegos retro con tabla de récords ────────────────────────────────
// Los juegos son nuestros: mismas mecánicas de siempre, con nombre y dibujos propios.
const JUEGOS = [
  { id:'bloques',   n:'Bloques Neón', f:'index.html',      i:'🟦', c:'Acomoda las piezas y completa líneas.' },
  { id:'serpiente', n:'Serpiente',    f:'serpiente.html',  i:'🐍', c:'Come y crece sin morderte la cola.' },
  { id:'muros',     n:'Rompemuros',   f:'rompemuros.html', i:'🧱', c:'Rebota la pelota y tira los ladrillos.' },
  { id:'naves',     n:'Defensa Neón', f:'naves.html',      i:'🚀', c:'Derriba la formación antes de que baje.' },
  { id:'vuelo',     n:'Vuelo Rasante',f:'vuelo.html',      i:'🛩️', c:'Vuela pegado al terreno, tumba cohetes y recoge combustible.' },
  { id:'rocas',     n:'Rocas',        f:'rocas.html',      i:'☄️', c:'Parte las rocas a tiros; las grandes se rompen en chicas.' },
  { id:'cruce',     n:'Cruce',        f:'cruce.html',      i:'🚦', c:'Llega hasta arriba sin que te toque el tráfico.' },
  { id:'saltos',    n:'Saltos',       f:'saltos.html',     i:'🪜', c:'Sube brincando de plataforma en plataforma.' },
  { id:'memorama',  n:'Memorama',     f:'memorama.html',   i:'🃏', c:'Encuentra las parejas con las fotos de los productos de la tienda.' }
];
let ULTIMA = null, JG = JUEGOS[0];
const nombreGuardado = () => { try { return localStorage.getItem('tienda_jugador') || ''; } catch(e){ return ''; } };
const juegoPorId = id => JUEGOS.filter(j => j.id === id)[0] || JUEGOS[0];

function abrirJuego(){
  try { JG = juegoPorId(localStorage.getItem('tienda_juego') || 'bloques'); } catch(e){ JG = JUEGOS[0]; }
  modal('🕹 Arcade', '<div class="arcade">'
    + '<div class="jg-col">'
    +   '<div class="jg-menu" id="jg-menu" role="tablist" aria-label="Elige el juego"></div>'
    +   '<iframe id="jg" src="' + RUTA_JUEGOS + JG.f + '?v=2" title="Juego" loading="lazy" allow="autoplay"></iframe>'
    + '</div>'
    + '<div class="lado"><div id="jg-guardar"></div>'
    +   '<div class="tabla" id="jg-tabla"><div class="t">Mejores puntajes</div><div class="nota">Cargando…</div></div>'
    +   '<div class="nota" id="jg-nota"></div>'
    + '</div></div>', true);
  pintarMenu(); ULTIMA = null; pintarTabla();
}
function pintarMenu(){
  const m = $('jg-menu'); if(!m) return;
  m.innerHTML = JUEGOS.map(j => '<button type="button" role="tab" class="jg-b' + (j.id === JG.id ? ' on' : '')
    + '" data-a="jg-elegir" data-j="' + j.id + '" aria-selected="' + (j.id === JG.id) + '">'
    + '<span class="ic" aria-hidden="true">' + j.i + '</span>' + esc(j.n) + '</button>').join('');
  const act = m.querySelector('.on');
  if(act && act.scrollIntoView) act.scrollIntoView({ inline:'center', block:'nearest' });
  const n = $('jg-nota');
  if(n) n.textContent = JG.c + ' Juega con las flechas del teclado o toca los botones en tu celular. Al terminar puedes guardar tu nombre en la tabla.';
}
function elegirJuego(id){
  const j = juegoPorId(id); if(j.id === JG.id) return;
  JG = j; try { localStorage.setItem('tienda_juego', j.id); } catch(e){}
  const f = $('jg'); if(f) f.src = RUTA_JUEGOS + j.f + '?v=2';
  ULTIMA = null;
  const g = $('jg-guardar'); if(g) g.innerHTML = '';
  pintarMenu(); pintarTabla();
}
async function pintarTabla(mio){
  const c = $('jg-tabla'); if(!c) return;
  try {
    const r = await rpc('rpc_tienda_records', { p_juego: JG.id, p_limite: 10 });
    const xs = (r && r.ok && r.top) || [];
    c.innerHTML = '<div class="t">Mejores puntajes · ' + esc(JG.n) + '</div>' + (xs.length
      ? xs.map((x, i) => '<div class="rec' + (mio && norm(x.nombre) === norm(mio) ? ' yo' : '') + '"><span>' + (i+1) + '</span><span>' + esc(x.nombre) + '</span><b>' + Number(x.puntos).toLocaleString('es-MX') + '</b></div>').join('')
      : '<div class="nota">Nadie ha jugado todavía. Sé el primero.</div>');
  } catch(e){ c.innerHTML = '<div class="t">Mejores puntajes</div><div class="nota">No se pudo cargar la tabla.</div>'; }
}
function pedirNombre(d){
  ULTIMA = d; const c = $('jg-guardar'); if(!c) return;
  const quePaso = { bloques:'líneas', serpiente:'comidas', muros:'muros', naves:'caídas', vuelo:'blancos',
    rocas:'rocas', cruce:'cruces', saltos:'brincos', memorama:'parejas' }[JG.id] || 'jugadas';
  c.innerHTML = '<div class="guardar"><b>Hiciste ' + Number(d.score).toLocaleString('es-MX') + ' puntos · ' + d.lines + ' ' + quePaso + ' · nivel ' + d.level + '</b>'
    + '<div class="fila"><input id="jg-nombre" maxlength="14" placeholder="Tu nombre o apodo" value="' + esc(nombreGuardado()) + '" autocomplete="nickname">'
    + '<button class="b" data-a="jg-guardar">Guardar mi récord</button></div>'
    + '<div class="nota" id="jg-msj">Se publica sólo tu nombre y tu puntaje.</div></div>';
  const i = $('jg-nombre'); if(i) i.focus();
}
async function guardarRecord(){
  if(!ULTIMA) return;
  const i = $('jg-nombre'), m = $('jg-msj'), nombre = (i.value || '').trim();
  if(nombre.length < 2){ m.textContent = 'Escribe tu nombre, al menos dos letras.'; return; }
  try { localStorage.setItem('tienda_jugador', nombre); } catch(e){}
  m.textContent = 'Guardando…';
  const msgs = { juego_apagado:'El arcade está apagado por ahora.', nombre_requerido:'Escribe tu nombre.', datos_invalidos:'No se pudo registrar ese puntaje.', demasiadas_partidas:'Ya guardaste varias partidas seguidas. Intenta más tarde.' };
  try {
    const r = await rpc('rpc_tienda_record_guardar', { p_datos: { juego: JG.id, nombre, puntos: ULTIMA.score, lineas: ULTIMA.lines, nivel: ULTIMA.level } });
    if(!r || !r.ok){ m.textContent = msgs[r && r.error] || 'No se pudo guardar tu récord.'; return; }
    $('jg-guardar').innerHTML = '<div class="premio"><b>Listo, ' + esc(r.nombre) + '.</b> Tu mejor puntaje es ' + Number(r.mejor).toLocaleString('es-MX')
      + ' y vas en el lugar ' + r.posicion + '.' + (Number(r.posicion) <= 3 ? ' ¡Estás en el podio!' : '') + '</div>';
    ULTIMA = null; pintarTabla(nombre);
  } catch(e){ m.textContent = 'No hay conexión. Intenta de nuevo.'; }
}
window.addEventListener('message', e => {
  if(e.origin !== location.origin || !e.data) return;

  // el memorama juega con las fotos de los productos: se las mandamos
  if(e.data.pide === 'productos'){
    const f = $('jg');
    if(!f || !f.contentWindow) return;
    // van primero los más vendidos, luego los recién llegados y al final el resto
    const rango = p => p.top ? 0 : (p.nuevo ? 1 : 2);
    const xs = P.filter(p => p.foto && p.disponible)
                .slice()
                .sort((a, b) => rango(a) - rango(b) || (a.top || 99) - (b.top || 99) || b.precio - a.precio)
                .slice(0, 24)
                .map(p => ({ sku: p.sku, nombre: p.t, foto: p.foto, precio: p.precio }));
    f.contentWindow.postMessage({ productos: xs }, location.origin);
    return;
  }
  // tocó una pareja ya hecha: lo llevamos a ese producto
  if(e.data.verProducto){
    const sku = String(e.data.verProducto);
    if(!prod(sku)) return;
    cerrarModal(); ficha(sku);
    return;
  }

  if(!e.data.fin) return;
  if(e.data.juego !== JG.id) return;        // llegó de un juego que ya no está abierto
  const p = Number(e.data.score) || 0;
  if(p > 0 && $('jg-guardar')) pedirNombre({ score: p, lines: Number(e.data.lines) || 0, level: Number(e.data.level) || 1 });
});

// ── Pedido ───────────────────────────────────────────────────────────────────
function agregar(sku, mod, n){
  const k = clave(sku, mod), l = linea(k); if(!l || !l.disponible) return;
  const max = Number(l.pocas||0) > 0 ? Number(l.pocas) : 99;
  CARRO[k] = Math.min(max, (CARRO[k]||0) + n); guardarCarro(); pintarCarro();
  aviso(CARRO[k] >= max && Number(l.pocas||0) > 0 ? 'Agregaste todas las piezas disponibles' : 'Agregado a tu pedido');
}
function totales(){ let tot = 0, pz = 0; Object.keys(CARRO).forEach(k => { const l = linea(k); if(l && l.disponible){ tot += l.precio * CARRO[k]; pz += CARRO[k]; } }); return { tot, pz }; }
function pintarCarro(){
  Object.keys(CARRO).forEach(k => { const l = linea(k); if(!l || !l.disponible || !(CARRO[k] > 0)) delete CARRO[k]; });
  const ks = Object.keys(CARRO), { tot, pz } = totales(); if($('cnt')) $('cnt').textContent = pz;
  const car = $('car'); if(!car) return;
  const cab = t => '<div class="cab"><span>' + t + '</span><button data-a="carro-cerrar" aria-label="Cerrar">✕</button></div>';
  if(VISTA === 'listo' && ULTIMO){
    const r = ULTIMO, wa = waNum();
    car.innerHTML = cab('Pedido recibido') + '<div class="cuerpo"><div class="listo"><div class="folio">Pedido ' + esc(r.folio) + '</div><h3>Gracias, ' + esc(String(r.nombre).split(' ')[0]) + '.</h3>'
      + '<p>Recibimos tu pedido por <b>' + mxn(r.total) + '</b>. ' + (wa ? 'Envíalo por WhatsApp para confirmarte existencia y entrega.' : 'Te contactaremos para confirmarte existencia y entrega.') + '</p></div>'
      + (r.items||[]).map(i => '<div class="it" style="grid-template-columns:1fr auto"><div>' + esc(titulo(i.nombre)) + '<small>' + i.qty + ' × ' + mxn(i.precio) + '</small></div><b>' + mxn(i.importe) + '</b></div>').join('') + '</div>'
      + '<div class="tot">' + (wa ? '<a class="b" target="_blank" rel="noopener" href="' + esc(waLiga(mensaje(r))) + '">Enviar por WhatsApp</a>' : '')
      + '<button class="b cla" style="margin-top:10px" data-a="seguir">Seguir viendo</button></div>';
    return;
  }
  if(!ks.length){ VISTA = 'lista'; car.innerHTML = cab('Tu pedido') + '<div class="cuerpo"><div class="vacio">Tu pedido está vacío.</div></div>'; return; }
  if(VISTA === 'datos'){
    let g = {}; try { g = JSON.parse(localStorage.getItem('tienda_datos') || '{}') || {}; } catch(e){}
    const ent = ['Recoger en tienda'].concat(D.tienda.envios ? ['Envío a domicilio'] : []);
    car.innerHTML = cab('Tus datos') + '<div class="cuerpo"><label class="campo">Nombre<input id="f-nombre" autocomplete="name" maxlength="80" value="' + esc(g.nombre||'') + '"></label>'
      + '<label class="campo">WhatsApp, a 10 dígitos<input id="f-tel" type="tel" inputmode="numeric" autocomplete="tel" maxlength="16" value="' + esc(g.tel||'') + '"></label>'
      + (ent.length > 1 ? '<label class="campo">Entrega<select id="f-entrega">' + ent.map(x => '<option>' + x + '</option>').join('') + '</select></label>' : '')
      + '<label class="campo">Comentario, opcional<textarea id="f-coment" rows="3" maxlength="300"></textarea></label><div class="error" id="f-error" role="alert"></div></div>'
      + '<div class="tot"><div class="suma"><span>Total</span><span>' + mxn(tot) + '</span></div><button class="b" id="b-enviar" data-a="enviar">Confirmar pedido</button>'
      + '<button class="b cla" style="margin-top:10px" data-a="volver">Volver</button><small>Sin pago en línea: te confirmamos existencia y forma de pago.</small></div>';
    return;
  }
  car.innerHTML = cab('Tu pedido') + '<div class="cuerpo">' + ks.map(k => { const l = linea(k);
      return '<div class="it"><div class="ph">' + (l.p.foto ? '<img src="' + esc(l.p.foto) + '" alt="">' : '') + '</div><div>' + esc(l.nombre) + '<small>' + mxn(l.precio) + '</small>'
        + '<div class="qty"><button data-a="car-qty" data-k="' + esc(k) + '" data-d="-1" aria-label="Menos">−</button><span>' + CARRO[k] + '</span><button data-a="car-qty" data-k="' + esc(k) + '" data-d="1" aria-label="Más">+</button></div></div>'
        + '<button class="quitar" data-a="quitar" data-k="' + esc(k) + '">Quitar</button></div>'; }).join('') + '</div>'
    + '<div class="tot"><div class="suma"><span>Total</span><span>' + mxn(tot) + '</span></div><button class="b" data-a="continuar">Continuar</button></div>';
}
function carrito(on){ const c = $('car'); if(!c) return; if(on){ if(VISTA === 'listo' && !ULTIMO) VISTA = 'lista'; pintarCarro(); } c.classList.toggle('on', on); }
function mensaje(r){
  return 'Hola, hice el pedido ' + r.folio + ' en la tienda en línea.\n\n'
    + (r.items||[]).map(i => i.qty + ' × ' + titulo(i.nombre) + ' — ' + mxn(i.importe)).join('\n')
    + '\n\nTotal: ' + mxn(r.total) + '\nNombre: ' + r.nombre + (r.entrega ? '\nEntrega: ' + r.entrega : '') + (r.comentario ? '\nComentario: ' + r.comentario : '');
}
async function enviar(){
  const err = $('f-error'), b = $('b-enviar'), falla = t => { err.textContent = t; };
  const nombre = ($('f-nombre').value || '').trim(), tel = ($('f-tel').value || '').replace(/\D/g,'');
  if(nombre.length < 2) return falla('Escribe tu nombre.');
  if(tel.length < 10 || tel.length > 13) return falla('Escribe tu WhatsApp a 10 dígitos.');
  try { localStorage.setItem('tienda_datos', JSON.stringify({ nombre, tel })); } catch(e){}
  const items = Object.keys(CARRO).map(k => { const [sku, mod] = k.split('|'); return { sku, sku_modelo: mod || null, qty: CARRO[k] }; });
  err.textContent = ''; b.disabled = true; b.textContent = 'Enviando…';
  const msgs = { inactiva:'La tienda no está recibiendo pedidos en este momento.', nombre_requerido:'Escribe tu nombre.', telefono_invalido:'Escribe tu WhatsApp a 10 dígitos.',
    sin_productos:'Tu pedido está vacío.', demasiados_productos:'Son demasiados productos para un solo pedido.', demasiados_pedidos:'Ya recibimos varios pedidos tuyos hoy. Escríbenos por WhatsApp.',
    producto_no_disponible:'Un producto ya no está disponible:', sin_existencia:'Ya no hay suficientes piezas de:', producto_invalido:'Revisa las cantidades de tu pedido.', producto_repetido:'Revisa tu pedido.' };
  try {
    const e = $('f-entrega'), r = await rpc('rpc_tienda_pedido_crear', { p_datos: { nombre, telefono: tel, entrega: e ? e.value : 'Recoger en tienda', comentario: ($('f-coment').value || '').trim(), items, token: PREVIA || undefined } });
    if(!r || !r.ok){ b.disabled = false; b.textContent = 'Confirmar pedido';
      falla((msgs[r && r.error] || 'No se pudo enviar el pedido. Intenta de nuevo.') + (r && r.detalle ? ' ' + titulo(r.detalle) + '.' : ''));
      if(r && (r.error === 'sin_existencia' || r.error === 'producto_no_disponible')) cargar(true);
      return; }
    ULTIMO = r; CARRO = {}; guardarCarro(); VISTA = 'listo'; pintarCarro();
  } catch(x){ b.disabled = false; b.textContent = 'Confirmar pedido'; falla('No hay conexión. Intenta de nuevo.'); }
}

// ── Acciones ────────────────────────────────────────────────────────────────
function accion(el, e){
  const a = el.dataset.a;
  if(a === 'mas'){ e.stopPropagation(); agregar(el.dataset.sku, null, 1); }
  else if(a === 'ficha') ficha(el.dataset.sku);
  else if(a === 'cat') setCat(el.dataset.c || '');
  else if(a === 'cerrar-ficha') cerrarFicha();
  else if(a === 'cerrar-modal') cerrarModal();
  else if(a === 'foto'){ $('fg').src = el.dataset.f; el.parentNode.querySelectorAll('button').forEach(x => x.classList.remove('on')); el.classList.add('on'); }
  else if(a === 'mod'){ F.mod = el.dataset.m; F.qty = 1; pintarFicha(); }
  else if(a === 'qty'){ const l = linea(clave(F.sku, F.mod)), max = l && Number(l.pocas||0) > 0 ? Number(l.pocas) : 99; F.qty = Math.min(max, Math.max(1, F.qty + Number(el.dataset.d))); $('cq').textContent = F.qty; }
  else if(a === 'agregar'){ agregar(F.sku, F.mod, F.qty); cerrarFicha(); }
  else if(a === 'compartir'){ const p = prod(F.sku), u = location.origin + location.pathname + '?p=' + encodeURIComponent(F.sku);
    if(navigator.share) navigator.share({ title: p.t, url: u }).catch(() => {});
    else if(navigator.clipboard) navigator.clipboard.writeText(u).then(() => aviso('Liga copiada')); }
  else if(a === 'garantia') modal('Garantías y cambios', '<div class="texto-largo">' + esc(limpio(tienda('garantia'))) + '</div>');
  else if(a === 'juego') abrirJuego();
  else if(a === 'jg-elegir') elegirJuego(el.dataset.j);
  else if(a === 'jg-guardar') guardarRecord();
  else if(a === 'carro-cerrar') carrito(false);
  else if(a === 'car-qty'){ const k = el.dataset.k, l = linea(k), max = l && Number(l.pocas||0) > 0 ? Number(l.pocas) : 99;
    CARRO[k] = Math.min(max, (CARRO[k]||0) + Number(el.dataset.d)); if(CARRO[k] <= 0) delete CARRO[k]; guardarCarro(); pintarCarro(); }
  else if(a === 'quitar'){ delete CARRO[el.dataset.k]; guardarCarro(); pintarCarro(); }
  else if(a === 'continuar'){ VISTA = 'datos'; pintarCarro(); const n = $('f-nombre'); if(n) n.focus(); }
  else if(a === 'volver'){ VISTA = 'lista'; pintarCarro(); }
  else if(a === 'enviar') enviar();
  else if(a === 'seguir'){ VISTA = 'lista'; ULTIMO = null; carrito(false); }
}
document.addEventListener('keydown', e => { if((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('card')){ e.preventDefault(); ficha(e.target.dataset.sku); } });

// ── Carga ───────────────────────────────────────────────────────────────────
function preparar(d){
  D = d; D.tienda = D.tienda || {}; D.negocio = D.negocio || {};
  P = (d.productos || []).map(p => {
    p.precio = Number(p.precio) || 0; const vs = (p.variantes || []).filter(v => Number(v.precio) > 0 || p.precio > 0);
    p.variantes = vs; if(vs.length){ const ps = vs.map(v => Number(v.precio) > 0 ? Number(v.precio) : p.precio); const mn = Math.min.apply(null, ps); p.desde = Math.max.apply(null, ps) > mn; p.precio = mn; }
    p.t = titulo(p.nombre); p.h = norm([p.nombre, p.categoria, cat(p.categoria), p.sku].join(' ')); return p;
  }).filter(p => p.precio > 0);
}
async function cargar(refresco){
  try {
    const d = await rpc('rpc_tienda_publica', { p_token: PREVIA });
    if(!d || !d.ok){ if(!refresco) cerrada(); return; }
    preparar(d);
    aplicarEstilo();
    if(!refresco){ montar(); leerCarro(); }
    const disp = P.filter(p => p.disponible).length;
    $('vivo').textContent = disp + (disp === 1 ? ' producto' : ' productos') + ' en existencia hoy';
    $('sub').textContent = 'Inventario actualizado a las ' + new Date(d.generado || Date.now()).toLocaleTimeString('es-MX', { hour:'2-digit', minute:'2-digit' });
    pintarNav(); pintarPortada(); pintarTV(); pintar(); pintarCarro();
    if(!refresco){ const s = new URLSearchParams(location.search).get('p'); if(s && prod(s)) ficha(s, true); }
  } catch(e){ if(!refresco) cerrada('No se pudo cargar la tienda. Revisa tu conexión y vuelve a intentar.'); }
}
function cerrada(msj){
  const n = esc(window.TENANT_NAME_LARGO || '');
  $('app').innerHTML = '<div class="cerrada">' + (T.logo ? '<img src="' + esc(T.logo) + '" alt="' + n + '" style="height:64px;margin-bottom:28px">' : '<div class="sobre">' + n + '</div>')
    + '<h1>' + (msj ? 'Volvemos enseguida.' : 'Muy pronto.') + '</h1><p>' + esc(msj || 'Estamos preparando nuestra tienda en línea.') + '</p></div>';
}
function iniciar(){
  const c = T.color || window.TENANT_COLOR;
  if(c) document.documentElement.style.setProperty('--acc', c);
  const n1 = neonDe(c), n2 = neonDe(c, true), raiz = document.documentElement.style;
  raiz.setProperty('--neon', n1.css); raiz.setProperty('--neon-rgb', n1.rgb);
  raiz.setProperty('--neon2', n2.css); raiz.setProperty('--neon2-rgb', n2.rgb);
  // Vista previa para el personal: el panel abre la tienda con #previa=<sesión>; se guarda sólo en esta pestaña y se quita de la dirección.
  try { const m = /[#&]previa=([^&]+)/.exec(location.hash); if(m){ sessionStorage.setItem('tienda_previa', decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname + location.search); }
        PREVIA = sessionStorage.getItem('tienda_previa') || null; } catch(e){}
  if(!SB_URL || !SB_KEY){ cerrada('Falta la configuración de la tienda.'); return; }
  $('app').innerHTML = '<div class="espera">Cargando…</div>';
  cargar(false);
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
