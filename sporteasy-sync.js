// Synchronisation SportEasy -> appli GDR Pôle Jeunes
// S'exécute sur une page *.sporteasy.net (session SportEasy de l'utilisateur).
async function gdrExtract() {
  const EQUIPES = [{ groupe: 'U16', id: 3670630 }, { groupe: 'U19', id: 3670631 }, { groupe: 'CE', id: 3959615 }];
  const API = 'https://api.sporteasy.net';
  const get = async u => {
    const r = await fetch(u.startsWith('http') ? u : API + u, { credentials: 'include' });
    if (!r.ok) throw new Error('SportEasy ' + r.status + ' sur ' + u);
    return r.json();
  };
  const all = async u => { let out = [], next = u; while (next) { const j = await get(next); out = out.concat(j.results || j); next = j.next || null; } return out; };
  const pool = async (items, n, fn) => { const res = []; let i = 0; await Promise.all([...Array(n)].map(async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); } })); return res; };

  const now = new Date();
  const y0 = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1; // saison août -> juillet
  const mois = [...Array(12)].map((_, k) => ({ m: ((7 + k) % 12) + 1, y: y0 + (7 + k >= 12 ? 1 : 0) }));

  const equipes = [];
  for (const eq of EQUIPES) {
    const profils = await all(`/v2.3/teams/${eq.id}/profiles/`);
    const joueurs = profils.filter(p => p.role === 3 && !p.archived_at)
      .map(p => ({ id: p.id, prenom: p.first_name || '', nom: p.last_name || '' }));

    const evs = (await pool(mois, 4, mm => all(`/v2.1/teams/${eq.id}/events/?month=${mm.m}&year=${mm.y}&web=1`))).flat();
    const vus = new Set();
    const garder = evs.filter(e => !e.is_cancelled && !vus.has(e.id) && vus.add(e.id))
      .map(e => ({ e, type: e.category?.type === 'training' ? 'training' : /match|tournament/.test(e.category?.type || '') ? 'match' : null }))
      .filter(x => x.type && !(x.type === 'match' && /^exempt$/i.test([x.e.opponent_left, x.e.opponent_right].find(o => o && !o.is_current_team)?.full_name || '')));

    const evenements = await pool(garder, 6, async ({ e, type }) => {
      const nous = [e.opponent_left, e.opponent_right].find(o => o && o.is_current_team) || null;
      const eux = [e.opponent_left, e.opponent_right].find(o => o && !o.is_current_team) || null;
      const ev = {
        id: e.id, type, date: e.start_at.slice(0, 10), heure: e.start_at.slice(11, 16), nom: e.name || '',
        competition: e.category?.localized_name || '', adversaire: eux?.full_name || '', domicile: nous ? !!nous.is_home : true,
        score_gdr: nous?.score ?? null, score_adv: eux?.score ?? null, passe: !!e.is_past, presences: [],
      };
      if (e.is_past) {
        const d = await get(`/v2.1/teams/${eq.id}/events/${e.id}/`);
        for (const g of d.attendees || []) for (const a of g.results || []) {
          const grp = a.group?.slug_name, pres = a.presence?.slug_name;
          if (!a.profile?.id || grp === 'not_selected' || pres === 'not_selected') continue;
          let statut = null;
          if (grp === 'played' || grp === 'available') statut = 'present';
          else if (grp === 'not_played' || grp === 'unavailable') statut = (pres === 'excused' || pres === 'injured') ? 'excuse' : 'absent';
          if (statut) ev.presences.push({ id: a.profile.id, statut });
        }
      }
      return ev;
    });
    equipes.push({ groupe: eq.groupe, joueurs, evenements });
  }
  return { equipes };
}

async function gdrSync(code) {
  const payload = await gdrExtract();
  const r = await fetch('https://hptghlxcoctuikbsmusb.supabase.co/rest/v1/rpc/staff_import_sporteasy', {
    method: 'POST',
    headers: { apikey: 'sb_publishable_aBNsZEu7JA5cxPpuI1IVgw_H5jO_Y7T', 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_code: code, p: payload }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.message || 'Erreur import');
  return j;
}
