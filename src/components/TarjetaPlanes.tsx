import { cuandoToca, fechaCorta, hoyComoTexto, sumarDias } from '../lib/fechas'
import { infoCategoria, usePlanes } from '../lib/planes'
import { reemplazar } from '../lib/ruta'
import { usePublicarResumen } from '../lib/resumenes'
import { Desplegable } from './Piezas'


// En el inicio: los planes del calendario de los próximos 30 días.
// Si no hay ninguno, no se enseña (para no llenar el inicio).
export function TarjetaPlanes() {
  const { datos } = usePlanes()
  const hoy = hoyComoTexto()
  const proximos = (datos?.agenda ?? [])
    .filter((e) => !e.hecho && e.fecha >= hoy && e.fecha <= sumarDias(hoy, 30))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  usePublicarResumen('inicio-planes', datos ? proximos.length : undefined, false, proximos[0] ? cuandoToca(proximos[0].fecha) : undefined)
  if (!datos || proximos.length === 0) return null
  const primero = datos.planes.find((p) => p.id === proximos[0].plan_id)

  return (
    <Desplegable
      id="inicio-planes"
      dibujo="🎉"
      titulo="Próximos planes"
      resumen={`${primero?.nombre ?? 'Plan'}, ${cuandoToca(proximos[0].fecha).toLowerCase()}${proximos.length > 1 ? ` · y ${proximos.length - 1} más` : ''}`}
      color="planes"
    >
      <ul className="mt-2 divide-y divide-stone-100">
        {proximos.slice(0, 3).map((e) => {
          const plan = datos.planes.find((p) => p.id === e.plan_id)
          const info = infoCategoria(datos.categorias, plan?.categoria_id ?? null)
          return (
            <li key={e.id} className="flex items-center gap-3 py-2.5">
              <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg ${info.suave}`}>
                {info.dibujo}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{plan?.nombre ?? 'Plan'}</span>
                <span className={`block text-sm ${e.fecha === hoy ? 'font-semibold text-planes-tinta' : 'text-stone-500'}`}>
                  {fechaCorta(e.fecha)} · {cuandoToca(e.fecha)}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={() => reemplazar('/planes')} className="mt-2 text-sm font-semibold text-planes-tinta">
        {proximos.length > 3 ? `Ver los ${proximos.length} ›` : 'Ir a Planes ›'}
      </button>
    </Desplegable>
  )
}
