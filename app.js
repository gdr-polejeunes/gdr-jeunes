import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { GRILLES, POINTS, LIBELLES, score } from './grilles.js';

const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const app = $('#app');
const CATS = ['U16', 'U19'];
const GROUPES = ['U16', 'U19', 'CE'];
const LIB = { U16: 'U16', U19: 'U19', CE: 'Centre' };
const URL_APP = location.origin + location.pathname.replace(/index\.html$/, '');

// ---------- Utilitaires ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toLocaleDateString('sv-SE');
const fmtDate = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const nomJ = j => esc(`${j.prenom} ${j.nom || ''}`.trim());
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} },
};
let state = { role: store.get('gdr_role'), code: store.get('gdr_code'), staff: null, cat: store.get('gdr_cat') || 'U16' };

function toast(msg, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

async function api(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    if (/Code encadrant invalide/.test(error.message)) { logout(); toast('Code encadrant invalide', true); }
    throw error;
  }
  return data;
}
const S = (fn, args = {}) => api(fn, { p_code: state.code, ...args });
const fail = e => { console.error(e); toast(e.message || 'Erreur', true); };

function show(html, nav = '') {
  app.innerHTML = html;
  $('#bottomnav').innerHTML = nav;
  $('#bottomnav').hidden = !nav;
  window.scrollTo(0, 0);
}

function header() {
  const who = state.role === 'staff' && state.staff ? esc(state.staff.nom) : '';
  $('#who').innerHTML = state.role
    ? `${who ? `<span class="muted">${who}</span>` : ''}<button class="link" id="logout">Quitter</button>`
    : '';
  const b = $('#logout');
  if (b) b.onclick = () => { if (confirm('Se déconnecter de l\u2019appli ?')) { logout(); route(); } };
}

function logout() {
  store.del('gdr_role'); store.del('gdr_code');
  state = { ...state, role: null, code: null, staff: null };
  location.hash = '';
  header();
}

function staffNav(active) {
  const items = [['presences', 'Présences', 'M4 4h16v16H4z'], ['matchs', 'Matchs', 'M12 3l9 9-9 9-9-9z'],
    ['evals', 'Évaluations', 'M5 19V9m7 10V5m7 14v-7'], ['joueurs', 'Joueurs', 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0']];
  return items.map(([h, l, d]) => `<a href="#${h}" class="${active === h ? 'on' : ''}">
    <svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${l}</span></a>`).join('');
}

function catSwitch(avecCentre = false) {
  if (!avecCentre && state.cat === 'CE') state.cat = 'U16';
  return `<div class="seg" id="cats">${(avecCentre ? GROUPES : CATS).map(c => `<button data-c="${c}" class="${state.cat === c ? 'on' : ''}">${LIB[c]}</button>`).join('')}</div>`;
}
function bindCats(cb) {
  $$('#cats button').forEach(b => b.onclick = () => { state.cat = b.dataset.c; store.set('gdr_cat', state.cat); cb(); });
}

// ---------- Routeur ----------
async function route() {
  const p = new URLSearchParams(location.search);
  if (p.get('code') || p.get('staff')) {
    state.role = p.get('staff') ? 'staff' : 'joueur';
    state.code = (p.get('staff') || p.get('code')).toUpperCase();
    store.set('gdr_role', state.role); store.set('gdr_code', state.code);
    history.replaceState(null, '', location.pathname + location.hash);
  }
  const h = location.hash.slice(1);
  header();
  if (h === 'installer') return installer();
  if (!state.role) return accueil();
  if (state.role === 'joueur') return vueJoueur();

  try {
    if (!state.staff) { state.staff = await S('staff_login'); header(); }
  } catch (e) { return accueil(); }

  const [page, id, id2] = h.split('/');
  try {
    if (page === 'match' && id) return await matchDetail(id);
    if (page === 'matchs') return await matchs();
    if (page === 'eval' && id) return await evalJoueur(id, id2);
    if (page === 'evals') return await evals();
    if (page === 'joueurs') return await joueurs();
    if (page === 'encadrants') return await encadrants();
    if (page === 'sporteasy') return await pageSportEasy();
    return await presences();
  } catch (e) { fail(e); }
}
window.addEventListener('hashchange', route);

// ---------- Accueil ----------
function accueil() {
  show(`<section class="hero">
    <img src="logo.png" alt="Grand Dole Rugby" class="logo-big">
    <h1>Pôle Jeunes</h1>
    <p class="muted">U16 · U19 · Grand Dole Rugby</p>
  </section>
  <form class="card stack" id="fj">
    <h2>Je suis joueur</h2>
    <input name="code" placeholder="Mon code (6 caractères)" autocomplete="off" autocapitalize="characters" maxlength="6" required>
    <button class="btn">Voir ma fiche</button>
  </form>
  <form class="card stack" id="fs">
    <h2>Je suis encadrant</h2>
    <input name="code" placeholder="Code encadrant (8 caractères)" autocomplete="off" autocapitalize="characters" maxlength="8" required>
    <button class="btn">Accéder à l'espace staff</button>
  </form>
  <a class="card install-link" href="#installer">📲 Installer l'appli sur mon téléphone</a>`);

  $('#fj').onsubmit = async e => {
    e.preventDefault();
    const code = e.target.code.value.trim().toUpperCase();
    try {
      const d = await api('ma_fiche', { p_code: code });
      if (!d.joueur) return toast('Code joueur inconnu', true);
      state.role = 'joueur'; state.code = code;
      store.set('gdr_role', 'joueur'); store.set('gdr_code', code);
      route();
    } catch (err) { fail(err); }
  };
  $('#fs').onsubmit = async e => {
    e.preventDefault();
    const code = e.target.code.value.trim().toUpperCase();
    try {
      state.staff = await api('staff_login', { p_code: code });
      state.role = 'staff'; state.code = code;
      store.set('gdr_role', 'staff'); store.set('gdr_code', code);
      location.hash = '#presences';
      route();
    } catch { toast('Code encadrant invalide', true); }
  };
}

// ---------- Tuto installation ----------
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });

