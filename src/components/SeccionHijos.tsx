import { cuandoToca, diasHasta } from '../lib/fechas'
import { useEnlacesDeFotos } from '../lib/fotos'
import { edadDeHijo, infoSalud, useHijos, useTareasDeHijos } from '../lib/hijos'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { avisoError, botonSecundario } from './estilos'
import { FotoHijo } from './FotoHijo'
import { Desplegable } from './Piezas'

// En la pestaña Casa: cada hijo con lo próximo que le toca. Si no hay
// ninguno, no se enseña nada (se añaden en Ajustes).
export function SeccionHijos() {
  const { hijos, error } = useHijos()
  const { tareas } = useTareasDeHijos()
  const fotos = useEnlacesDeFotos(hijos?.map((h) => h.foto_ruta) ?? [])
  const deHoy = (tareas ?? []).filter((t) => t.fecha_limite && diasHasta(t.fecha_limite) <= 0)
  const atrasadas = deHoy.some((t) => t.fecha_limite && diasHasta(t.fecha_limite) < 0)
  const nombres = hijos?.map((h) => h.nombre).join(', ')
  const resumen = deHoy.length > 0 ? `${deHoy.length} para hoy` : nombres
  usePublicarResumen('casa-hijos', hijos ? hijos.length : undefined, atrasadas, resumen)
  if (error) return <p role="alert" className={avisoError}>{error}</p>
  if (!hijos?.length) return null

  return (
    <Desplegable id="casa-hijos" dibujo="🧒" titulo="Hijos" resumen={resumen} resumenBaldosa={null} color="coral">
      <ul className="mt-1 flex flex-col divide-y divide-stone-100">
        {hijos.map((h) => {
          const proxima = tareas?.find((t) => t.hijo_id === h.id && t.fecha_limite)
          const dias = proxima?.fecha_limite ? diasHasta(proxima.fecha_limite) : null
          return (
            <li key={h.id}>
              <button type="button" onClick={() => ir(`/hijos/${h.id}`)} className="flex w-full items-center gap-3 py-3 text-left">
                <FotoHijo hijo={h} enlace={h.foto_ruta ? fotos[h.foto_ruta] : undefined} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {h.nombre} <span className="font-normal text-stone-500">· {edadDeHijo(h.fecha_nacimiento)}</span>
                  </span>
                  {proxima?.fecha_limite && dias !== null ? (
                    <span className="block truncate text-sm text-stone-600">
                      {proxima.salud && <span aria-hidden="true">{infoSalud(proxima.salud).dibujo} </span>}
                      {proxima.titulo} ·{' '}
                      <span className={dias < 0 ? 'font-semibold text-red-700' : dias <= 1 ? 'font-semibold text-amber-700' : ''}>{cuandoToca(proxima.fecha_limite).toLowerCase()}</span>
                    </span>
                  ) : (
                    <span className="block text-sm text-stone-500">Nada pendiente</span>
                  )}
                </span>
                <span aria-hidden="true" className="text-stone-300">›</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={() => ir('/hijos/nuevo')} className={`mt-3 ${botonSecundario}`}>
        + Añadir hijo o hija
      </button>
    </Desplegable>
  )
}
