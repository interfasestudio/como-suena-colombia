"use strict";
const BASE = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
const COL = {CR: '#b8372d', EN: '#d9772a', VU: '#e0b03a'};
const MAR = '#b9d7e5', AGUA_C = '#4f93bf', NAC_AP = 17.3;
const AGUA = {'91': 'rio', '81': 'rio', '97': 'rio', '99': 'rio', '13': 'costa', '23': 'costa', '88': 'costa', '44': 'mar', '20': 'humedal', '25': 'humedal'};
const AGUA_T = {rio: ['Vive en el río', 'Depende de ríos sanos. Lo que pasa río arriba (deforestación, minería, contaminación) también la alcanza.'],
  costa: ['Vive entre la tierra y el agua', 'Su casa está donde la tierra se encuentra con el agua: manglares, ciénagas y playas. Si se pierden, se queda sin dónde vivir.'],
  mar: ['Vive en el mar', 'Lo que los ríos arrastran desde la tierra (basura, sedimentos, químicos) termina en el mar donde vive.'],
  humedal: ['Vive en humedales', 'Depende de humedales, que se secan o se rellenan para construir o cultivar.']};
const CATTXT = {CR: 'Podría desaparecer muy pronto', EN: 'Está en peligro', VU: 'Podría estar en peligro si nada cambia'};
const NIV = {VU: 1, EN: 2, CR: 3};
const CORTO = {'88': 'San Andrés', '54': 'Norte de Santander', '76': 'Valle del Cauca', '11': 'Bogotá'};
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const $ = s => document.querySelector(s);
// Solo se aceptan enlaces https:// en créditos y fuentes (defensa ante datos alterados)
const url = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? esc(u) : '#';
let ESP = {}, SON = {}, FOT = {}, SEL = null, DPT = null;

const GLYPHS = {};
maplibregl.addProtocol('glifo', async params => {
  const [, stack, range] = params.url.match(/^glifo:\/\/([^/]+)\/(.+)$/);
  GLYPHS[stack] = GLYPHS[stack] || fetch(BASE + 'fonts/' + decodeURIComponent(stack) + '.json').then(r => r.json());
  const b64 = (await GLYPHS[stack])[range];
  return {data: b64 ? Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer : new ArrayBuffer(0)};
});
const STYLE = {version: 8, glyphs: 'glifo://{fontstack}/{range}', sources: {},
  layers: [{id: 'bg', type: 'background', paint: {'background-color': MAR}}]};
const mobile = innerWidth <= 760;
const PAIS = [[-79.1, -4.3], [-66.8, 12.6]];
const PAD0 = () => mobile ? {top: 130, bottom: 200, left: 10, right: 10} : {top: 40, bottom: 40, left: 400, right: 60};
const map = new maplibregl.Map({container: 'map', style: STYLE, center: [-73.5, 4.5], zoom: 4,
  attributionControl: {customAttribution: 'DANE · RUNAP-PNN · MinAmbiente · CNMH'}, dragRotate: false, pitchWithRotate: false});
map.touchZoomRotate.disableRotation();
map.once('load', () => map.fitBounds(PAIS, {padding: PAD0(), duration: 0}));
map.addControl(new maplibregl.NavigationControl({showCompass: false}), 'bottom-right');
const inset = new maplibregl.Map({container: 'inset', style: STYLE, bounds: [[-81.83, 12.45], [-81.3, 13.42]],
  interactive: false, attributionControl: false});
// Promesas creadas junto con cada mapa: nunca se pierde el evento 'load',
// aunque los datos lleguen antes o después (en iPhone a veces se perdía y el mapa quedaba vacío)
const listo = m => new Promise(res => { if (m.isStyleLoaded()) res(); else m.once('load', res); });
const MAPA_LISTO = listo(map), INSET_LISTO = listo(inset);

const getJSON = p => fetch(BASE + 'data/' + p).then(r => { if (!r.ok) throw new Error(p); return r.json(); });

