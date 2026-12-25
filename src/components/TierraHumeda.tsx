import { diasDeEspera } from '../lib/plantas'
import type { Cuidado } from '../lib/tipos'

// Al ir a regar: si la tierra sigue húmeda, mejor esperar (regar de más es lo
// que más plantas estropea). No cuenta como regada.
export function TierraHumeda({ cuidado, enviando, onEsperar }: { cuidado: Cuidado; enviando: boolean; onEsperar: (dias: number) => void }) {
  if (cuidado.tipo !== 'riego') return null
  const dias = diasDeEspera(cuidado.frecuencia_dias)
  return (
    <button type="button" disabled={enviando} onClick={() => onEsperar(dias)} className="self-center px-2 py-1 text-sm font-medium text-marca disabled:opacity-60">
      💧 La tierra aún está húmeda: esperar {dias} días
    </button>
  )
}