function installer() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Snapchat|Line\//.test(ua);

  const iosBloc = `<div class="card">
    <h2> iPhone / iPad</h2>
    <ol class="steps">
      <li>Ouvre ce lien dans <b>Safari</b>.<br><span class="muted">Si tu l'as ouvert depuis WhatsApp ou Instagram : touche les <b>•••</b> ou la boussole puis « Ouvrir dans Safari ».</span></li>
      <li>Touche le bouton <b>Partager</b> <span class="ico">⬆︎</span> (carré avec une flèche, en bas de l'écran).</li>
      <li>Fais défiler et choisis <b>« Sur l'écran d'accueil »</b>.</li>
      <li>Touche <b>« Ajouter »</b> en haut à droite.</li>
      <li>Ouvre l'appli <b>GDR Jeunes</b> depuis ton écran d'accueil et entre ton code.</li>
    </ol></div>`;
  const androidBloc = `<div class="card">
    <h2>🤖 Android</h2>
    ${installEvent ? '<button class="btn" id="install">Installer l\u2019appli maintenant</button>' : ''}
    <ol class="steps">
      <li>Ouvre ce lien dans <b>Chrome</b>.<br><span class="muted">Depuis WhatsApp : touche ⋮ puis « Ouvrir dans Chrome ».</span></li>
      <li>Touche le menu <b>⋮</b> en haut à droite.</li>
      <li>Choisis <b>« Installer l'application »</b> (ou « Ajouter à l'écran d'accueil »).</li>
      <li>Confirme avec <b>« Installer »</b>.</li>
      <li>Ouvre l'appli <b>GDR Jeunes</b> depuis ton écran d'accueil et entre ton code.</li>
    </ol></div>`;

  show(`<a href="#" class="back">← Retour</a>
    <section class="card center">
      <img src="icon-192.png" class="app-icon" alt="">
      <h1>Installer l'appli GDR Jeunes</h1>
      <p class="muted">Gratuit, sans store, sans compte. 1 minute.</p>
      ${installee ? '<p class="ok">✓ L\u2019appli est déjà installée sur ce téléphone.</p>' : ''}
      ${inApp ? '<p class="warn">Tu es dans le navigateur d\u2019une autre appli : ouvre d\u2019abord le lien dans Safari (iPhone) ou Chrome (Android).</p>' : ''}
    </section>
    ${android ? androidBloc + iosBloc : iosBloc + androidBloc}
    <p class="muted center small">Ton code personnel ne change pas : garde-le pour toi.<br>Sur iPhone, l'appli installée demande le code une seule fois.</p>`);

  const b = $('#install');
  if (b) b.onclick = async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; installer(); };
}

// ---------- Vue joueur ----------
async function vueJoueur() {
  show('<p class="center muted">Chargement…</p>');
  let d;
  try { d = await api('ma_fiche', { p_code: state.code }); } catch (e) { return fail(e); }
  if (!d.joueur) { logout(); toast('Code joueur inconnu ou désactivé', true); return accueil(); }

  const pres = d.presences || [];
  const nbP = pres.filter(p => p.statut === 'present').length;
  const taux = pres.length ? Math.round(nbP / pres.length * 100) : null;
  const joues = (d.matchs || []).filter(m => m.selection);
  const essais = joues.reduce((s, m) => s + (m.essais || 0), 0);
  const lab = { present: 'Présent', absent: 'Absent', excuse: 'Excusé' };

  show(`<section class="card player-head">
      <h1>${esc(d.joueur.prenom)} ${esc(d.joueur.nom)}</h1>
      <span><span class="badge">${d.joueur.categorie}</span>${d.joueur.centre ? ' <span class="badge gris">Centre</span>' : ''}</span>
    </section>
    <div class="kpis">
      <div><b>${taux ?? '–'}${taux != null ? '%' : ''}</b><span>Présence</span></div>
      <div><b>${joues.length}</b><span>Matchs joués</span></div>
      <div><b>${essais}</b><span>Essais</span></div>
    </div>
    <h2 class="title">Mes matchs</h2>
    ${(d.matchs || []).map(m => `<article class="card match">
      <div class="match-top"><span>${fmtDate(m.date)}${m.heure ? ' · ' + esc(m.heure) : ''} · ${m.domicile ? 'Domicile' : 'Extérieur'}</span>
        <b class="score">${m.score_gdr ?? '–'} – ${m.score_adv ?? '–'}</b></div>
      <h3>GDR vs ${esc(m.adversaire)}</h3>
      ${m.competition ? `<p class="muted small comp">${esc(m.competition)}</p>` : ''}
      ${m.date >= today() && !m.selection ? '<p class="muted">À venir</p>' : m.selection ? `<p class="muted">${m.titulaire ? 'Titulaire' : 'Remplaçant'} · ${m.minutes} min · ${m.essais} essai(s) · ${m.plaquages} plaquage(s) · ${m.franchissements} franchissement(s)${m.carton ? ` · carton ${m.carton}` : ''}</p>
        ${m.note ? `<p><span class="note">${m.note}/10</span></p>` : ''}
        ${m.feedback ? `<p class="retour"><b>Retour du coach</b><br>${esc(m.feedback).replace(/\n/g, '<br>')}</p>` : ''}`
        : '<p class="muted">Non sélectionné</p>'}
    </article>`).join('') || '<p class="muted card">Aucun match pour le moment.</p>'}
    <h2 class="title">Mes présences (${nbP}/${pres.length})</h2>
    <div class="card">${pres.map(p => `<div class="row-line"><span>${fmtDate(p.date)}${p.groupe === 'CE' ? ' <span class="se-tag">Centre</span>' : ''}</span><span class="chip ${p.statut}">${lab[p.statut]}</span></div>`).join('') || '<p class="muted">Aucune séance enregistrée.</p>'}</div>
    <a class="card install-link" href="#installer">📲 Installer l'appli sur mon téléphone</a>`);
}

