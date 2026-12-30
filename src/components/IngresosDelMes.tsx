import { useState } from 'react'
import { moneda, segunPais } from '../lib/pais'
import { comoTexto, leerImporte, MAX_GANADO, nombreMes, type DatosDinero } from '../lib/dinero'
import { guardarIngresos } from '../lib/useDinero'
import { avisoError, botonPrincipal, campoBase } from './estilos'
import { Avatar } from './Piezas'

// Un campo de dinero («1.500» o «52,30»), con el símbolo de cada país. El texto lo guarda quien lo usa.
export function CampoDinero({ texto, onCambio, etiqueta, ancho = segunPais('w-32', 'w-40') }: { texto: string; onCambio: (t: string) => void; etiqueta: string; ancho?: string }) {
  const n = leerImporte(texto)
  const malo = texto.trim() !== '' && (n === null || n < 0)
  return (
    <span className={`relative inline-block shrink-0 ${ancho}`}>
      <input
        className={`${campoBase} w-full py-2 text-right ${segunPais('pr-8', 'pl-8')} ${malo ? 'border-red-400' : ''}`}
        inputMode="decimal"
        value={texto}
        placeholder="0"
        aria-label={etiqueta}
        aria-invalid={malo}
        onChange={(e) => onCambio(e.target.value)}
      />
      <span aria-hidden="true" className={`absolute top-1/2 -translate-y-1/2 text-stone-500 ${segunPais('right-3', 'left-3')}`}>{moneda()}</span>
    </span>
  )
}

// Lo único que hay que poner cada mes: lo que ganó cada una, en limpio.
// Cada una puede poner lo suyo o lo de las dos.
export function IngresosDelMes({ hogarId, mes, datos, boton, alGuardar }: { hogarId: string; mes: string; datos: DatosDinero; boton: string; alGuardar?: () => void }) {
  const [textos, setTextos] = useState<Record<string, string>>(() =>
    Object.fromEntries(datos.ingresos.filter((i) => i.mes === mes).map((i) => [i.miembro_id, comoTexto(i.importe)])),
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function guardar() {
    const nuevos: { miembro_id: string; importe: number }[] = []
    for (const p of datos.personas) {
      const texto = textos[p.id] ?? ''
      if (!texto.trim()) continue
      const importe = leerImporte(texto)
      if (importe === null || importe < 0 || importe > MAX_GANADO) return setError(`Revisa la cantidad de ${p.nombre} (por ejemplo, ${segunPais('1.500', '900.000')}).`)
      nuevos.push({ miembro_id: p.id, importe })
    }
    if (nuevos.length === 0) return setError('Pon al menos una cantidad. Si no entró nada, pon 0.')
    setGuardando(true)
    setError(null)
    const fallo = await guardarIngresos(hogarId, mes, nuevos, datos.ingresos)
    setGuardando(false)
    if (fallo) return setError(fallo)
    alGuardar?.()
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void guardar()
      }}
    >
      {datos.personas.map((p) => (
        <div key={p.id} className="flex items-center gap-3">
          <Avatar id={p.id} nombre={p.nombre} pequeno />
          <span className="min-w-0 flex-1 truncate font-medium">{p.nombre}</span>
          <CampoDinero etiqueta={`Lo que ganó ${p.nombre} en ${nombreMes(mes)}`} texto={textos[p.id] ?? ''} onCambio={(t) => setTextos({ ...textos, [p.id]: t })} />
        </div>
      ))}
      <p className="text-xs text-stone-500">En limpio: sin viajes ni material. Si no entró nada, 0.</p>
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <button type="submit" disabled={guardando} className={botonPrincipal}>
        {guardando ? 'Guardando…' : boton}
      </button>
    </form>
  )
}
