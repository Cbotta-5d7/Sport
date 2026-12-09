import { useLiveQuery } from 'dexie-react-hooks'
import { listerProgrammes, nombreSeancesTermineesSemaine, demarrerSeanceDepuisProgramme } from '../../db/programme'
import { ModaleChoixProgramme } from '../selection/ModaleChoixProgramme'
import type { Programme } from '../../db/types'

interface Props {
  onDemarre: (seanceId: number) => void
  onRetour: () => void
}

export function LancerProgrammeScreen({ onDemarre, onRetour }: Props) {
  const donnees = useLiveQuery(
    async () => {
      const [programmes, nbSeances] = await Promise.all([listerProgrammes(), nombreSeancesTermineesSemaine()])
      return { programmes, numeroSeanceSemaine: nbSeances + 1 }
    },
    [],
    null,
  )

  if (!donnees) {
    return <div className="flex min-h-dvh items-center justify-center text-slate-400">Chargement…</div>
  }

  if (donnees.programmes.length === 0) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-slate-500">Aucun programme défini. Crée-en un dans Programme avant de lancer ce mode.</p>
        <button
          type="button"
          onClick={onRetour}
          className="min-h-12 rounded-2xl border border-slate-300 px-6 text-slate-700"
        >
          Retour
        </button>
      </div>
    )
  }

  async function choisir(programme: Programme | null) {
    if (!programme) return
    const seanceId = await demarrerSeanceDepuisProgramme(programme.id)
    onDemarre(seanceId)
  }

  return (
    <ModaleChoixProgramme
      programmes={donnees.programmes}
      numeroSeanceSemaine={donnees.numeroSeanceSemaine}
      onChoisir={choisir}
      masquerAucun
      onAnnuler={onRetour}
    />
  )
}