// ---------- Staff : présences ----------
async function presences() {
  if (!state.date) state.date = today();
  show(`<div class="toolbar">${catSwitch(true)}<input type="date" id="date" value="${state.date}"></div>
    <div id="mois" class="chips"></div>
    <div id="liste"><p class="muted center">Chargement…</p></div>`, staffNav('presences'));
  bindCats(presences);
  $('#date').onchange = e => { state.date = e.target.value; presences(); };

  const dd = new Date(state.date + 'T12:00');
  const debut = new Date(dd.getFullYear(), dd.getMonth(), 1).toLocaleDateString('sv-SE');
  const fin = new Date(dd.getFullYear(), dd.getMonth() + 1, 0).toLocaleDateString('sv-SE');
  const [d, mois] = await Promise.all([
    S('staff_seance', { p_date: state.date, p_cat: state.cat }),
    S('staff_seances_mois', { p_cat: state.cat, p_debut: debut, p_fin: fin }),
  ]);
  const sid = d.seance_id;
  $('#mois').innerHTML = mois.map(s => `<button class="chip-date ${s.date === state.date ? 'on' : ''}" data-d="${s.date}">
    ${new Date(s.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}${s.nb ? `<small>${s.nb_present}/${s.nb}</small>` : ''}</button>`).join('');
  $$('#mois .chip-date').forEach(b => b.onclick = () => { state.date = b.dataset.d; presences(); });
  const compte = () => {
    const c = { present: 0, absent: 0, excuse: 0 };
    $$('.pres-row').forEach(r => { if (r.dataset.s) c[r.dataset.s]++; });
    $('#compte').textContent = `${c.present} présents · ${c.absent} absents · ${c.excuse} excusés · ${d.joueurs.length} joueurs`;
  };

  $('#liste').innerHTML = `<div class="card">
    ${d.nom || d.heure ? `<div class="seance-info"><b>${esc(d.nom || 'Séance')}</b>${d.heure ? ` · ${esc(d.heure)}` : ''}${d.sporteasy ? ' <span class="se-tag">SportEasy</span>' : ''}</div>` : ''}
    <div class="row-line"><span class="muted small" id="compte"></span><button class="btn small" id="tous">Tous présents</button></div>
    ${d.joueurs.map(j => `<div class="pres-row" data-j="${j.id}" data-s="${j.statut || ''}">
      <span class="name">${nomJ(j)}</span>
      <div class="pres-btns">
        <button data-v="present" title="Présent">P</button>
        <button data-v="absent" title="Absent">A</button>
        <button data-v="excuse" title="Excusé">E</button>
      </div></div>`).join('') || `<p class="muted">Aucun joueur dans le groupe ${LIB[state.cat]}. Ajoutez-les dans l'onglet Joueurs.</p>`}
  </div>`;
  compte();

  $$('.pres-row button').forEach(b => b.onclick = async () => {
    const row = b.closest('.pres-row');
    const v = row.dataset.s === b.dataset.v ? '' : b.dataset.v;
    const old = row.dataset.s;
    row.dataset.s = v; compte();
    try { await S('staff_set_presence', { p_seance: sid, p_joueur: row.dataset.j, p_statut: v }); }
    catch (e) { row.dataset.s = old; compte(); fail(e); }
  });
  const tous = $('#tous');
  if (tous) tous.onclick = async () => {
    try { await S('staff_tous_presents', { p_seance: sid }); presences(); toast('Joueurs non pointés marqués présents'); } catch (e) { fail(e); }
  };
}

// ---------- Staff : matchs ----------
async function matchs() {
  const liste = await S('staff_matchs');
  const l = liste.filter(m => m.categorie === state.cat);
  show(`<div class="toolbar">${catSwitch(true)}<button class="btn" id="nouveau">+ Nouveau match</button></div>
    <form class="card stack" id="nm" hidden>
      <h2>Nouveau match ${LIB[state.cat]}</h2>
      <input type="date" name="date" value="${today()}" required>
      <input name="adv" placeholder="Adversaire" required>
      <div class="seg" id="dom"><button type="button" data-d="1" class="on">Domicile</button><button type="button" data-d="0">Extérieur</button></div>
      <button class="btn">Créer le match</button>
    </form>
    ${l.map(m => {
      const res = m.score_gdr == null ? '' : m.score_gdr > m.score_adv ? 'win' : m.score_gdr < m.score_adv ? 'loss' : 'draw';
      return `<a class="card match link-card ${m.date >= today() ? 'avenir' : ''}" href="#match/${m.id}">
        <div class="match-top"><span>${fmtDate(m.date)}${m.heure ? ' · ' + esc(m.heure) : ''} · ${m.domicile ? 'Domicile' : 'Extérieur'}</span>
          <b class="score ${res}">${m.score_gdr ?? '–'} – ${m.score_adv ?? '–'}</b></div>
        <h3>GDR vs ${esc(m.adversaire)}</h3>
        ${m.competition ? `<p class="muted small comp">${esc(m.competition)}${m.se_id ? ' <span class="se-tag">SportEasy</span>' : ''}</p>` : ''}</a>`;
    }).join('') || `<p class="card muted">Aucun match ${LIB[state.cat]} pour l'instant.</p>`}`, staffNav('matchs'));
  bindCats(matchs);
  let dom = true;
  $('#nouveau').onclick = () => { $('#nm').hidden = !$('#nm').hidden; };
  $$('#dom button').forEach(b => b.onclick = () => { dom = b.dataset.d === '1'; $$('#dom button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#nm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    try {
      const id = await S('staff_save_match', { p_id: null, p_date: f.date.value, p_cat: state.cat, p_adv: f.adv.value, p_dom: dom, p_sg: null, p_sa: null });
      location.hash = `#match/${id}`;
    } catch (err) { fail(err); }
  };
}

