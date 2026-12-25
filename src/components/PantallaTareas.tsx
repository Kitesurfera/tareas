import { useEffect, useState } from 'react'
import { mensajeDeError } from '../lib/errores'
import { diasHasta } from '../lib/fechas'
import { ir, reemplazar } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { esDeCasa, type Tarea } from '../lib/tipos'
import { useAccionesTarea } from '../lib/useAccionesTarea'
import { useNombres } from '../lib/useNombres'
import { avisoError, botonPrincipalCorto, estiloChip } from './estilos'
import { AvisoRecienHecha, ListaPorApartado, ListaTareas } from './ListaTareas'
import { CabeceraPestana } from './CabeceraPestana'
import { usePublicarResumen } from '../lib/resumenes'
import { BarraAtajos, Desplegable, Vacio } from './Piezas'
import type { Nombres } from '../lib/useNombres'
import type { useAccionesTarea as UsarAcciones } from '../lib/useAccionesTarea'
import { TarjetaRegalos } from './TarjetaRegalos'
import { TarjetaPlantillas } from './PantallaPlantillas'

type Props = {
  miUserId: string
}

type Pestana = 'pendientes' | 'hechas'

// Agrupa las pendientes según cuándo vencen.
function grupoDe(tarea: Tarea): string {
  if (!tarea.fecha_limite) return 'Sin fecha'
  const dias = diasHasta(tarea.fecha_limite)
  if (dias < 0) return 'Atrasadas'
  if (dias <= 7) return 'Próximos 7 días'
  return 'Más adelante'
}
const ORDEN_GRUPOS = ['Atrasadas', 'Próximos 7 días', 'Más adelante', 'Sin fecha']
// Cómo se ve cada grupo (y su atajo de arriba).
const GRUPOS: Record<string, { id: string; dibujo: string; atajo: string }> = {
  Atrasadas: { id: 'tareas-atrasadas', dibujo: '⚠️', atajo: 'Atrasadas' },
  'Próximos 7 días': { id: 'tareas-semana', dibujo: '📅', atajo: 'Esta semana' },
  'Más adelante': { id: 'tareas-adelante', dibujo: '🗓️', atajo: 'Más adelante' },
  'Sin fecha': { id: 'tareas-sin-fecha', dibujo: '📭', atajo: 'Sin fecha' },
}

