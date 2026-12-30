import { cuandoToca, diasHasta, hoyComoTexto, sumarDias } from '../lib/fechas'
import { useEnlacesDeFotos } from '../lib/fotos'
import { edadDeHijo, infoSalud, useHijos, useTareasDeHijos } from '../lib/hijos'
import { sinDecidir, trayectosDelDia, trayectosDeLaSemana, useCole, yaPaso, type Trayecto } from '../lib/cole'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { semanaInicial } from '../lib/semana'
import type { Nombres } from '../lib/useNombres'
import { useViajes } from '../lib/viajes'
import { avisoError, botonSecundario } from './estilos'
import { FotoHijo } from './FotoHijo'
import { Desplegable } from './Piezas'
import { TrayectosDelDia } from './TrayectosDelDia'

type QuienVa = { quedanHoy: Trayecto[]; manana: Trayecto[]; faltan: number }

// Quién lleva y recoge: lo que queda de hoy, lo de mañana y cuántos faltan por
// decidir esta semana. null = no hay nada en el horario (o cargando).
function useQuienVa(nombres: Nombres): QuienVa | null {
  const { hijos, miembros } = nombres
  const { datos } = useCole(hijos)
  const { viajes } = useViajes()
  if (!hijos || !miembros || !viajes || !datos?.horarios.some((h) => h.llevar_dias.length + h.recoger_dias.length > 0)) return null
  const hoy = hoyComoTexto()
  const delDia = (dia: string) => trayectosDelDia(datos, hijos, miembros, viajes, dia)
  return {
    quedanHoy: delDia(hoy).filter((t) => !yaPaso(t)),
    manana: delDia(sumarDias(hoy, 1)),
    faltan: trayectosDeLaSemana(datos, hijos, miembros, viajes, semanaInicial(hoy)).filter((t) => sinDecidir(t) && !yaPaso(t)).length,
  }
}

function QuienVaHoy({ cole, nombres }: { cole: QuienVa; nombres: Nombres }) {
  const esHoy = cole.quedanHoy.length > 0
  const trayectos = esHoy ? cole.quedanHoy : cole.manana
  return (
    <div className="mt-2">
      {trayectos.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-stone-700">🎒 {esHoy ? 'Hoy' : 'Mañana'}</h3>
          <TrayectosDelDia trayectos={trayectos} nombres={nombres} className="mt-1" />
        </>
      )}
      <button type="button" onClick={() => ir('/recogidas')} className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm font-semibold text-marca">
        <span>🎒 Quién lleva y recoge esta semana ›</span>
        {cole.faltan > 0 && <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs text-red-700">Faltan {cole.faltan}</span>}
      </button>
    </div>
  )
}

// En la pestaña Casa: cada hijo con lo próximo que le toca. Si no hay
// ninguno, no se enseña nada (se añaden en Ajustes).
export function SeccionHijos({ nombres: gente }: { nombres: Nombres }) {
  const { hijos, error } = useHijos()
  const cole = useQuienVa(gente)
  const { tareas } = useTareasDeHijos()
  const fotos = useEnlacesDeFotos(hijos?.map((h) => h.foto_ruta) ?? [])
  const deHoy = (tareas ?? []).filter((t) => t.fecha_limite && diasHasta(t.fecha_limite) <= 0)
  const atrasadas = deHoy.some((t) => t.fecha_limite && diasHasta(t.fecha_limite) < 0)
  const nombres = hijos?.map((h) => h.nombre).join(', ')
  const sinNadie = cole?.quedanHoy.filter(sinDecidir).length ?? 0
  const resumen = sinNadie > 0 ? '¿Quién va hoy?' : deHoy.length > 0 ? `${deHoy.length} para hoy` : nombres
  usePublicarResumen('casa-hijos', hijos ? hijos.length : undefined, atrasadas || sinNadie > 0, resumen)
  if (error) return <p role="alert" className={avisoError}>{error}</p>
  if (!hijos?.length) return null

  return (
    <Desplegable id="casa-hijos" dibujo="🧒" titulo="Hijos" resumen={resumen} resumenBaldosa={null} color="coral">
      {cole && <QuienVaHoy cole={cole} nombres={gente} />}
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
