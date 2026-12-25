import { useEffect, useState } from 'react'
import { mensajeDeError } from '../lib/errores'
import { diasHasta, hoyComoTexto, sumarDias } from '../lib/fechas'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { esDeCasa, type Tarea } from '../lib/tipos'
import { useAccionesTarea } from '../lib/useAccionesTarea'
import { useNombres } from '../lib/useNombres'
import { avisoError } from './estilos'
import { AvisoRecienHecha, ListaPorApartado } from './ListaTareas'
import { usePublicarResumen } from '../lib/resumenes'
import { Desplegable, Vacio } from './Piezas'
import { BotonHoyNoPuedo } from './HoyNoPuedo'

type Props = {
  miUserId: string
}

const DIAS = 30
// Cuántas se ven de cada: tareas, y rutinas y plantas de casa (cada una en su grupo).
const MAXIMO_TAREAS = 4
const MAXIMO_DE_CASA = 3

// Tarjeta principal del inicio: lo que vence en los próximos 30 días
// (y lo atrasado), ordenado por fecha y con quién se encarga.
export function TarjetaProximo({ miUserId }: Props) {
  const nombres = useNombres(miUserId)
  const [pendientes, setPendientes] = useState<Tarea[] | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const acciones = useAccionesTarea(() => setRecarga((n) => n + 1))

  // Al aceptar o pedir ayuda («🙋 Hoy no puedo»), las tareas cambian de manos.
  useEffect(() => {
    const alCambiar = () => setRecarga((n) => n + 1)
    window.addEventListener('ayuda-cambiada', alCambiar)
    return () => window.removeEventListener('ayuda-cambiada', alCambiar)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    // Gracias a RLS, solo llegan las tareas de tu hogar.
    supabase
      .from('tareas')
      .select('*')
      .eq('completada', false)
      .order('fecha_limite', { ascending: true, nullsFirst: false })
      .order('creado_en')
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) setErrorCarga(mensajeDeError(error))
        else setPendientes(data as Tarea[])
      })
    return () => {
      vigente = false
    }
  }, [recarga])

  const limite = sumarDias(hoyComoTexto(), DIAS)
  // Las fechas «2026-11-21» se pueden comparar como texto.
  const proximas = pendientes?.filter((t) => t.fecha_limite && t.fecha_limite <= limite) ?? []
  const visibles = [
    ...proximas.filter((t) => !esDeCasa(t)).slice(0, MAXIMO_TAREAS),
    ...proximas.filter(esDeCasa).slice(0, MAXIMO_DE_CASA),
  ]
  // «Ver todas» lleva a la pestaña Tareas, donde no están las de Casa.
  const enTareas = pendientes?.filter((t) => !esDeCasa(t)).length ?? 0
  const atrasadas = proximas.filter((t) => t.fecha_limite && diasHasta(t.fecha_limite) < 0).length
  // Cuenta también lo que cubres de quien está de viaje.
  const tuyas = proximas.filter((t) => nombres.esMia(t.responsable_id, t.fecha_limite)).length
  const error = errorCarga ?? acciones.error
  usePublicarResumen(
    'inicio-proximo',
    pendientes ? proximas.length : undefined,
    atrasadas > 0,
    pendientes ? (atrasadas > 0 ? `${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : proximas.length === 0 ? 'Nada ✓' : `${proximas.length} ${proximas.length === 1 ? 'cosa' : 'cosas'}`) : undefined,
  )

  return (
    <Desplegable
      id="inicio-proximo"
      dibujo="⏰"
      titulo="Próximo"
      color="inicio"
      resumenBaldosa={proximas.length === 0 ? `Los próximos ${DIAS} días` : `${proximas.length} ${proximas.length === 1 ? 'cosa' : 'cosas'} en ${DIAS} días, ${tuyas} ${tuyas === 1 ? 'tuya' : 'tuyas'}`}
      accion={<BotonHoyNoPuedo miUserId={miUserId} />}
      resumen={
        proximas.length === 0
          ? `Los próximos ${DIAS} días`
          : [
              `${proximas.length} ${proximas.length === 1 ? 'cosa' : 'cosas'}`,
              `${tuyas} ${tuyas === 1 ? 'tuya' : 'tuyas'}`,
              atrasadas > 0 && `⚠️ ${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}`,
            ]
              .filter(Boolean)
              .join(' · ')
      }
    >
      <div className="mt-2 flex flex-col gap-3">
        <AvisoRecienHecha acciones={acciones} />
        {error && <p role="alert" className={avisoError}>{error}</p>}
      </div>

      {pendientes === null && !errorCarga && <p className="mt-3 text-sm text-stone-400">Cargando…</p>}

      {pendientes && proximas.length === 0 && (
        <Vacio dibujo="🌴" color="inicio">
          {pendientes.length === 0
            ? 'No hay nada pendiente. Cuando añadáis tareas o tratamientos, lo que se acerque aparecerá aquí.'
            : `Nada en los próximos ${DIAS} días. ¡A disfrutar!`}
        </Vacio>
      )}

      {visibles.length > 0 && (
        <ListaPorApartado tareas={visibles} acciones={acciones} nombres={nombres} irACasa />
      )}

      {proximas.length > visibles.length && (
        <p className="text-sm text-stone-500">
          Y {proximas.length - visibles.length} más en los próximos {DIAS} días.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => ir('/tareas')}
          className="rounded-full px-3 py-2.5 text-sm font-semibold bg-marca-suave/70 text-marca ring-1 ring-marca/15 active:scale-[0.98]"
        >
          Ver tareas{enTareas > 0 ? ` (${enTareas})` : ''}
        </button>
        <button
          type="button"
          onClick={() => ir('/tareas/nueva')}
          className="rounded-full bg-linear-to-b from-marca to-[#0b5f58] shadow-[0_6px_14px_-6px_rgb(15_118_110/0.6)] px-3 py-2.5 text-sm font-semibold text-white active:scale-[0.98]"
        >
          + Nueva tarea
        </button>
      </div>
    </Desplegable>
  )
}
