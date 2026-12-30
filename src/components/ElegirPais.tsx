import { PAISES, type Pais } from '../lib/pais'
import { estiloChip } from './estilos'

// ¿Dónde vivís? (al crear el hogar y en Ajustes).
export function ElegirPais({ pais, onElegir, disabled }: { pais: Pais; onElegir: (p: Pais) => void; disabled?: boolean }) {
  return (
    <fieldset className="flex flex-col gap-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium text-stone-700">País</legend>
      <div className="flex flex-wrap gap-2">
        {PAISES.map((p) => (
          <button key={p.valor} type="button" aria-pressed={pais === p.valor} onClick={() => onElegir(p.valor)} className={estiloChip(pais === p.valor)}>
            <span aria-hidden="true">{p.bandera}</span> {p.nombre}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