// Lista de tareas del hogar. Las rutinas y las plantas no salen aquí: están en Casa.
export function PantallaTareas({ miUserId }: Props) {
  const nombres = useNombres(miUserId)
  const [pestana, setPestana] = useState<Pestana>('pendientes')
  const [soloMias, setSoloMias] = useState(false)
  const [tareas, setTareas] = useState<{ pestana: Pestana; lista: Tarea[] } | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const acciones = useAccionesTarea(() => setRecarga((n) => n + 1))

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    const consulta =
      pestana === 'pendientes'
        ? supabase
            .from('tareas')
            .select('*')
            .eq('completada', false)
            .order('fecha_limite', { ascending: true, nullsFirst: false })
            .order('creado_en')
        : supabase
            .from('tareas')
            .select('*')
            .eq('completada', true)
            .order('completada_en', { ascending: false })
            .limit(100)
    consulta.then(({ data, error }) => {
      if (!vigente) return
      if (error) setErrorCarga(mensajeDeError(error))
      else setTareas({ pestana, lista: data as Tarea[] })
    })
    return () => {
      vigente = false
    }
  }, [pestana, recarga])

  // Mientras cambia de pestaña no enseñamos la lista anterior.
  const todas =
    tareas?.pestana === pestana
      ? tareas.lista.filter(
          (t) =>
            !soloMias ||
            // Pendientes: también lo que cubres de quien está de viaje.
            (pestana === 'pendientes'
              ? nombres.esMia(t.responsable_id, t.fecha_limite)
              : t.responsable_id === nombres.miMiembroId),
        )
      : null
  // En «Hechas» sí están las de casa (es donde se ve lo que se hizo), en su propio grupo.
  const lista = pestana === 'pendientes' ? (todas?.filter((t) => !esDeCasa(t)) ?? null) : todas
  const deCasa = pestana === 'pendientes' ? (todas?.filter(esDeCasa) ?? []) : []
  const deCasaHoy = deCasa.filter((t) => t.fecha_limite && diasHasta(t.fecha_limite) <= 0).length
  const error = errorCarga ?? acciones.error

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-4 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-4xl lg:px-10 lg:py-10">
      <CabeceraPestana
        color="tareas"
        titulo="Tareas"
        subtitulo="Todo lo que hay que recordar, sin que se quede en una sola cabeza."
        dibujo="📝"
        botonEnOrdenador
        boton={
          <button type="button" onClick={() => ir('/tareas/nueva')} className={`${botonPrincipalCorto} shrink-0`}>
            + Nueva<span className="hidden min-[360px]:inline"> tarea</span>
          </button>
        }
      />

      {/* Regalos y Plantillas, dos baldosas una al lado de otra. */}
      <div className="grid grid-cols-2 gap-2 lg:gap-4">
        <TarjetaRegalos />
        <TarjetaPlantillas />
      </div>

      {/* Todo en una fila: pendientes/hechas y «Solo mías». */}
      <div className="flex items-center gap-2 md:gap-4">
        <div className="grid flex-1 grid-cols-2 gap-1 rounded-full bg-stone-200 p-1 md:max-w-72" role="tablist">
          {(
            [
              ['pendientes', 'Pendientes'],
              ['hechas', 'Hechas'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={pestana === valor}
              onClick={() => {
                setPestana(valor)
                acciones.cancelarMarcado()
                acciones.olvidarRecienHecha()
              }}
              className={`rounded-full px-2 py-2 text-sm font-medium transition max-[359px]:text-xs ${
                pestana === valor ? 'bg-white text-marca shadow-sm' : 'text-stone-600'
              }`}
            >
              {texto}
            </button>
          ))}
        </div>

        <button type="button" aria-pressed={soloMias} onClick={() => setSoloMias(!soloMias)} className={`shrink-0 ${estiloChip(soloMias)}`}>
          Solo mías
        </button>
      </div>

      {pestana === 'pendientes' && (
        <BarraAtajos
          etiqueta="Ir a un grupo de tareas"
          atajos={ORDEN_GRUPOS.map((g) => ({ id: GRUPOS[g].id, dibujo: GRUPOS[g].dibujo, texto: GRUPOS[g].atajo, soloSiHay: true }))}
        />
      )}

      <AvisoRecienHecha acciones={acciones} />

      {error && <p role="alert" className={avisoError}>{error}</p>}

      {lista === null && !error && <p className="text-center text-stone-400">Cargando…</p>}

      {lista?.length === 0 && (
        <div className="tarjeta">
          <Vacio dibujo={pestana === 'pendientes' ? '🎉' : '🌱'} color="tareas">
            {pestana === 'pendientes'
              ? soloMias
                ? 'No tienes ninguna tarea pendiente. ¡Disfruta!'
                : 'No hay ninguna tarea pendiente. ¡Disfrutad!'
              : 'Todavía no hay tareas hechas. La primera está al caer.'}
          </Vacio>
        </div>
      )}

      {lista && lista.length > 0 && pestana === 'pendientes' &&
        ORDEN_GRUPOS.map((grupo) => {
          const delGrupo = lista.filter((t) => grupoDe(t) === grupo)
          if (delGrupo.length === 0) return null
          // De entrada, abierto lo que corre prisa (o lo primero que haya).
          const primero = !lista.some((t) => ORDEN_GRUPOS.indexOf(grupoDe(t)) < ORDEN_GRUPOS.indexOf(grupo))
          return <GrupoDeTareas key={grupo} grupo={grupo} abierto={primero || grupo === 'Próximos 7 días'} tareas={delGrupo} acciones={acciones} nombres={nombres} />
        })}

      {lista && lista.length > 0 && pestana === 'hechas' && (
        <section className="tarjeta px-5 py-2">
          <ListaPorApartado tareas={lista} acciones={acciones} nombres={nombres} />
        </section>
      )}

      {/* Lo de Casa no se mezcla: solo cuánto hay hoy y cómo llegar. */}
      {deCasa.length > 0 && (
        <button type="button" onClick={() => reemplazar('/casa')} className="flex items-center gap-3 rounded-2xl bg-casa/60 px-4 py-3 text-left text-sm text-casa-tinta">
          <span aria-hidden="true" className="text-xl">🧹</span>
          <span className="min-w-0 flex-1">
            <strong>Rutinas y plantas</strong>, en Casa · {deCasaHoy > 0 ? `${deCasaHoy} para hoy` : 'al día ✓'}
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )}
    </main>
  )
}

// Un grupo de pendientes («Atrasadas», «Próximos 7 días»…) que se pliega,
// con cuántas hay y cuántas son tuyas.
function GrupoDeTareas({
  grupo,
  abierto,
  tareas,
  acciones,
  nombres,
}: {
  grupo: string
  abierto: boolean
  tareas: Tarea[]
  acciones: ReturnType<typeof UsarAcciones>
  nombres: Nombres
}) {
  const info = GRUPOS[grupo]
  const tuyas = tareas.filter((t) => nombres.esMia(t.responsable_id, t.fecha_limite)).length
  usePublicarResumen(info.id, tareas.length, grupo === 'Atrasadas')
  return (
    <Desplegable
      id={info.id}
      dibujo={info.dibujo}
      titulo={<span className={grupo === 'Atrasadas' ? 'text-red-700' : ''}>{grupo}</span>}
      resumen={`${tareas.length} ${tareas.length === 1 ? 'tarea' : 'tareas'}${tuyas > 0 ? ` · ${tuyas === tareas.length ? (tareas.length === 1 ? 'es tuya' : 'todas tuyas') : `${tuyas} ${tuyas === 1 ? 'es tuya' : 'son tuyas'}`}` : ''}`}
      color="tareas"
      abiertoAlEmpezar={abierto}
      className="py-4"
    >
      <ListaTareas tareas={tareas} acciones={acciones} nombres={nombres} />
    </Desplegable>
  )
}