async function matchDetail(id) {
  const d = await S('staff_match', { p_id: id });
  const m = d.match;
  const num = v => (v === '' || v == null ? null : +v);

  show(`<a href="#matchs" class="back">← Matchs</a>
    <form class="card stack" id="fm">
      <div class="match-top"><span class="badge">${LIB[m.categorie]}</span><button type="button" class="link danger" id="suppr">Supprimer</button></div>
      ${m.competition ? `<p class="muted small comp">${esc(m.competition)}${m.heure ? ' · ' + esc(m.heure) : ''}</p>` : ''}
      <input name="adv" value="${esc(m.adversaire)}" required>
      <div class="grid2"><input type="date" name="date" value="${m.date}" required>
        <select name="dom"><option value="1" ${m.domicile ? 'selected' : ''}>Domicile</option><option value="0" ${m.domicile ? '' : 'selected'}>Extérieur</option></select></div>
      <div class="scorebox"><label>GDR<input type="number" name="g" min="0" inputmode="numeric" value="${m.score_gdr ?? ''}"></label>
        <span>–</span><label>${esc(m.adversaire)}<input type="number" name="a" min="0" inputmode="numeric" value="${m.score_adv ?? ''}"></label></div>
      <button class="btn">Enregistrer le match</button>
    </form>
    <h2 class="title">Feuille de match &amp; retours</h2>
    <p class="muted small">Cochez les joueurs sélectionnés, puis remplissez leurs stats et votre retour. Le joueur le voit dans son appli.</p>
    ${d.joueurs.map(j => `<details class="card pl" data-j="${j.id}" ${j.selection ? 'open' : ''}>
      <summary><label class="check" onclick="event.stopPropagation()"><input type="checkbox" class="sel" ${j.selection ? 'checked' : ''}></label>
        <span class="name">${nomJ(j)}</span>${j.note ? `<span class="note">${j.note}/10</span>` : ''}${j.feedback ? '<span class="dot" title="Retour écrit"></span>' : ''}</summary>
      <div class="stats">
        <label class="check"><input type="checkbox" name="titulaire" ${j.titulaire ? 'checked' : ''}> Titulaire</label>
        <div class="grid3">
          ${[['minutes', 'Minutes'], ['essais', 'Essais'], ['plaquages', 'Plaquages'], ['franchissements', 'Franchiss.'], ['fautes', 'Fautes']]
            .map(([k, l]) => `<label>${l}<input type="number" min="0" inputmode="numeric" name="${k}" value="${j[k] ?? ''}"></label>`).join('')}
          <label>Carton<select name="carton">${['', 'jaune', 'rouge'].map(c => `<option value="${c}" ${(j.carton || '') === c ? 'selected' : ''}>${c || '—'}</option>`).join('')}</select></label>
        </div>
        <label>Note du match<select name="note"><option value="">—</option>${[...Array(10)].map((_, i) => `<option ${j.note === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
        <label>Retour au joueur<textarea name="feedback" rows="3" placeholder="Points forts, axes de progrès…">${esc(j.feedback)}</textarea></label>
        <button type="button" class="btn save">Enregistrer</button>
      </div></details>`).join('')}`, staffNav('matchs'));

  $('#fm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    try {
      await S('staff_save_match', { p_id: id, p_date: f.date.value, p_cat: m.categorie, p_adv: f.adv.value, p_dom: f.dom.value === '1', p_sg: num(f.g.value), p_sa: num(f.a.value) });
      toast('Match enregistré');
    } catch (err) { fail(err); }
  };
  $('#suppr').onclick = async () => {
    if (!confirm('Supprimer ce match et toutes ses stats ? Cette action est définitive.')) return;
    try { await S('staff_supprimer_match', { p_id: id }); location.hash = '#matchs'; } catch (e) { fail(e); }
  };

  const collect = box => {
    const v = n => box.querySelector(`[name="${n}"]`);
    return {
      titulaire: v('titulaire').checked, minutes: num(v('minutes').value), essais: num(v('essais').value),
      plaquages: num(v('plaquages').value), franchissements: num(v('franchissements').value), fautes: num(v('fautes').value),
      carton: v('carton').value, note: num(v('note').value), feedback: v('feedback').value,
    };
  };
  $$('.pl').forEach(box => {
    const sel = box.querySelector('.sel');
    sel.onchange = async () => {
      try {
        await S('staff_save_stat', { p_match: id, p_joueur: box.dataset.j, p: sel.checked ? collect(box) : null });
        box.open = sel.checked;
        toast(sel.checked ? 'Joueur ajouté à la feuille de match' : 'Joueur retiré de la feuille de match');
      } catch (e) { sel.checked = !sel.checked; fail(e); }
    };
    box.querySelector('.save').onclick = async () => {
      try {
        await S('staff_save_stat', { p_match: id, p_joueur: box.dataset.j, p: collect(box) });
        sel.checked = true;
        toast('Enregistré');
      } catch (e) { fail(e); }
    };
  });
}

// ---------- Staff : évaluations ----------
async function evals() {
  const l = await S('staff_evals', { p_cat: state.cat });
  const g = GRILLES[state.cat];
  show(`<div class="toolbar">${catSwitch()}</div>
    <div class="card legend small">
      <span><i class="lv tb"></i>Très bon 20-24</span><span><i class="lv b"></i>Bon 17-19</span>
      <span><i class="lv m"></i>Moyen 14-16</span><span><i class="lv d"></i>Difficulté &lt; 14</span>
    </div>
    <div class="card">${l.map(j => {
      const e = j.eval; const s = e ? score(e.notes) : null;
      return `<a class="eval-row" href="#eval/${j.id}">
        <div><span class="name">${nomJ(j)}</span>
          <span class="muted small">${e ? `${fmtDate(e.date)} · ${j.nb} éval.` : 'Pas encore évalué'}</span></div>
        <div class="minis">${g.map((_, i) => `<i class="mini ${e ? (e.notes[i + 1] || '') : ''}"></i>`).join('')}</div>
        ${s ? `<span class="total ${s.complet ? s.classe : ''}">${s.total}/24</span>` : '<span class="total">–</span>'}
      </a>`;
    }).join('') || `<p class="muted">Aucun joueur en ${state.cat}.</p>`}</div>`, staffNav('evals'));
  bindCats(evals);
}

async function evalJoueur(jid, evalId) {
  const d = await S('staff_joueur_evals', { p_joueur: jid });
  const j = d.joueur;
  const g = GRILLES[j.categorie];

  if (!evalId) {
    show(`<a href="#evals" class="back">← Évaluations</a>
      <section class="card"><h1>${nomJ(j)}</h1><span class="badge">${j.categorie}</span></section>
      <a class="btn block" href="#eval/${jid}/nouvelle">+ Nouvelle évaluation</a>
      ${d.evals.length > 1 ? progression(d.evals, g) : ''}
      <h2 class="title">Historique</h2>
      ${d.evals.map(e => { const s = score(e.notes); return `<a class="card eval-hist" href="#eval/${jid}/${e.id}">
        <div><b>${fmtDate(e.date)}</b><br><span class="muted small">${esc(e.educateur || '')}</span></div>
        <span class="total ${s.complet ? s.classe : ''}">${s.total}/24</span>
        <span class="small">${s.complet ? s.niveau : `${s.nb}/8 critères`}</span></a>`; }).join('') || '<p class="card muted">Aucune évaluation.</p>'}`, staffNav('evals'));
    return;
  }

  const existante = d.evals.find(e => e.id === evalId);
  const prev = d.evals.find(e => e.id !== evalId);
  const notes = { ...(existante?.notes || {}) };
  const obs = { ...(existante?.observations || {}) };

  show(`<a href="#eval/${jid}" class="back">← ${nomJ(j)}</a>
    <form class="stack" id="fe">
      <section class="card">
        <h1>${existante ? 'Modifier l\u2019évaluation' : 'Nouvelle évaluation'}</h1>
        <p class="muted">${nomJ(j)} · ${j.categorie} · A = 3 pts, ECA = 2 pts, NA = 1 pt</p>
        <input type="date" name="date" value="${existante?.date || today()}" required>
      </section>
      ${g.map((c, i) => { const k = String(i + 1); return `<div class="card crit" data-k="${k}">
        <div class="crit-head"><b>${k}. ${c.n}</b>${prev?.notes?.[k] ? `<span class="muted small">Dernière : ${prev.notes[k]}</span>` : ''}</div>
        <div class="seg lvl">${['A', 'ECA', 'NA'].map(v => `<button type="button" data-v="${v}" class="${v} ${notes[k] === v ? 'on' : ''}">${v}</button>`).join('')}</div>
        <p class="desc small">${notes[k] ? esc(c[notes[k]]) : '<span class="muted">Choisir un niveau</span>'}</p>
        <details class="small"><summary class="muted">Voir la grille</summary>
          <p><b>A</b> : ${esc(c.A)}<br><b>ECA</b> : ${esc(c.ECA)}<br><b>NA</b> : ${esc(c.NA)}</p></details>
        <input name="obs${k}" placeholder="Observation (optionnel)" value="${esc(obs[k])}">
      </div>`; }).join('')}
      <div class="sticky-total card"><span id="tot"></span><button class="btn">Enregistrer</button></div>
      ${existante ? '<button type="button" class="link danger center" id="del">Supprimer cette évaluation</button>' : ''}
      <p class="muted small center">L'évaluation se base sur ce que le joueur montre actuellement, et non sur son potentiel.</p>
    </form>`, staffNav('evals'));

  const majTotal = () => {
    const s = score(notes);
    $('#tot').innerHTML = `<b class="total ${s.complet ? s.classe : ''}">${s.total}/24</b> <span class="small">${s.complet ? s.niveau : `${s.nb}/8 critères`}</span>`;
  };
  majTotal();
  $$('.crit').forEach(box => {
    const k = box.dataset.k;
    box.querySelectorAll('.lvl button').forEach(b => b.onclick = () => {
      notes[k] = notes[k] === b.dataset.v ? undefined : b.dataset.v;
      if (!notes[k]) delete notes[k];
      box.querySelectorAll('.lvl button').forEach(x => x.classList.toggle('on', x.dataset.v === notes[k]));
      box.querySelector('.desc').innerHTML = notes[k] ? esc(g[k - 1][notes[k]]) : '<span class="muted">Choisir un niveau</span>';
      majTotal();
    });
  });
  $('#fe').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const o = {};
    g.forEach((_, i) => { const v = f[`obs${i + 1}`].value.trim(); if (v) o[i + 1] = v; });
    try {
      await S('staff_save_eval', { p_id: existante ? evalId : null, p_joueur: jid, p_date: f.date.value, p_notes: notes, p_obs: o });
      toast('Évaluation enregistrée');
      location.hash = `#eval/${jid}`;
    } catch (err) { fail(err); }
  };
  const del = $('#del');
  if (del) del.onclick = async () => {
    if (!confirm('Supprimer définitivement cette évaluation ?')) return;
    try { await S('staff_supprimer_eval', { p_id: evalId }); location.hash = `#eval/${jid}`; } catch (e) { fail(e); }
  };
}