function capas(m, dp, rios, vec) {
  if (vec) {
    m.addSource('v', {type: 'geojson', data: vec});
    m.addLayer({id: 'v-fill', type: 'fill', source: 'v', paint: {'fill-color': '#e7e5d6'}});
    m.addLayer({id: 'v-line', type: 'line', source: 'v', filter: ['!', ['has', 'relleno']], paint: {'line-color': '#c9c4ad', 'line-width': .8}});
  }
  m.addSource('d', {type: 'geojson', data: dp, promoteId: 'c'});
  m.addLayer({id: 'd-fill', type: 'fill', source: 'd', paint: {
    'fill-color': ['match', ['get', 'cat'], 'CR', COL.CR, 'EN', COL.EN, 'VU', COL.VU, '#999'],
    'fill-opacity': ['case', ['boolean', ['feature-state', 'dim'], false], .15, ['boolean', ['feature-state', 'hov'], false], 1, .85]}});
  m.addLayer({id: 'd-line', type: 'line', source: 'd', paint: {'line-color': '#fbf8ee', 'line-width': 1.1}});
  m.addLayer({id: 'd-costa', type: 'line', source: 'd', paint: {'line-color': '#7fb0c9', 'line-width': 0}});
  if (rios) {
    m.addSource('r', {type: 'geojson', data: rios});
    m.addLayer({id: 'rios', type: 'fill', source: 'r', paint: {'fill-color': AGUA_C, 'fill-opacity': 1}});
    m.addLayer({id: 'rios-l', type: 'line', source: 'r', paint: {'line-color': AGUA_C, 'line-width': ['interpolate', ['linear'], ['zoom'], 4, .9, 8, 2.2]}});
  }
  m.addLayer({id: 'd-sel', type: 'line', source: 'd', paint: {'line-color': '#1d2a20',
    'line-width': ['case', ['boolean', ['feature-state', 'sel'], false], 3.2, 0]}});
}
const pt = (t, x, y, k) => ({type: 'Feature', properties: {t, k}, geometry: {type: 'Point', coordinates: [x, y]}});
const GEO = {type: 'FeatureCollection', features: [
  pt('M A R   C A R I B E', -77.2, 12.2, 'mar'), pt('O C É A N O\nP A C Í F I C O', -80.6, 3.2, 'mar'),
  pt('VENEZUELA', -66.6, 7.4, 'pais'), pt('BRASIL', -66.2, -1.6, 'pais'), pt('PERÚ', -74.6, -2.6, 'pais'),
  pt('ECUADOR', -78.4, -1.2, 'pais'), pt('PANAMÁ', -80.3, 8.4, 'pais'), pt('Río Orinoco', -67.784, 5.136, 'rio'), pt('Río Guaviare', -72.566, 2.656, 'rio'), pt('Río Inírida', -70.72, 2.213, 'rio'), pt('Río Magdalena', -73.822, 7.867, 'rio'), pt('Río Cauca', -74.784, 8.154, 'rio'), pt('Río Arauca', -71.691, 7.036, 'rio'), pt('Río Vichada', -69.74, 4.438, 'rio'), pt('Río Meta', -70.597, 5.418, 'rio'), pt('Río Vaupés', -71.209, 0.964, 'rio'), pt('Río Apaporis', -69.618, -1.163, 'rio'), pt('Río Caquetá', -74.184, -0.261, 'rio'), pt('Río Amazonas', -70.138, -4.017, 'rio'), pt('Río San Jorge', -75.344, 8.092, 'rio'), pt('Río Sinú', -75.896, 9.294, 'rio'), pt('Río Atrato', -76.752, 6.046, 'rio'), pt('Río San Juan', -76.758, 4.986, 'rio'), pt('Río Patía', -78.127, 1.872, 'rio'), pt('Río Putumayo', -73.88, -1.188, 'rio')]};

