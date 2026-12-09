import { db } from './schema'
import type { Exercice, GroupeMusculaire, Programme, ProgrammeExercice } from './types'
import { GROUPES_PAR_PRIORITE } from './types'
import { estDansSemaine, nowIso } from '../utils/dates'
import { definirPrevisionSeries } from './prevision'

export interface TotalSeriesGroupe {
  groupe: GroupeMusculaire
  totalProgramme: number
  cible: number
}

export interface ProgrammeExerciceAvecExercice extends ProgrammeExercice {
  exercice: Exercice
}

export async function listerProgrammes(): Promise<Programme[]> {
  return (await db.programmes.toArray()).filter((p) => !p.archive).sort((a, b) => a.ordre - b.ordre)
}

// Toute tentative de deviner automatiquement le programme du jour (par jour calendaire, puis par
// séquence hebdomadaire déduite des séances passées) a fini par se tromper en usage réel. À la
// place : c'est l'utilisateur qui choisit explicitement son programme à chaque lancement de séance
// (voir ModaleChoixProgramme), avec pour seule aide ce compteur du nombre de séances déjà faites
// cette semaine, affiché à titre indicatif.
export async function nombreSeancesTermineesSemaine(reference = new Date()): Promise<number> {
  const seances = await db.seances.toArray()
  return seances.filter((s) => s.statut === 'terminee' && estDansSemaine(s.date, reference)).length
}

// Migration ponctuelle : renomme les anciens programmes nommés par jour (Lundi/Mardi/Jeudi/
// Vendredi...) en numéros (1/2/3/4...) selon leur ordre, à la demande explicite de l'utilisateur.
// Ne s'exécute qu'une seule fois (marqueur en base) pour ne pas écraser un renommage manuel fait
// ensuite par l'utilisateur lui-même.
export async function renommerProgrammesEnNumeros(): Promise<void> {
  const fait = await db.reglages.get('programmesRenommesEnNumeros')
  if (fait) return
  const programmes = await listerProgrammes()
  await db.transaction('rw', db.programmes, db.reglages, async () => {
    for (const [index, p] of programmes.entries()) {
      await db.programmes.update(p.id, { nom: String(index + 1) })
    }
    await db.reglages.put({ cle: 'programmesRenommesEnNumeros', valeur: 'fait' })
  })
}

export async function previsionProgrammeDuJour(
  exerciceId: number,
  programmeId: number | null,
): Promise<number | undefined> {
  if (programmeId == null) return undefined
  const liste = await exercicesProgramme(programmeId)
  return liste.find((pe) => pe.exerciceId === exerciceId)?.seriesCibles
}

export async function exercicesProgramme(programmeId: number): Promise<ProgrammeExerciceAvecExercice[]> {
  const liste = (await db.programmeExercices.where('programmeId').equals(programmeId).toArray()).sort(
    (a, b) => a.ordre - b.ordre,
  )
  const resultats: ProgrammeExerciceAvecExercice[] = []
  for (const pe of liste) {
    const exercice = await db.exercices.get(pe.exerciceId)
    if (exercice) resultats.push({ ...pe, exercice })
  }
  return resultats
}

// Mode "lancer un programme" : crée directement une séance avec TOUS les exercices du programme
// choisi (toutes les séries prévues pré-remplies depuis sa définition), sans passer par le choix
// manuel d'exercices. La saisie elle-même reste identique au mode manuel (SeanceScreen inchangé) ;
// seule la vue d'ensemble (VueProgrammeEnCoursScreen) est nouvelle.
export async function demarrerSeanceDepuisProgramme(programmeId: number): Promise<number> {
  const exercices = await exercicesProgramme(programmeId)
  const maintenant = nowIso()
  const seanceId = await db.seances.add({
    date: maintenant,
    dateDebut: maintenant,
    dateFin: null,
    dureeSec: 0,
    statut: 'en_cours',
    notes: '',
    dejaTerminee: false,
    programmeId,
    modeProgramme: true,
  })
  for (const [index, pe] of exercices.entries()) {
    const seanceExerciceId = await db.seanceExercices.add({
      seanceId,
      exerciceId: pe.exerciceId,
      ordre: index,
      statut: 'a_faire',
      remplaceExerciceId: null,
    })
    await definirPrevisionSeries(seanceExerciceId, pe.seriesCibles)
  }
  return seanceId
}

