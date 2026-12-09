import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/schema'
import {
  seanceExercicesAvecDetails,
  seriesFaitesAujourdhuiPourExercice,
  type SeanceExerciceAvecExercice,
} from '../../db/queries'
import { lirePrevisionSeries } from '../../db/prevision'
import { useChronometre, formatDuree } from '../../hooks/useChronometre'
import type { GroupeMusculaire } from '../../db/types'

interface Props {
  seanceId: number
  onOuvrirExercice: (exerciceId: number) => void
  onVoirAccueil: () => void
}

export function VueProgrammeEnCoursScreen({ seanceId, onOuvrirExercice, onVoirAccueil }: Props) {
  const seance = useLiveQuery(() => db.seances.get(seanceId), [seanceId])
  const seanceExercices = useLiveQuery(() => seanceExercicesAvecDetails(seanceId), [seanceId], [])
  const dureeSec = useChronometre(seance?.dateDebut)

  const progression = useLiveQuery(
    async () => {
      const entries = await Promise.all(
        seanceExercices.map(async (se) => {
          const [prevu, fait] = await Promise.all([
            lirePrevisionSeries(se.id),
            seriesFaitesAujourdhuiPourExercice(se.exerciceId),
          ])
          return [se.id, { fait, prevu: prevu ?? se.exercice.seriesCibleDefaut }] as const
        }),
      )
      return new Map(entries)
    },
    [seanceExercices.map((se) => se.id).join(',')],
    new Map<number, { fait: number; prevu: number }>(),
  )

  if (!seance) {
    return <div className="flex min-h-dvh items-center justify-center text-slate-400">Chargement…</div>
  }

  const groupes = new Map<GroupeMusculaire, SeanceExerciceAvecExercice[]>()
  for (const se of seanceExercices) {
    const liste = groupes.get(se.exercice.groupeMusculaire) ?? []
    liste.push(se)
    groupes.set(se.exercice.groupeMusculaire, liste)
  }

  return (
    <div
      className="flex min-h-dvh flex-col px-4 pb-10"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Séance en cours</h1>
          <p className="text-sm text-slate-500">{formatDuree(dureeSec)}</p>
        </div>
        <button
          type="button"
          onClick={onVoirAccueil}
          aria-label="Voir l'accueil"
          className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-slate-300 text-slate-600"
        >
          🏠
        </button>
      </header>

      <div className="flex flex-col gap-3">
        {[...groupes.entries()].map(([groupe, liste]) => {
          const totalFait = liste.reduce((acc, se) => acc + (progression.get(se.id)?.fait ?? 0), 0)
          const totalPrevu = liste.reduce((acc, se) => acc + (progression.get(se.id)?.prevu ?? 0), 0)
          const complet = totalPrevu > 0 && totalFait >= totalPrevu
          return (
            <div
              key={groupe}
              className={`rounded-2xl border px-4 py-3 ${
                complet ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => onOuvrirExercice(liste[0].exerciceId)}
                className="mb-2 flex w-full items-center justify-between text-left"
              >
                <h2 className="text-lg font-semibold text-slate-900">
                  {complet ? '✓ ' : ''}
                  {groupe}
                </h2>
                <span className="text-sm text-slate-500">
                  {totalFait}/{totalPrevu} séries
                </span>
              </button>
              <div className="flex flex-col gap-1">
                {liste.map((se) => {
                  const p = progression.get(se.id)
                  const fait = p?.fait ?? 0
                  const prevu = p?.prevu ?? 0
                  const exoComplet = prevu > 0 && fait >= prevu
                  return (
                    <button
                      key={se.id}
                      type="button"
                      onClick={() => onOuvrirExercice(se.exerciceId)}
                      className="flex w-full items-center justify-between py-1 text-left text-sm"
                    >
                      <span className={exoComplet ? 'text-emerald-700 line-through' : 'text-slate-700'}>
                        {se.exercice.nom}
                      </span>
                      <span className={exoComplet ? 'text-emerald-600' : 'text-slate-400'}>
                        {fait}/{prevu}
                      </span>
                    </button>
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