function progression(list, g) {
  const derniere = list[0], avant = list[1];
  const s1 = score(derniere.notes), s0 = score(avant.notes);
  const diff = s1.total - s0.total;
  return `<div class="card"><h2>Progression</h2>
    <p>${fmtDate(avant.date)} : <b>${s0.total}/24</b> → ${fmtDate(derniere.date)} : <b>${s1.total}/24</b>
      <span class="${diff > 0 ? 'up' : diff < 0 ? 'down' : ''}">(${diff > 0 ? '+' : ''}${diff})</span></p>
    ${g.map((c, i) => { const k = i + 1, a = avant.notes[k], b = derniere.notes[k];
      const d = (POINTS[b] || 0) - (POINTS[a] || 0);
      return `<div class="row-line small"><span>${c.n}</span><span>${a || '–'} → <b>${b || '–'}</b> ${d > 0 ? '<span class="up">▲</span>' : d < 0 ? '<span class="down">▼</span>' : ''}</span></div>`; }).join('')}
  </div>`;
}

// ---------- Staff : joueurs ----------
function messageJoueur(j) {
  return `Salut ${j.prenom} ! 🏉 Voici l'appli du Pôle Jeunes du Grand Dole Rugby : ${URL_APP}\n\n`
    + `Ton code personnel : ${j.code_acces}\n\n`
    + `Pour l'installer sur ton téléphone (1 minute) : ${URL_APP}#installer\n`
    + `Garde ton code pour toi.`;
}
function messageStaff(nom, code) {
  return `Bonjour ${nom}, voici ton accès encadrant à l'appli Pôle Jeunes du GDR : ${URL_APP}\n\n`
    + `Ton code encadrant : ${code}\n\n`
    + `Pour l'installer sur ton téléphone : ${URL_APP}#installer\nNe partage pas ce code.`;
}