Promise.all([getJSON('dptos.json'), getJSON('especies.json'), getJSON('rios.json'), getJSON('sonidos.json').catch(() => ({})), getJSON('fotos.json').catch(() => ({})), getJSON('vecinos.json').catch(() => null)])
.then(([dp, esp, rios, son, fot, vec]) => {
  ESP = esp; SON = son; FOT = fot; DPT = dp;
  setTimeout(autores, 0);
  for (const f of dp.features) { const e = esp[f.properties.c]; f.properties.cat = e.cat; }
  const lbl = {type: 'FeatureCollection', features: Object.entries(esp).filter(([c]) => c !== '88').map(([c, e]) => ({type: 'Feature',
    properties: {c, t: CORTO[c] || e.dep}, geometry: {type: 'Point', coordinates: e.lbl}}))};
  const go = () => {
    capas(map, dp, rios, vec);
    map.addSource('geo', {type: 'geojson', data: GEO});
    map.addLayer({id: 'geo-mar', type: 'symbol', source: 'geo', filter: ['==', ['get', 'k'], 'mar'], layout: {'text-field': ['get', 't'],
      'text-font': ['NotoSansMedium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 7, 15], 'text-max-width': 30, 'text-line-height': 1.4},
      paint: {'text-color': '#3f7fa6', 'text-opacity': .85}});
    map.addLayer({id: 'geo-pais', type: 'symbol', source: 'geo', filter: ['==', ['get', 'k'], 'pais'], layout: {'text-field': ['get', 't'],
      'text-font': ['NotoSansMedium'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 7, 14], 'text-letter-spacing': .25},
      paint: {'text-color': '#8f8c75'}});
    map.addLayer({id: 'rios-t', type: 'symbol', source: 'geo', minzoom: 5.4, filter: ['==', ['get', 'k'], 'rio'], layout: {'text-field': ['get', 't'],
      'text-font': ['NotoSansMedium'], 'text-size': 11, 'text-offset': [0, .9]}, paint: {'text-color': '#2c6b93', 'text-halo-color': '#fbf8eecc', 'text-halo-width': 1.4}});
    map.addSource('lbl', {type: 'geojson', data: lbl, promoteId: 'c'});
    map.addLayer({id: 'oido', type: 'circle', source: 'lbl', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['boolean', ['feature-state', 'oido'], false], 4, 0], 8, ['case', ['boolean', ['feature-state', 'oido'], false], 7, 0]],
      'circle-color': '#1d2a20', 'circle-stroke-color': '#fbf8ee', 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'oido'], false], 1.5, 0], 'circle-translate': [0, -12]}});
    map.addLayer({id: 'lbl', type: 'symbol', source: 'lbl', layout: {'text-field': ['get', 't'], 'text-font': ['NotoSansMedium'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 14], 'text-max-width': 7, 'text-padding': 1},
      paint: {'text-color': '#1d2a20', 'text-halo-color': '#fbf8eecc', 'text-halo-width': 1.4}});
    // cuadrícula de opciones
    const sel = $('#sel');
    Object.entries(esp).sort((a, b) => a[1].dep.localeCompare(b[1].dep, 'es')).forEach(([c, e]) => sel.add(new Option(`${e.dep} · ${e.comun}`, c)));
  };
  MAPA_LISTO.then(go);
  INSET_LISTO.then(() => capas(inset, dp, null, null));
}).catch(e => { $('#ctl').insertAdjacentHTML('beforeend', '<p class="note">No se pudieron cargar los datos. Recarga la página.</p>'); console.error(e); });

// --- interacción ---
let hov = null;
const tip = $('#tip');
map.on('mousemove', 'd-fill', e => {
  const c = e.features[0].properties.c, x = ESP[c];
  if (hov !== c) { if (hov) map.setFeatureState({source: 'd', id: hov}, {hov: false}); hov = c; map.setFeatureState({source: 'd', id: c}, {hov: true}); }
  map.getCanvas().style.cursor = 'pointer';
  tip.innerHTML = `<b>${esc(x.dep)}</b>${esc(x.comun)} · ${esc(x.catN)}`;
  tip.style.display = 'block'; tip.style.left = (e.point.x + 14) + 'px'; tip.style.top = (e.point.y + 14) + 'px';
});
map.on('mouseleave', 'd-fill', () => { if (hov) map.setFeatureState({source: 'd', id: hov}, {hov: false}); hov = null; tip.style.display = 'none'; map.getCanvas().style.cursor = ''; });
map.on('click', 'd-fill', e => elegir(e.features[0].properties.c, true));
$('#inset').addEventListener('click', () => elegir('88', true));
$('#sel').addEventListener('change', e => e.target.value && elegir(e.target.value, true));

// leyenda: resaltar una categoría
let catSel = null;
function filtrar(cat) {
  for (const c in ESP) {
    const dim = cat === 'agua' ? !AGUA[c] : !!cat && ESP[c].cat !== cat;
    map.setFeatureState({source: 'd', id: c}, {dim});
    inset.getSource('d') && inset.setFeatureState({source: 'd', id: c}, {dim});
  }
}
document.querySelectorAll('#leg button').forEach(b => {
  b.addEventListener('mouseenter', () => !catSel && filtrar(b.dataset.c));
  b.addEventListener('mouseleave', () => !catSel && filtrar(null));
  b.addEventListener('click', () => {
    catSel = catSel === b.dataset.c ? null : b.dataset.c;
    document.querySelectorAll('#leg button').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === catSel));
    $('#tAG').checked = false;
    filtrar(catSel);
  });
});

