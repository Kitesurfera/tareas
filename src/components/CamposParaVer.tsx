import { useState } from 'react'
import { SITIOS_A_MANO } from '../lib/paraVer'
import type { EstadoCampos } from '../lib/useCamposParaVer'
import { campo, estiloChip } from './estilos'

// Lo que se escribe a mano de una película o serie (al añadirla o al cambiarla).
export function CamposParaVer({
  estado,
  onCambio,
  nuestras,
}: {
  estado: EstadoCampos
  onCambio: (estado: EstadoCampos) => void
  nuestras: string[]
}) {
  // Primero lo que ya tiene puesto y vuestras plataformas; luego, los sitios de fuera de internet.
  const [deEntrada] = useState(estado.sitios)
  const opciones = [...new Set([...deEntrada, ...nuestras, ...SITIOS_A_MANO])]
  const opcional = <span className="font-normal text-stone-400">(opcional)</span>
  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">Título</span>
        <input className={campo} value={estado.titulo} onChange={(e) => onCambio({ ...estado, titulo: e.target.value })} maxLength={120} required />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-stone-700">¿Dónde la veis? {opcional}</legend>
        <div className="flex flex-wrap gap-2">
          {opciones.map((sitio) => {
            const puesto = estado.sitios.includes(sitio)
            return (
              <button
                key={sitio}
                type="button"
                aria-pressed={puesto}
                onClick={() => onCambio({ ...estado, sitios: puesto ? estado.sitios.filter((s) => s !== sitio) : [...estado.sitios, sitio] })}
                className={estiloChip(puesto, true)}
              >
                {sitio}
              </button>
            )
          })}
        </div>
        <input
          className={campo}
          value={estado.otro}
          onChange={(e) => onCambio({ ...estado, otro: e.target.value })}
          placeholder="U otro sitio: «En casa de Marta»"
          maxLength={120}
          aria-label="Otro sitio donde se ve"
        />
      </fieldset>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">Año {opcional}</span>
        <input
          className={`${campo} max-w-32`}
          value={estado.anio}
          onChange={(e) => onCambio({ ...estado, anio: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          inputMode="numeric"
          placeholder="2024"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">Notas {opcional}</span>
        <textarea
          className={`${campo} min-h-20`}
          value={estado.notas}
          onChange={(e) => onCambio({ ...estado, notas: e.target.value })}
          maxLength={1000}
          placeholder="Nos la recomendó Marta…"
        />
      </label>
    </>
  )
}