function partager(titre, msg) {
  const box = document.createElement('div');
  box.className = 'sheet';
  box.innerHTML = `<div class="sheet-in card stack">
    <h2>${esc(titre)}</h2>
    <textarea rows="8" readonly>${esc(msg)}</textarea>
    <div class="grid2">
      <button class="btn" data-a="copy">Copier</button>
      ${navigator.share ? '<button class="btn" data-a="share">Partager…</button>' : ''}
      <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn alt" href="sms:?&body=${encodeURIComponent(msg)}">SMS</a>
    </div>
    <button class="link" data-a="close">Fermer</button></div>`;
  document.body.appendChild(box);
  box.onclick = async e => {
    const a = e.target.dataset.a;
    if (e.target === box || a === 'close') box.remove();
    if (a === 'copy') { try { await navigator.clipboard.writeText(msg); toast('Message copié'); } catch { box.querySelector('textarea').select(); } }
    if (a === 'share') { try { await navigator.share({ text: msg }); } catch {} }
  };
}

async function joueurs() {
  const all = await S('staff_joueurs');
  const ce = state.cat === 'CE';
  const l = all.filter(j => ce ? j.centre : j.categorie === state.cat);
  const actifs = l.filter(j => j.actif), inactifs = l.filter(j => !j.actif);
  const ligne = j => `<div class="j-row ${j.actif ? '' : 'off'}" data-id="${j.id}">
    <div><span class="name">${nomJ(j)}${ce ? ` <span class="muted small">${j.categorie}</span>` : j.centre ? ' <span class="se-tag">Centre</span>' : ''}</span><span class="muted small">Code ${j.code_acces} · présence ${j.nb_seances ? Math.round(j.nb_present / j.nb_seances * 100) + '%' : '–'}${j.sporteasy ? '' : ' · hors SportEasy'}</span></div>
    <div class="j-actions"><button class="btn small" data-a="share">Envoyer</button><button class="link" data-a="edit">Modifier</button></div></div>`;

  show(`<a class="card install-link sync-link" href="#sporteasy">🔄 Synchroniser avec SportEasy</a>
    <div class="toolbar">${catSwitch(true)}${ce ? '' : '<button class="btn" id="add">+ Ajouter</button>'}</div>
    <form class="card stack" id="fa" hidden>
      <h2>Ajouter des joueurs ${state.cat}</h2>
      <textarea name="liste" rows="5" placeholder="Un joueur par ligne : Prénom Nom&#10;Ex :&#10;Lucas Martin&#10;Hugo Bernard"></textarea>
      <button class="btn">Ajouter</button>
    </form>
    <div class="card"><p class="muted small">${actifs.length} joueurs actifs. « Envoyer » prépare le message avec le lien de l'appli, le code et le tuto d'installation.</p>
      ${actifs.map(ligne).join('') || '<p class="muted">Aucun joueur.</p>'}</div>
    ${inactifs.length ? `<details class="card"><summary class="muted">Joueurs désactivés (${inactifs.length})</summary>${inactifs.map(ligne).join('')}</details>` : ''}
    ${state.staff?.admin ? '<a class="card install-link" href="#encadrants">👥 Gérer les encadrants et leurs codes</a>' : ''}
    <a class="card install-link" href="#installer">📲 Voir le tuto d'installation</a>`, staffNav('joueurs'));
  bindCats(joueurs);

  if (ce) $('#fa').remove();
  else $('#add').onclick = () => { $('#fa').hidden = !$('#fa').hidden; };
  if (!ce) $('#fa').onsubmit = async e => {
    e.preventDefault();
    const lignes = e.target.liste.value.split('\n').map(s => s.trim()).filter(Boolean);
    try {
      for (const li of lignes) {
        const [prenom, ...rest] = li.split(/\s+/);
        await S('staff_save_joueur', { p_id: null, p_prenom: prenom, p_nom: rest.join(' '), p_categorie: state.cat, p_actif: true });
      }
      toast(`${lignes.length} joueur(s) ajouté(s)`);
      joueurs();
    } catch (err) { fail(err); }
  };

  $$('.j-row').forEach(row => {
    const j = all.find(x => x.id === row.dataset.id);
    row.querySelector('[data-a="share"]').onclick = () => partager(`Envoyer à ${j.prenom}`, messageJoueur(j));
    row.querySelector('[data-a="edit"]').onclick = () => editJoueur(j);
  });
}

