import { useLiveQuery } from 'dexie-react-hooks'
import { seanceEnCours } from '../db/queries'

// S'il y a déjà une séance "mode programme" en cours, l'action ramène directement sur sa vue de
// progression (ne redemande jamais quel programme tant que cette séance n'est pas terminée).
// Sinon elle ouvre le choix de programme.
export function useActionProgrammeDuJour(
  onVoirProgression: (seanceId: number) => void,
  onLancerProgramme: () => void,
): () => void {
  const seance = useLiveQuery(() => seanceEnCours(), [], undefined)

  return () => {
    if (seance?.modeProgramme) {
      onVoirProgression(seance.id)
    } else {
      onLancerProgramme()
    }
  }
}