export async function creerProgramme(nom: string): Promise<number> {
  const ordreMax = (await db.programmes.toArray()).reduce((max, p) => Math.max(max, p.ordre), -1)
  return db.programmes.add({ nom, ordre: ordreMax + 1, archive: false })
}

export async function renommerProgramme(programmeId: number, nom: string): Promise<void> {
  await db.programmes.update(programmeId, { nom })
}

export async function supprimerProgramme(programmeId: number): Promise<void> {
  await db.transaction('rw', db.programmes, db.programmeExercices, async () => {
    await db.programmeExercices.where('programmeId').equals(programmeId).delete()
    await db.programmes.delete(programmeId)
  })
}

export async function ajouterExerciceProgramme(programmeId: number, exercice: Exercice): Promise<number> {
  const ordreMax = (await db.programmeExercices.where('programmeId').equals(programmeId).toArray()).reduce(
    (max, pe) => Math.max(max, pe.ordre),
    -1,
  )
  return db.programmeExercices.add({
    programmeId,
    exerciceId: exercice.id,
    ordre: ordreMax + 1,
    seriesCibles: exercice.seriesCibleDefaut,
    repsCibleMin: exercice.repsCibleMin,
    repsCibleMax: exercice.repsCibleMax,
    reposSec: exercice.reposDefautSec,
  })
}

export async function retirerExerciceProgramme(programmeExerciceId: number): Promise<void> {
  await db.programmeExercices.delete(programmeExerciceId)
}

export async function majSeriesProgramme(programmeExerciceId: number, seriesCibles: number): Promise<void> {
  await db.programmeExercices.update(programmeExerciceId, { seriesCibles: Math.max(1, seriesCibles) })
}

export async function totalSeriesParGroupeProgramme(): Promise<TotalSeriesGroupe[]> {
  const [programmes, toutesLesLignes, cibles] = await Promise.all([
    listerProgrammes(),
    db.programmeExercices.toArray(),
    db.ciblesVolume.toArray(),
  ])
  const idsProgrammes = new Set(programmes.map((p) => p.id))
  const lignesActives = toutesLesLignes.filter((l) => idsProgrammes.has(l.programmeId))

  const exerciceParId = new Map(
    (await db.exercices.bulkGet(Array.from(new Set(lignesActives.map((l) => l.exerciceId))))).map((e) =>
      e ? [e.id, e] : null,
    ).filter((x): x is [number, Exercice] => x !== null),
  )

  const totalParGroupe = new Map<GroupeMusculaire, number>()
  for (const ligne of lignesActives) {
    const exercice = exerciceParId.get(ligne.exerciceId)
    if (!exercice) continue
    totalParGroupe.set(
      exercice.groupeMusculaire,
      (totalParGroupe.get(exercice.groupeMusculaire) ?? 0) + ligne.seriesCibles,
    )
  }

  const cibleParGroupe = new Map(cibles.map((c) => [c.groupeMusculaire, c.seriesCibleSemaine]))

  return GROUPES_PAR_PRIORITE.map((groupe) => ({
    groupe,
    totalProgramme: totalParGroupe.get(groupe) ?? 0,
    cible: cibleParGroupe.get(groupe) ?? 0,
  }))
}

export async function deplacerExerciceProgramme(
  programmeId: number,
  programmeExerciceId: number,
  direction: 'haut' | 'bas',
): Promise<void> {
  const liste = (await db.programmeExercices.where('programmeId').equals(programmeId).toArray()).sort(
    (a, b) => a.ordre - b.ordre,
  )
  const index = liste.findIndex((pe) => pe.id === programmeExerciceId)
  const indexVoisin = direction === 'haut' ? index - 1 : index + 1
  if (index === -1 || indexVoisin < 0 || indexVoisin >= liste.length) return

  const actuel = liste[index]
  const voisin = liste[indexVoisin]
  await db.transaction('rw', db.programmeExercices, async () => {
    await db.programmeExercices.update(actuel.id, { ordre: voisin.ordre })
    await db.programmeExercices.update(voisin.id, { ordre: actuel.ordre })
  })
}