// capas B (se cargan al activarlas)
const cargadas = {};
async function capaB(id, on) {
  if (on && !cargadas[id]) {
    cargadas[id] = true;
    if (id === 'ap') {
      const g = await getJSON('runap.json');
      map.addSource('ap', {type: 'geojson', data: g});
      map.addLayer({id: 'ap-f', type: 'fill', source: 'ap', paint: {'fill-color': '#3d8b4a', 'fill-opacity': .6}}, 'd-line');
      map.addLayer({id: 'ap-l', type: 'line', source: 'ap', paint: {'line-color': '#2f6b3a', 'line-width': .8}}, 'd-line');
    } else if (id === 'car') {
      const g = await getJSON('car.json');
      map.addSource('car', {type: 'geojson', data: g});
      map.addLayer({id: 'car-l', type: 'line', source: 'car', paint: {'line-color': '#2a2a22', 'line-width': 1.6, 'line-dasharray': [3, 2]}}, 'd-sel');
    }
  }
  const ls = {ap: ['ap-f', 'ap-l'], car: ['car-l'], r: ['rios', 'rios-l', 'rios-t']}[id];
  for (const l of ls) map.getLayer(l) && map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none');
  if (id === 'ap') map.setPaintProperty('d-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'dim'], false], .15,
    ['boolean', ['feature-state', 'hov'], false], on ? .6 : 1, on ? .35 : .85]);
}
$('#tAP').addEventListener('change', e => capaB('ap', e.target.checked));
$('#tCAR').addEventListener('change', e => capaB('car', e.target.checked));
$('#tR').addEventListener('change', e => capaB('r', e.target.checked));
$('#tAG').addEventListener('change', e => {
  catSel = e.target.checked ? 'agua' : null;
  document.querySelectorAll('#leg button').forEach(x => x.setAttribute('aria-pressed', false));
  filtrar(catSel);
  if (e.target.checked) { $('#tR').checked = true; capaB('r', true); }
});

