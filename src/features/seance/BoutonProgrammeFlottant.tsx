import { useLiveQuery } from 'dexie-react-hooks'
import { seanceEnCours } from '../../db/queries'

interface Props {
  onVoirProgression: (seanceId: number) => void
  onLancerProgramme: () => void
}

// Bouton ▶️ global, visible depuis n'importe quelle vue : s'il y a déjà une séance "mode programme"
// en cours, il ramène directement sur sa vue de progression (il ne redemande jamais quel programme,
// tant que cette séance n'est pas terminée). Sinon il ouvre le choix de programme.
export function BoutonProgrammeFlottant({ onVoirProgression, onLancerProgramme }: Props) {
  const seance = useLiveQuery(() => seanceEnCours(), [], undefined)

  function cliquer() {
    if (seance?.modeProgramme) {
      onVoirProgression(seance.id)
    } else {
      onLancerProgramme()
    }
  }

  return (
    <button
      type="button"
      onClick={cliquer}
      aria-label="Voir le programme du jour"
      className="fixed right-4 z-30 flex min-h-14 min-w-14 items-center justify-center rounded-full bg-accent text-2xl text-slate-950 shadow-lg"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 6rem)' }}
    >
      ▶️
    </button>
  )
}
