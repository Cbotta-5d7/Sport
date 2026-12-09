import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listerProgrammes, exercicesProgramme } from '../../db/programme'
import { seriesFaitesAujourdhuiPourExercice } from '../../db/queries'
import type { GroupeMusculaire } from '../../db/types'
import type { ProgrammeExerciceAvecExercice } from '../../db/programme'

interface Props {
  onRetour: () => void
}

// Vue purement informative : montre les exercices du programme choisi et où on en est aujourd'hui.
// Ne crée aucune séance, ne lance rien — un simple affichage, sans aucun effet de bord ailleurs.
export function ProgressionProgrammeScreen({ onRetour }: Props) {
  const [programmeId, setProgrammeId] = useState<number | null>(null)

  const programmes = useLiveQuery(() => listerProgrammes(), [], [])

  const exercices = useLiveQuery(
    async () => (programmeId == null ? [] : await exercicesProgramme(programmeId)),
    [programmeId],
    [] as ProgrammeExerciceAvecExercice[],
  )

  const progression = useLiveQuery(
    async () => {
      const entries = await Promise.all(
        exercices.map(async (pe) => {
          const fait = await seriesFaitesAujourdhuiPourExercice(pe.exerciceId)
          return [pe.id, fait] as const
        }),
      )
      return new Map(entries)
    },
    [exercices.map((pe) => pe.id).join(',')],
    new Map<number, number>(),
  )

  const groupes = new Map<GroupeMusculaire, ProgrammeExerciceAvecExercice[]>()
  for (const pe of exercices) {
    const liste = groupes.get(pe.exercice.groupeMusculaire) ?? []
    liste.push(pe)
    groupes.set(pe.exercice.groupeMusculaire, liste)
  }

  return (
    <div
      className="flex min-h-dvh flex-col px-4 pb-10"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
    >
      <header className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onRetour}
          aria-label="Retour"
          className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-slate-300 text-slate-600"
        >
          ←
        </button>
        <h1 className="text-xl font-semibold text-slate-900">Avancement du programme</h1>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {(programmes ?? []).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProgrammeId(p.id)}
            className={`min-h-11 min-w-11 rounded-xl border px-4 text-base font-semibold ${
              programmeId === p.id
                ? 'border-accent bg-accent text-slate-950'
                : 'border-slate-300 text-slate-700'
            }`}
          >
            {p.nom}
          </button>
        ))}
      </div>

      {programmeId == null && <p className="text-slate-500">Choisis un programme pour voir son avancement.</p>}

      {programmeId != null && exercices.length === 0 && (
        <p className="text-slate-500">Ce programme n'a aucun exercice.</p>
      )}

      <div className="flex flex-col gap-3">
        {[...groupes.entries()].map(([groupe, liste]) => {
          const totalFait = liste.reduce((acc, pe) => acc + (progression.get(pe.id) ?? 0), 0)
          const totalPrevu = liste.reduce((acc, pe) => acc + pe.seriesCibles, 0)
          const complet = totalPrevu > 0 && totalFait >= totalPrevu
          return (
            <div
              key={groupe}
              className={`rounded-2xl border px-4 py-3 ${
                complet ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">
                  {complet ? '✓ ' : ''}
                  {groupe}
                </h2>
                <span className="text-sm text-slate-500">
                  {totalFait}/{totalPrevu} séries
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {liste.map((pe) => {
                  const fait = progression.get(pe.id) ?? 0
                  const prevu = pe.seriesCibles
                  const exoComplet = prevu > 0 && fait >= prevu
                  return (
                    <div key={pe.id} className="flex items-center justify-between text-sm">
                      <span className={exoComplet ? 'text-emerald-700 line-through' : 'text-slate-700'}>
                        {pe.exercice.nom}
                      </span>
                      <span className={exoComplet ? 'text-emerald-600' : 'text-slate-400'}>
                        {fait}/{prevu}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
