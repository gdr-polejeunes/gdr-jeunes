// Grilles d'évaluation Grand Dôle Rugby (U16 / U19) : A = 3 pts, ECA = 2 pts, NA = 1 pt, total sur 24.
export const POINTS = { A: 3, ECA: 2, NA: 1 };
export const LIBELLES = { A: 'Acquis', ECA: 'En cours', NA: 'Non acquis' };

export const GRILLES = {
  U16: [
    { n: 'Négocier un surnombre', A: 'Analyse le rapport de force et crée des solutions efficaces', ECA: 'Lecture correcte des situations', NA: 'Mauvaise lecture du jeu' },
    { n: 'Passe', A: 'Passe maîtrisée sous pression et à haute intensité', ECA: 'Passe fiable', NA: 'Passe inefficace' },
    { n: 'Duel', A: 'Domine son duel (impact + vitesse)', ECA: 'Duel équilibré', NA: 'Subit les duels' },
    { n: 'Défense collective', A: 'Défense structurée avec communication et leadership', ECA: 'Défense organisée', NA: 'Défense fragile' },
    { n: 'Défense individuelle', A: 'Plaquage dominant + capacité à contester', ECA: 'Plaquage correct', NA: 'Plaquage inefficace' },
    { n: 'Connaître les règles', A: 'Discipline maîtrisée', ECA: 'Discipline correcte', NA: 'Indiscipline' },
    { n: 'Jeu sans ballon', A: 'Activité permanente (replacement, soutien)', ECA: 'Activité irrégulière', NA: 'Peu actif' },
    { n: 'Technique spécifique', A: 'Maîtrise avancée du poste', ECA: 'Bonne maîtrise', NA: 'Niveau insuffisant' },
  ],
  U19: [
    { n: 'Négocier un surnombre', A: 'Crée et exploite des déséquilibres structurés', ECA: 'Exploite les situations', NA: 'Subit les situations' },
    { n: 'Passe', A: 'Passe décisive et adaptée au rythme du jeu', ECA: 'Passe correcte', NA: 'Passe inefficace' },
    { n: 'Duel', A: 'Domine physiquement et techniquement', ECA: 'Duel équilibré', NA: 'Perd ses duels' },
    { n: 'Défense collective', A: 'Défense organisée avec communication permanente', ECA: 'Défense solide', NA: 'Défense fragile' },
    { n: 'Défense individuelle', A: 'Plaquage dominant + turnovers', ECA: 'Plaquage efficace', NA: 'Plaquage inefficace' },
    { n: 'Connaître les règles', A: 'Discipline totale', ECA: 'Discipline correcte', NA: 'Indiscipline' },
    { n: 'Jeu sans ballon', A: 'Activité stratégique', ECA: 'Activité régulière', NA: 'Peu actif' },
    { n: 'Technique spécifique', A: 'Expertise du poste', ECA: 'Bon niveau', NA: 'Niveau insuffisant' },
  ],
};

// Total et niveau, comme dans le tableur (20-24 très bon, 17-19 bon, 14-16 moyen, < 14 en difficulté)
export function score(notes = {}) {
  const vals = Object.values(notes).filter(v => POINTS[v]);
  const total = vals.reduce((s, v) => s + POINTS[v], 0);
  const complet = vals.length === 8;
  const niveau = total >= 20 ? ['Très bon niveau', 'tb'] : total >= 17 ? ['Bon niveau', 'b']
    : total >= 14 ? ['Niveau moyen', 'm'] : ['En difficulté', 'd'];
  return { total, nb: vals.length, complet, niveau: niveau[0], classe: niveau[1] };
}
