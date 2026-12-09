import { useActionProgrammeDuJour } from '../../hooks/useActionProgrammeDuJour'

interface Props {
  onVoirProgression: (seanceId: number) => void
  onLancerProgramme: () => void
}

// Petit bouton ▶️ en haut à droite, visible depuis n'importe quelle vue qui n'a pas déjà son propre
// accès au programme (l'accueil a le sien dans son en-tête, la séance a son bouton 📋).
export function BoutonProgrammeFlottant({ onVoirProgression, onLancerProgramme }: Props) {
  const cliquer = useActionProgrammeDuJour(onVoirProgression, onLancerProgramme)

  return (
    <button
      type="button"
      onClick={cliquer}
      aria-label="Voir le programme du jour"
      className="fixed right-3 z-30 flex min-h-10 min-w-10 items-center justify-center rounded-xl bg-accent text-lg text-slate-950 shadow"
      style={{ top: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
    >
      ▶️
    </button>
  )
}