function editJoueur(j) {
  const box = document.createElement('div');
  box.className = 'sheet';
  box.innerHTML = `<form class="sheet-in card stack">
    <h2>Modifier ${esc(j.prenom)}</h2>
    <input name="prenom" value="${esc(j.prenom)}" placeholder="Prénom" required>
    <input name="nom" value="${esc(j.nom)}" placeholder="Nom">
    <select name="cat">${CATS.map(c => `<option ${c === j.categorie ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" name="centre" ${j.centre ? 'checked' : ''}> Membre du Centre d'entraînement</label>
    <label class="check"><input type="checkbox" name="actif" ${j.actif ? 'checked' : ''}> Joueur actif</label>
    <button class="btn">Enregistrer</button>
    <button type="button" class="link" data-a="code">Générer un nouveau code (l'ancien ne marchera plus)</button>
    <button type="button" class="link" data-a="close">Annuler</button></form>`;
  document.body.appendChild(box);
  const f = box.querySelector('form');
  box.onclick = async e => {
    const a = e.target.dataset.a;
    if (e.target === box || a === 'close') box.remove();
    if (a === 'code') {
      if (!confirm(`Générer un nouveau code pour ${j.prenom} ?`)) return;
      try { const c = await S('staff_nouveau_code_joueur', { p_joueur: j.id }); box.remove(); toast(`Nouveau code : ${c}`); joueurs(); } catch (err) { fail(err); }
    }
  };
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      await S('staff_save_joueur', { p_id: j.id, p_prenom: f.prenom.value, p_nom: f.nom.value, p_categorie: f.cat.value, p_actif: f.actif.checked, p_centre: f.centre.checked });
      box.remove(); toast('Joueur mis à jour'); joueurs();
    } catch (err) { fail(err); }
  };
}

// ---------- Staff : synchronisation SportEasy ----------
async function pageSportEasy() {
  const src = await fetch('sporteasy-sync.js', { cache: 'no-store' }).then(r => r.text());
  const lanceur = `(async()=>{try{
if(!/sporteasy\\.net$/.test(location.hostname)){alert("Ouvrez d'abord SportEasy (n'importe quelle page de votre équipe), puis recliquez sur ce favori.");return;}
let c=localStorage.getItem('gdr_staff_code');
if(!c){c=prompt('Code encadrant GDR Pôle Jeunes :');if(!c)return;c=c.trim().toUpperCase();localStorage.setItem('gdr_staff_code',c);}
const b=document.createElement('div');b.textContent='Synchronisation GDR Pôle Jeunes en cours…';
b.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#cd322e;color:#fff;padding:12px 18px;border-radius:10px;z-index:2147483647;font:600 15px system-ui';
document.body.appendChild(b);
const r=await gdrSync(c);b.remove();
alert('Synchronisation terminée ✓\\n'+r.seances+' entraînements, '+r.matchs+' matchs, '+r.presences+' présences à jour.'+(r.joueurs_crees?'\\n'+r.joueurs_crees+' nouveau(x) joueur(s) ajouté(s).':''));
}catch(e){if(/Code encadrant invalide/.test(e.message))localStorage.removeItem('gdr_staff_code');alert('Erreur de synchronisation : '+e.message);}})();`;
  const href = 'javascript:' + encodeURIComponent(src + '\n' + lanceur);

  show(`<a href="#joueurs" class="back">← Joueurs</a>
    <section class="card stack">
      <h1>Synchroniser avec SportEasy</h1>
      <p>Les entraînements, matchs et présences des équipes <b>M16</b>, <b>M19</b> et <b>Centre d'entraînement</b> de SportEasy sont copiés dans l'appli : saison en cours, effectifs, présences des séances passées, joueurs présents aux matchs.</p>
      <p class="muted small">Les stats, notes et retours que vous saisissez dans l'appli ne sont jamais écrasés. Pour les présences d'une séance, c'est SportEasy qui fait foi.</p>
    </section>
    <section class="card stack">
      <h2>1. Installer le bouton (une seule fois, sur ordinateur)</h2>
      <p>Affichez la barre de favoris de Chrome (<b>Ctrl + Maj + B</b>, ou <b>Cmd + Maj + B</b> sur Mac), puis <b>glissez ce bouton</b> dans la barre :</p>
      <p class="center"><a class="btn bookmarklet" id="bm" href="#">🔄 Sync GDR</a></p>
      <p class="muted small">Cliquer dessus ici ne fait rien : il faut le glisser dans les favoris.</p>
    </section>
    <section class="card stack">
      <h2>2. Synchroniser</h2>
      <ol class="steps">
        <li>Ouvrez <a href="https://www.sporteasy.net/fr/profile/teams/" target="_blank" rel="noopener">SportEasy</a> et connectez-vous.</li>
        <li>Sur n'importe quelle page de l'équipe M16, M19 ou Centre, cliquez sur le favori <b>🔄 Sync GDR</b>.</li>
        <li>La première fois, entrez votre code encadrant. Il est retenu ensuite.</li>
        <li>Un message confirme le nombre de séances, matchs et présences mis à jour.</li>
      </ol>
    </section>`, staffNav('joueurs'));
  const bm = $('#bm');
  bm.setAttribute('href', href);
  bm.onclick = e => { e.preventDefault(); toast('Glissez ce bouton dans la barre de favoris'); };
}

// ---------- Staff : encadrants (admin) ----------
async function encadrants() {
  const l = await S('staff_equipe');
  show(`<a href="#joueurs" class="back">← Joueurs</a>
    <form class="card stack" id="fs"><h2>Ajouter un encadrant</h2>
      <input name="nom" placeholder="Prénom Nom" required><button class="btn">Créer son code</button></form>
    <div class="card">${l.map(s => `<div class="j-row ${s.actif ? '' : 'off'}" data-id="${s.id}">
      <div><span class="name">${esc(s.nom)}${s.admin ? ' <span class="badge">admin</span>' : ''}</span><span class="muted small">Code ${s.code}</span></div>
      <div class="j-actions"><button class="btn small" data-a="share">Envoyer</button>
      ${s.admin ? '' : `<button class="link" data-a="toggle">${s.actif ? 'Désactiver' : 'Réactiver'}</button>`}</div></div>`).join('')}</div>`, staffNav('joueurs'));

  $('#fs').onsubmit = async e => {
    e.preventDefault();
    const nom = e.target.nom.value.trim();
    try { const code = await S('staff_ajouter_encadrant', { p_nom: nom }); await encadrants(); partager(`Envoyer à ${nom}`, messageStaff(nom, code)); } catch (err) { fail(err); }
  };
  $$('.j-row').forEach(row => {
    const s = l.find(x => x.id === row.dataset.id);
    row.querySelector('[data-a="share"]').onclick = () => partager(`Envoyer à ${s.nom}`, messageStaff(s.nom, s.code));
    const t = row.querySelector('[data-a="toggle"]');
    if (t) t.onclick = async () => { try { await S('staff_activer_encadrant', { p_id: s.id, p_actif: !s.actif }); encadrants(); } catch (e) { fail(e); } };
  });
}

route();