// --- ficha ---
const au = $('#au');
function ficha(c) {
  const e = ESP[c], s = SON[c], f = FOT[c], n = NIV[e.cat];
  const sema = [1, 2, 3].map(i => `<span style="background:${i <= n ? COL[e.cat] : ''}"></span>`).join('');
  const sonido = s
    ? `<button class="play" id="pl"><i>▶</i>${s.ambiente ? 'Escuchar dónde vive' : 'Escuchar a ' + esc(e.comun.toLowerCase())}<span class="bars"><b></b><b></b><b></b><b></b></span></button>
       ${s.ambiente ? `<div class="cred" style="color:var(--ink)">No encontramos una grabación libre de este animal. Así suena ${esc(s.ambiente)}, un lugar como donde vive.</div>` : ''}
       <div class="cred">${s.ambiente ? 'Sonido de ambiente' : 'Grabación'} <a href="${url(s.url)}" target="_blank" rel="noopener">${esc(s.xc)}</a>${s.autor ? ` de ${esc(s.autor)}` : ''}, vía ${esc(s.fuente || 'xeno-canto')}${s.licencia ? ` · ${esc(s.licencia)}` : ''}${s.lugar ? `<br>Grabado en ${esc(s.lugar)}` : ''}</div>`
    : `<button class="play" disabled><i>♪</i>Sin grabación disponible</button>
       <div class="cred" style="color:var(--ink)">No encontramos una grabación libre y real de este animal: casi nadie ha logrado grabarlo. Ese silencio también dice cuánto nos falta por conocerlo.</div>`;
  const cars = e.car.map(a => `<li><span><strong>${esc(a.s)}</strong><br><span style="color:var(--mute)">${esc(a.n)}</span></span></li>`).join('');
  const aps = e.ap_top.map(a => `<li><a href="${url(a.u)}" target="_blank" rel="noopener">${esc(a.n)}</a><small>${esc(a.k)}</small></li>`).join('');
  $('#fi').innerHTML = `
  <div class="fh"><button class="x" aria-label="Cerrar ficha">×</button>
    ${f ? `<figure class="foto"><img src="${BASE}fotos/${esc(f.archivo)}" alt="${esc(e.comun)}" style="object-position:${esc(f.pos || '50% 50%')}" loading="lazy">
      <figcaption>${f.nota ? esc(f.nota) + '<br>' : ''}${f.ilus ? 'Ilustración de referencia hecha para este visor. No es una foto: los colores y la forma son aproximados.' : `Foto: <a href="${url(f.url)}" target="_blank" rel="noopener">${esc(f.autor)}</a>, vía iNaturalist · ${esc(f.licencia)} · ${esc(f.lugar)}`}</figcaption></figure>` : ''}
    <div class="dep">${esc(e.dep)}</div>
    <h3>${esc(e.comun)}</h3><div class="sci">${esc(e.sci)}</div>
    ${AGUA[c] ? `<span class="tag">● ${AGUA_T[AGUA[c]][0]}</span>` : ''}
    ${sonido}
    ${s && !s.ambiente ? '<p class="eco">Si esta especie desaparece, este sonido solo existiría en grabaciones como esta.</p>' : ''}
  </div>
  <div class="sec"><h4>¿Está en peligro?</h4>
    <div class="cat"><div class="sema">${sema}</div><div><strong>${CATTXT[e.cat]}</strong>
    <span class="tec">${esc(e.catN)} (${e.cat}) · Resolución 0126 de 2024</span></div></div>
    <p style="margin:12px 0 0">${esc(e.dato)}</p>
    ${AGUA[c] ? `<p style="margin:10px 0 0"><strong>Su relación con el agua.</strong> ${AGUA_T[AGUA[c]][1]}</p>` : ''}
    ${e.ref ? `<p class="note" style="margin-top:8px">¿Por qué aquí? Fuente: <a href="${url(e.ref.u)}" target="_blank" rel="noopener">${esc(e.ref.t)}</a></p>` : ''}
  </div>
  <div class="sec"><h4>¿Qué dice la ley?</h4>
    <ul class="ley">
      <li><span>Está en la <strong>lista oficial de especies amenazadas</strong> del país.<span class="tec">Resolución 0126 de 2024, MinAmbiente</span></span></li>
      <li><span><strong>Cazarla es un delito.</strong><span class="tec">Caza ilegal · art. 328B del Código Penal (Ley 2111 de 2021)</span></span></li>
      <li><span><strong>Comprarla, venderla o tenerla en casa sin permiso también.</strong><span class="tec">Tráfico de fauna · art. 328A del Código Penal (Ley 2111 de 2021)</span></span></li>
    </ul>
  </div>
  <div class="sec"><h4>¿Quién la cuida aquí?</h4>
    <ul class="ley">${cars}</ul>
    <p class="note">Si ves que la cazan o la venden, denúncialo ante esta autoridad ambiental o la Policía.<span class="tec">Autoridad ambiental regional · Ley 99 de 1993</span></p>
  </div>
  <div class="sec"><h4>Naturaleza protegida en ${esc(CORTO[c] || e.dep)}</h4>
    <div class="pct"><b>${String(e.ap_pct).replace('.', ',')} %</b><span>del departamento es área protegida</span></div>
    <div class="cmp"><i style="width:${Math.min(100, e.ap_pct)}%"></i><u style="left:${NAC_AP}%"></u></div>
    <div class="cmpl"><span>0 %</span><span>▲ promedio del país: ${String(NAC_AP).replace('.', ',')} %</span><span>100 %</span></div>
    <p style="font-size:14px;margin:0 0 12px">${e.ap_pct >= NAC_AP ? 'Está por encima del promedio del país.' : 'Está por debajo del promedio del país.'} Aun así, la especie también vive fuera de estas áreas, donde la protege solo la ley.</p>
    <ul class="aps">${aps}</ul>
    <p class="note">${e.ap_n} áreas protegidas registradas${e.ap_rnsc ? `, de ellas ${e.ap_rnsc} reservas privadas de la sociedad civil` : ''}. Estar en el departamento no significa que la especie viva en todas.<span class="tec">Áreas del RUNAP · Sistema Nacional de Áreas Protegidas (SINAP)</span></p>
    <button class="btn" id="verAP">Ver áreas protegidas en el mapa</button>
  </div>
  <div class="sec tu" style="border:0"><h4>¿Y tú qué puedes hacer?</h4>
    <ol>
      <li>No compres animales silvestres, ni sus pieles, plumas, huevos o carne.</li>
      <li>Si ves que la cazan o la venden, denúncialo ante ${esc(e.car[0]?.s || 'la autoridad ambiental')} o la Policía.</li>
      <li>Visita las áreas protegidas con guías locales y sin dejar rastro.</li>
      <li>Comparte este visor: lo que no se conoce, no se cuida.</li>
    </ol>
    <button class="btn compartir" type="button">↗ Compartir el visor</button>
  </div>`;
  $('#fi').classList.add('on'); document.body.classList.add('fon');
  $('#fi .x').onclick = cerrar;
  $('#verAP').onclick = () => { $('#tAP').checked = true; capaB('ap', true); };
  const pl = $('#pl');
  if (pl) pl.onclick = () => tocar(c);
}
function tocar(c) {
  const s = SON[c], pl = $('#pl'); if (!s || !pl) return;
  if (!au.paused && au.dataset.c === c) { au.pause(); return; }
  au.src = BASE + 'sonidos/' + s.archivo; au.dataset.c = c;
  // ganancia en el reproductor (las grabaciones con licencia ND no se editan)
  try {
    if (!window.AC) { window.AC = new (window.AudioContext || window.webkitAudioContext)(); window.GN = AC.createGain(); const LM = AC.createDynamicsCompressor(); LM.threshold.value = -4; LM.knee.value = 2; LM.ratio.value = 20; LM.attack.value = .002; LM.release.value = .15; AC.createMediaElementSource(au).connect(GN).connect(LM).connect(AC.destination); }
    AC.resume(); GN.gain.value = Math.pow(10, (s.gain || 0) / 20);
  } catch (e) {}
  au.play().catch(() => {});
}
const OIDOS = new Set();
au.addEventListener('play', () => {
  $('#pl')?.classList.add('playing');
  const c = au.dataset.c;
  if (c && !OIDOS.has(c)) {
    OIDOS.add(c);
    map.getSource('lbl') && map.setFeatureState({source: 'lbl', id: c}, {oido: true});
    $('#nOid').textContent = OIDOS.size; $('#bOid').style.width = (OIDOS.size / 33 * 100) + '%';
  }
});
['pause', 'ended'].forEach(ev => au.addEventListener(ev, () => $('#pl')?.classList.remove('playing')));
function cerrar() {
  $('#fi').classList.remove('on'); document.body.classList.remove('fon'); au.pause();
  if (SEL) { map.setFeatureState({source: 'd', id: SEL}, {sel: false}); inset.setFeatureState({source: 'd', id: SEL}, {sel: false}); }
  SEL = null; $('#sel').value = '';
}
function elegir(c, sonar) {
  $('#pista')?.classList.add('off');
  if (SEL) { map.setFeatureState({source: 'd', id: SEL}, {sel: false}); inset.setFeatureState({source: 'd', id: SEL}, {sel: false}); }
  SEL = c; map.setFeatureState({source: 'd', id: c}, {sel: true}); inset.setFeatureState({source: 'd', id: c}, {sel: true});
  $('#sel').value = c;
  ficha(c);
  const b = ESP[c].bbox;
  if (c !== '88') map.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: mobile ? {top: 20, bottom: Math.round(innerHeight * .6) + 10, left: 20, right: 20} : {top: 60, bottom: 60, left: 400, right: 440}, maxZoom: 8.5, duration: 900});
  if (sonar && SON[c]) tocar(c);
}
addEventListener('keydown', e => e.key === 'Escape' && cerrar());
$('#mas').addEventListener('click', () => { const o = $('#ctl').classList.toggle('abierto'); $('#mas').setAttribute('aria-expanded', o); $('#mas').textContent = o ? 'Ocultar' : 'Ver leyenda, capas y fuentes'; });

