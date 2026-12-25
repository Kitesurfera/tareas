import { useEffect, useState } from 'react'
import { mensajeDeError } from '../lib/errores'
import { cuandoToca, diasHasta, textoFrecuencia } from '../lib/fechas'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import type { Rutina, Tarea } from '../lib/tipos'
import type { Nombres } from '../lib/useNombres'
import { ConfirmarHecho } from './ConfirmarHecho'
import { avisoError, botonSecundario } from './estilos'
import { usePublicarResumen } from '../lib/resumenes'
import { BotonHecho, Desplegable, Encargada, Vacio } from './Piezas'

type Fila = {
  rutina: Rutina
  pendiente?: Tarea
}

function colorDeFecha(fecha: string): string {
  const dias = diasHasta(fecha)
  if (dias < 0) return 'text-red-700'
  if (dias <= 1) return 'text-amber-700'
  return 'text-stone-600'
}

// Rutinas de casa: cuándo toca cada una, quién se encarga y «Hecho».
export function SeccionRutinas({ nombres }: { nombres: Nombres }) {
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    Promise.all([
      supabase.from('rutinas').select('*'),
      supabase.from('tareas').select('*').not('rutina_id', 'is', null).eq('completada', false),
    ]).then(([rutinas, tareas]) => {
      if (!vigente) return
      const fallo = rutinas.error ?? tareas.error
      if (fallo) {
        setError(mensajeDeError(fallo))
        return
      }
      const pendientes = tareas.data as Tarea[]
      const lista = (rutinas.data as Rutina[]).map((rutina) => ({
        rutina,
        pendiente: pendientes.find((t) => t.rutina_id === rutina.id),
      }))
      // Primero lo que toca antes.
      lista.sort((a, b) =>
        (a.pendiente?.fecha_limite ?? '9999').localeCompare(b.pendiente?.fecha_limite ?? '9999'),
      )
      setFilas(lista)
    })
    return () => {
      vigente = false
    }
  }, [recarga])

  // « entre tú y Dani» si solo participan algunas personas.
  function entre(participantes: string[] | null): string {
    if (!participantes) return ''
    const nombresLista = participantes
      .map((id) => nombres.responsable(id))
      .filter((n): n is string => Boolean(n))
      .map((n) => (n === 'Tú' ? 'tú' : n))
    if (nombresLista.length < 2) return nombresLista.length === 1 ? ` (solo ${nombresLista[0]})` : ''
    return ` entre ${nombresLista.slice(0, -1).join(', ')} y ${nombresLista[nombresLista.length - 1]}`
  }

  async function confirmarHecho(tarea: Tarea, fecha: string) {
    if (!supabase) return
    setEnviando(true)
    setError(null)
    const { error } = await supabase.rpc('completar_tarea', { tarea_id: tarea.id, hecha_el: fecha })
    setEnviando(false)
    if (error) {
      setError(mensajeDeError(error))
      return
    }
    setMarcando(null)
    setRecarga((n) => n + 1)
  }

  // De un vistazo: cuántas tocan hoy (o ya han pasado) y la siguiente.
  const paraHoy = (filas ?? []).filter((f) => f.pendiente?.fecha_limite && diasHasta(f.pendiente.fecha_limite) <= 0)
  const atrasadas = paraHoy.some((f) => diasHasta(f.pendiente!.fecha_limite!) < 0)
  const siguiente = (filas ?? []).find((f) => f.pendiente?.fecha_limite)
  usePublicarResumen('casa-rutinas', filas ? paraHoy.length : undefined, atrasadas, filas ? (filas.length === 0 ? 'Ninguna aún' : paraHoy.length > 0 ? `${paraHoy.length} para hoy` : 'Al día ✓') : undefined)
  const resumen =
    filas === null
      ? 'Lo que hay que hacer cada cierto tiempo'
      : filas.length === 0
        ? 'Aún no hay ninguna'
        : paraHoy.length > 0
          ? `${atrasadas ? '⚠️' : '📌'} ${paraHoy.length === 1 ? `${paraHoy[0].rutina.nombre}: ${cuandoToca(paraHoy[0].pendiente!.fecha_limite!).toLowerCase()}` : `${paraHoy.length} para hoy`} · ${filas.length} en total`
          : siguiente
            ? `${filas.length} ${filas.length === 1 ? 'rutina' : 'rutinas'} · Lo siguiente: ${siguiente.rutina.nombre}, ${cuandoToca(siguiente.pendiente!.fecha_limite!).toLowerCase()}`
            : `${filas.length} ${filas.length === 1 ? 'rutina' : 'rutinas'}`

  return (
    <Desplegable id="casa-rutinas" dibujo="🔄" titulo="Rutinas" resumen={resumen} resumenBaldosa={null} color="casa">

      {filas === null && !error && <p className="mt-3 text-sm text-stone-400">Cargando…</p>}
      {filas?.length === 0 && (
        <Vacio dibujo="🧽" color="casa">
          Limpiar el baño, sacar la basura, cambiar las sábanas… Añádelas y la app os recordará cuándo toca
          cada una y a quién.
        </Vacio>
      )}

      {filas && filas.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100">
          {filas.map(({ rutina, pendiente }) => {
            const abierto = pendiente && marcando === pendiente.id
            const encargada = nombres.responsable(rutina.responsable_id)
            return (
              <li key={rutina.id} className="py-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => ir(`/casa/rutinas/${rutina.id}/editar`)}
                    className="flex-1 text-left"
                    aria-label={`Editar ${rutina.nombre}`}
                  >
                    <span className="block font-medium">{rutina.nombre}</span>
                    <span className="block text-sm text-stone-500">
                      {pendiente?.fecha_limite && (
                        <>
                          <span className={`font-medium ${colorDeFecha(pendiente.fecha_limite)}`}>{cuandoToca(pendiente.fecha_limite)}</span> ·{' '}
                        </>
                      )}
                      {textoFrecuencia(rutina.frecuencia_dias)}
                      {rutina.turnos && ` · turnos${entre(rutina.participantes)}`}
                      {!encargada && ' · sin responsable'}
                    </span>
                    {pendiente && nombres.notaViaje(pendiente.responsable_id, pendiente.fecha_limite) && (
                      <span className="block text-sm text-stone-600">
                        {nombres.notaViaje(pendiente.responsable_id, pendiente.fecha_limite)}
                      </span>
                    )}
                  </button>
                  {encargada && <Encargada id={rutina.responsable_id} nombre={nombres.nombreDe(rutina.responsable_id) ?? encargada} quien={encargada} />}
                  {pendiente && !abierto && (
                    <BotonHecho
                      toca={Boolean(pendiente.fecha_limite && diasHasta(pendiente.fecha_limite) <= 0)}
                      onClick={() => setMarcando(pendiente.id)}
                    />
                  )}
                </div>
                {abierto && pendiente && (
                  <ConfirmarHecho
                    enviando={enviando}
                    onConfirmar={(fecha) => confirmarHecho(pendiente, fecha)}
                    onCancelar={() => setMarcando(null)}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}

      {error && <p role="alert" className={`mt-3 ${avisoError}`}>{error}</p>}

      <button type="button" onClick={() => ir('/casa/rutinas/nueva')} className={`mt-4 ${botonSecundario}`}>
        + Añadir rutina
      </button>
    </Desplegable>
  )
}