// ——— Correo armado en el navegador (los robots que recolectan correos no lo leen del HTML)
const MAIL = ['interfasestudio', 'gmail.com'].join('@');
document.querySelectorAll('.mail').forEach(el => { const a = document.createElement('a');
  a.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Cómo suena Colombia'); a.textContent = MAIL; el.replaceWith(a); });

// ——— Aviso de entrada (una vez) y desde el enlace del panel
const showAviso = () => { $('#aviso').hidden = false; $('#avok').focus(); };
$('#avok').onclick = () => { $('#aviso').hidden = true; try { localStorage.setItem('csc-aviso-v1', '1'); } catch (e) {} };
$('#avver').onclick = showAviso;
$('#aviso').addEventListener('keydown', e => { if (e.key === 'Escape') $('#avok').click(); });
{ let visto = false; try { visto = localStorage.getItem('csc-aviso-v1') === '1'; } catch (e) {} if (!visto) showAviso(); }

// ——— Compartir el visor
const URL_PUB = /claude|localhost|127\.0\.0\.1/.test(location.hostname)
  ? 'https://claude.ai/artifact/9gj3MkmuSa1MjjrgCv938x' : location.href.replace(/[#?].*$/, '');
const TXT_SH = 'Escucha a los animales en peligro de extinción de Colombia, uno por departamento, y lo que dice la ley para protegerlos.';
const enc = encodeURIComponent;
document.querySelectorAll('.redes-sh').forEach(el => el.innerHTML =
  `<a href="https://wa.me/?text=${enc(TXT_SH + ' ' + URL_PUB)}" target="_blank" rel="noopener">WhatsApp</a>` +
  `<a href="https://www.facebook.com/sharer/sharer.php?u=${enc(URL_PUB)}" target="_blank" rel="noopener">Facebook</a>` +
  `<a href="https://twitter.com/intent/tweet?text=${enc(TXT_SH)}&url=${enc(URL_PUB)}" target="_blank" rel="noopener">X</a>` +
  `<a href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(URL_PUB)}" target="_blank" rel="noopener">LinkedIn</a>`);
function compartir() {
  $('#refl').hidden = true;
  $('#shurl').value = URL_PUB; $('#shcp').textContent = 'Copiar';
  $('#shmas').hidden = !navigator.share;
  $('#shm').hidden = false; $('#shcp').focus();
}
$('#shcp').onclick = async () => {
  let ok = false;
  try { await navigator.clipboard.writeText(URL_PUB); ok = true; } catch (e) {}
  if (!ok) { const i = $('#shurl'); i.focus(); i.select(); try { ok = document.execCommand('copy'); } catch (e) {} }
  $('#shcp').textContent = ok ? '¡Copiado!' : 'Selecciónalo y cópialo';
};
$('#shmas').onclick = async () => { try { await navigator.share({title: 'Cómo suena Colombia', text: TXT_SH, url: URL_PUB}); } catch (e) {} };
$('#shok').onclick = () => { $('#shm').hidden = true; };
$('#shm').addEventListener('keydown', e => { if (e.key === 'Escape') $('#shok').click(); });
$('#shm').addEventListener('click', e => { if (e.target.id === 'shm') $('#shok').click(); });
document.addEventListener('click', e => { const b = e.target.closest('.compartir'); if (b) compartir(); });

// ——— Escuchar al azar y pista sobre el mapa
$('#azar').onclick = () => {
  const todos = Object.keys(ESP), libres = todos.filter(c => !OIDOS.has(c));
  const pool = libres.length ? libres : todos;
  const c = pool[Math.floor(Math.random() * pool.length)];
  map.getSource('d') ? elegir(c, true) : MAPA_LISTO.then(() => elegir(c, true));
};
const quitarPista = () => $('#pista').classList.add('off');

// ——— Reflexión a la quinta voz (una sola vez)
au.addEventListener('play', () => {
  quitarPista();
  if (OIDOS.size !== 5) return;
  let visto = false; try { visto = localStorage.getItem('csc-refl-v1') === '1'; } catch (e) {}
  if (visto) return;
  try { localStorage.setItem('csc-refl-v1', '1'); } catch (e) {}
  setTimeout(() => { $('#refl').hidden = false; $('#rfok').focus(); }, 1500);
});
$('#rfok').onclick = () => { $('#refl').hidden = true; };
$('#refl').addEventListener('keydown', e => { if (e.key === 'Escape') $('#rfok').click(); });

// ——— Lista completa de autores (sonidos y fotos)
function autores() {
  const linea = (dep, tipo, a, lic, u) => `<p>${esc(dep)} · ${tipo}: <a href="${url(u)}" target="_blank" rel="noopener">${esc(a)}</a> (${esc(lic)})</p>`;
  let h = '';
  Object.keys(ESP).sort((a, b) => ESP[a].dep.localeCompare(ESP[b].dep, 'es')).forEach(c => {
    const s = SON[c], f = FOT[c];
    if (s) h += linea(ESP[c].dep, s.ambiente ? 'sonido de ambiente' : 'sonido', s.autor, s.licencia, s.url);
    if (f && !f.ilus) h += linea(ESP[c].dep, 'foto', f.autor, f.licencia, f.url);
  });
  $('#autores').innerHTML = h;
}
