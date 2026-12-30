import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../lib/errores'
import { cuandoToca, diasHasta, fechaCorta, hoyComoTexto, sumarDias } from '../lib/fechas'
import { TIPOS_SALUD, cambiarHijo, estaEnCamino, infoSalud, useTareasDeHijos, type Hijo, type TipoSalud } from '../lib/hijos'
import { paisActual, palabras } from '../lib/pais'
import { usePublicarResumen } from '../lib/resumenes'
import { ir } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import type { Tarea } from '../lib/tipos'
import { useAccionesTarea } from '../lib/useAccionesTarea'
import { useNombres } from '../lib/useNombres'
import { calendarioDeVacunas, estadoDeVacunas, tituloDeGrupo, type EstadoVacunas } from '../lib/vacunas'
import { avisoError, botonPrincipal, botonSecundario, campo, estiloChip } from './estilos'
import { AvisoRecienHecha, ListaTareas } from './ListaTareas'
import { Desplegable, Vacio } from './Piezas'

type Borrador = { tipo: TipoSalud; titulo: string; fecha: string; vacuna?: string }

// 🩺 Citas, revisiones, medicación y vacunas. Cada cosa es una tarea normal:
// sale en el inicio, en el calendario y en el aviso, con quien se encarga.
export function SeccionSaludHijo({ hijo, hogarId, miUserId }: { hijo: Hijo; hogarId: string; miUserId: string }) {
  const { tareas, error, recargar } = useTareasDeHijos(hijo.id)
  const nombres = useNombres(miUserId)
  const acciones = useAccionesTarea(recargar)
  const [creando, setCreando] = useState<Borrador | null>(null)
  const [verHechas, setVerHechas] = useState(false)

  const pendientes = (tareas ?? []).filter((t) => !t.completada)
  const hechas = (tareas ?? []).filter((t) => t.completada && t.salud).sort((a, b) => (b.completada_en ?? '').localeCompare(a.completada_en ?? ''))
  const proxima = pendientes.find((t) => t.fecha_limite)
  const dias = proxima?.fecha_limite ? diasHasta(proxima.fecha_limite) : null
  const resumen = tareas === null ? undefined : proxima?.fecha_limite ? `${proxima.titulo}, ${cuandoToca(proxima.fecha_limite).toLowerCase()}` : 'Nada pendiente'
  usePublicarResumen('hijo-salud', tareas ? pendientes.length : undefined, dias !== null && dias < 0, tareas ? (proxima?.fecha_limite ? cuandoToca(proxima.fecha_limite) : 'Al día ✓') : undefined)

  return (
    <Desplegable id="hijo-salud" dibujo="🩺" titulo="Salud" resumen={resumen} resumenBaldosa={null} color="coral">
      <div className="mt-2 flex flex-col gap-4">
        {(error ?? acciones.error) && <p role="alert" className={avisoError}>{error ?? acciones.error}</p>}
        <AvisoRecienHecha acciones={acciones} />
        {tareas && pendientes.length === 0 && !creando && (
          <Vacio dibujo="🩺" color="coral">
            Apunta aquí citas, revisiones y medicación. Avisan como las demás tareas.
          </Vacio>
        )}
        {pendientes.length > 0 && <ListaTareas tareas={pendientes} acciones={acciones} nombres={nombres} />}

        {creando ? (
          <NuevaCosa
            key={creando.vacuna ?? 'nueva'}
            hijo={hijo}
            hogarId={hogarId}
            borrador={creando}
            nombres={nombres}
            onListo={() => {
              setCreando(null)
              recargar()
            }}
            onCancelar={() => setCreando(null)}
          />
        ) : (
          <button type="button" onClick={() => setCreando({ tipo: 'cita', titulo: '', fecha: '' })} className={botonSecundario}>
            + Cita, revisión o medicación
          </button>
        )}

        <Vacunas hijo={hijo} tareas={tareas} onApuntar={setCreando} onCambio={recargar} />

        {hechas.length > 0 && (
          <div>
            <button type="button" onClick={() => setVerHechas(!verHechas)} aria-expanded={verHechas} className="text-sm font-semibold text-stone-600">
              {verHechas ? '▾' : '▸'} Historial ({hechas.length})
            </button>
            {verHechas && (
              <ul className="mt-2 divide-y divide-stone-100">
                {hechas.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 py-2 text-sm">
                    <span aria-hidden="true">{infoSalud(t.salud!).dibujo}</span>
                    <span className="min-w-0 flex-1">
                      {t.titulo}
                      {t.descripcion && <span className="block whitespace-pre-line text-stone-500">{t.descripcion}</span>}
                    </span>
                    <span className="shrink-0 text-stone-500">{t.completada_en ? fechaCorta(t.completada_en.slice(0, 10)) : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Desplegable>
  )
}

// Un formulario corto; para lo demás (que se repita cada 6 meses…), «Editar».
function NuevaCosa({
  hijo,
  hogarId,
  borrador,
  nombres,
  onListo,
  onCancelar,
}: {
  hijo: Hijo
  hogarId: string
  borrador: Borrador
  nombres: ReturnType<typeof useNombres>
  onListo: () => void
  onCancelar: () => void
}) {
  const [tipo, setTipo] = useState<TipoSalud>(borrador.tipo)
  const [titulo, setTitulo] = useState(borrador.titulo)
  const [fecha, setFecha] = useState(borrador.fecha || hoyComoTexto())
  const [hora, setHora] = useState('')
  // Solo la medicación: hasta qué día, cada día.
  const [hasta, setHasta] = useState(() => sumarDias(hoyComoTexto(), 6))
  const [diaria, setDiaria] = useState(true)
  const [detalles, setDetalles] = useState('')
  const [responsable, setResponsable] = useState<string | null | undefined>(undefined)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const elegida = responsable !== undefined ? responsable : (nombres.miMiembroId ?? null)
  const medicacion = tipo === 'medicacion'

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase || !titulo.trim() || !fecha) return
    if (medicacion && diaria && hasta && hasta < fecha) return setError('El último día no puede ser antes que el primero.')
    setGuardando(true)
    setError(null)
    const repite = medicacion && diaria
    const { error } = await supabase.from('tareas').insert({
      hogar_id: hogarId,
      titulo: titulo.trim(),
      categoria: 'hijos',
      hijo_id: hijo.id,
      salud: tipo,
      vacuna: tipo === 'vacuna' ? (borrador.vacuna ?? null) : null,
      fecha_limite: fecha,
      responsable_id: elegida,
      descripcion: [hora && `🕐 ${hora}`, detalles.trim()].filter(Boolean).join('\n') || null,
      repetir_cada: repite ? 1 : null,
      repetir_unidad: repite ? 'dias' : null,
      repetir_desde: repite ? 'fecha' : null,
      repetir_hasta: repite ? hasta || null : null,
    })
    setGuardando(false)
    if (error) return setError(mensajeDeError(error))
    onListo()
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4 rounded-2xl bg-stone-50 p-4">
      <h3 className="font-bold">{borrador.vacuna ? titulo : `Nuevo para ${hijo.nombre}`}</h3>
      {!borrador.vacuna && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Qué es">
            {TIPOS_SALUD.map((t) => (
              <button key={t.valor} type="button" aria-pressed={tipo === t.valor} onClick={() => setTipo(t.valor)} className={estiloChip(tipo === t.valor, true)}>
                {t.dibujo} {t.texto}
              </button>
            ))}
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">¿Qué es?</span>
            <input className={campo} value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} required placeholder={`Por ejemplo: ${infoSalud(tipo).ejemplo}`} />
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-3">
        <label className="flex min-w-40 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">{medicacion && diaria ? 'Desde' : '¿Qué día?'}</span>
          <input type="date" className={campo} value={fecha} onChange={(e) => setFecha(e.target.value)} min="2000-01-01" required />
        </label>
        {medicacion && diaria ? (
          <label className="flex min-w-40 flex-1 flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">Hasta (incluido)</span>
            <input type="date" className={campo} value={hasta} onChange={(e) => setHasta(e.target.value)} min={fecha} />
          </label>
        ) : (
          <label className="flex min-w-32 flex-col gap-1.5">
            <span className="text-sm font-medium text-stone-700">
              Hora <span className="font-normal text-stone-400">(opcional)</span>
            </span>
            <input type="time" className={campo} value={hora} onChange={(e) => setHora(e.target.value)} />
          </label>
        )}
      </div>
      {medicacion && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={diaria} onChange={(e) => setDiaria(e.target.checked)} className="h-5 w-5 accent-marca" />
          Todos los días hasta esa fecha
        </label>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">
          Detalles <span className="font-normal text-stone-400">(opcional)</span>
        </span>
        <textarea className={`${campo} min-h-16`} value={detalles} onChange={(e) => setDetalles(e.target.value)} maxLength={1900} placeholder={medicacion ? '5 ml cada 8 horas, con comida…' : 'Dónde es, qué hay que llevar, qué preguntar…'} />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-stone-700">¿Quién se encarga?</span>
        <div className="flex flex-wrap gap-2">
          {nombres.miembros?.map((m) => (
            <button key={m.id} type="button" aria-pressed={elegida === m.id} onClick={() => setResponsable(m.id)} className={estiloChip(elegida === m.id, true)}>
              {m.nombre_visible}
            </button>
          ))}
          <button type="button" aria-pressed={elegida === null} onClick={() => setResponsable(null)} className={estiloChip(elegida === null, true)}>
            Sin asignar
          </button>
        </div>
      </div>
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar} className={`${botonSecundario} flex-1`}>
          Cancelar
        </button>
        <button type="submit" disabled={guardando || !titulo.trim() || !fecha} className={`${botonPrincipal} flex-1`}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  )
}

// 💉 El calendario de vacunas del país del hogar, por edades.
function Vacunas({ hijo, tareas, onApuntar, onCambio }: { hijo: Hijo; tareas: Tarea[] | null; onApuntar: (b: Borrador) => void; onCambio: () => void }) {
  const pais = paisActual()
  const hoy = hoyComoTexto()
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  if (!tareas) return null
  const calendario = calendarioDeVacunas(pais)
  const grupos = estadoDeVacunas(pais, hijo.fecha_nacimiento, hijo.vacunas, tareas, hoy)
  const tocan = grupos.filter((g) => g.estado === 'toca')
  const siguiente = grupos.find((g) => g.estado === 'futura')
  const puestas = grupos.filter((g) => g.estado === 'puesta').length
  // La que se enseña sin abrir: la última que ya toca o la siguiente si es pronto.
  const destacada = tocan.length > 0 ? tocan[tocan.length - 1] : siguiente && diasHasta(siguiente.desde) <= 45 ? siguiente : null

  async function marcar(claves: string[], puesta: boolean) {
    setGuardando(true)
    const nuevas = puesta ? [...new Set([...hijo.vacunas, ...claves])] : hijo.vacunas.filter((c) => !claves.includes(c))
    const fallo = await cambiarHijo(hijo.id, { vacunas: nuevas })
    setGuardando(false)
    setError(fallo)
    if (!fallo) onCambio()
  }
  const apuntar = (g: EstadoVacunas) => {
    onApuntar({ tipo: 'vacuna', titulo: tituloDeGrupo(g), fecha: g.desde > hoy ? g.desde : hoy, vacuna: g.clave })
    document.getElementById('seccion-hijo-salud')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const botones = (g: EstadoVacunas) => (
    <span className="mt-2 flex flex-wrap gap-2">
      <button type="button" onClick={() => apuntar(g)} className="rounded-full bg-marca px-3.5 py-1.5 text-sm font-semibold text-white">
        📅 Apuntar el día
      </button>
      <button type="button" disabled={guardando} onClick={() => marcar([g.clave], true)} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-stone-700 ring-1 ring-stone-300">
        ✓ Ya puestas
      </button>
    </span>
  )
  const cuando = (g: EstadoVacunas) =>
    g.estado === 'puesta' ? '✓ Puestas' : g.estado === 'con tarea' ? `📅 ${g.tarea?.fecha_limite ? fechaCorta(g.tarea.fecha_limite) : 'Apuntada'}` : g.estado === 'toca' ? 'Ya se pueden poner' : `Desde el ${fechaCorta(g.desde)}`

  const fila = (g: EstadoVacunas) => (
    <li key={g.clave} className={g.estado === 'futura' ? 'opacity-80' : ''}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{tituloDeGrupo(g).replace(/^Vacunas de /, '').replace(/^l/, 'L').replace(/^r/, 'R')}</span>
        <span className={`shrink-0 text-xs font-semibold ${g.estado === 'puesta' ? 'text-marca' : g.estado === 'toca' ? 'text-amber-700' : 'text-stone-500'}`}>{cuando(g)}</span>
      </span>
      <span className="block text-sm text-stone-600">{g.vacunas.join(' · ')}</span>
      {g.nota && <span className="block text-xs text-stone-500">{g.nota}</span>}
      {g.estado === 'toca' && botones(g)}
      {g.estado === 'con tarea' && g.tarea && (
        <button type="button" onClick={() => ir(`/tareas/${g.tarea!.id}/editar`)} className="mt-1 text-sm font-semibold text-marca">
          Cambiar el día
        </button>
      )}
      {g.estado === 'futura' && diasHasta(g.desde) <= 90 && (
        <button type="button" onClick={() => apuntar(g)} className="mt-1 text-sm font-semibold text-marca">
          📅 Apuntar el día
        </button>
      )}
      {hijo.vacunas.includes(g.clave) && (
        <button type="button" disabled={guardando} onClick={() => marcar([g.clave], false)} className="mt-1 text-sm text-stone-500 underline">
          No están puestas
        </button>
      )}
    </li>
  )

  return (
    <div className="rounded-2xl ring-1 ring-stone-200">
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="flex w-full items-center gap-3 p-3 text-left">
        <span aria-hidden="true" className="text-2xl">💉</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Vacunas</span>
          <span className="block text-sm text-stone-500">
            {puestas} de {grupos.length} edades
            {siguiente && !estaEnCamino(hijo.fecha_nacimiento) && ` · siguiente, ${siguiente.meses === 0 ? 'al nacer' : `a ${siguiente.edad}`}`}
          </span>
        </span>
        <span aria-hidden="true" className={`text-stone-500 transition-transform ${abierto ? 'rotate-180' : ''}`}>▾</span>
      </button>

      {!abierto && destacada && (
        <div className="border-t border-stone-100 p-3">
          <p className="font-medium">{tituloDeGrupo(destacada)}</p>
          <p className="text-sm text-stone-600">{destacada.vacunas.join(' · ')}</p>
          <p className="text-sm text-stone-500">{cuando(destacada)}</p>
          {botones(destacada)}
        </div>
      )}
      {tocan.length > 1 && (
        <div className="border-t border-stone-100 p-3">
          <button type="button" disabled={guardando} onClick={() => marcar(tocan.map((g) => g.clave), true)} className="text-left text-sm font-semibold text-marca">
            ✓ Ya tiene puestas todas las de hasta ahora
          </button>
        </div>
      )}
      {error && <p role="alert" className={`mx-3 mb-3 ${avisoError}`}>{error}</p>}

      {abierto && (
        <div className="border-t border-stone-100 p-3">
          <ul className="flex flex-col gap-3">{grupos.filter((g) => g.estado !== 'puesta').map(fila)}</ul>
          {puestas > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-marca">✓ Ya puestas ({puestas})</summary>
              <ul className="mt-2 flex flex-col gap-3">{grupos.filter((g) => g.estado === 'puesta').map(fila)}</ul>
            </details>
          )}
          <p className="mt-4 text-sm text-stone-600">{calendario.gripe}</p>
          <p className="mt-2 text-xs text-stone-500">
            {calendario.aviso} Manda siempre su {palabras(pais).cartilla}. Fuente:{' '}
            <a href={calendario.enlace} target="_blank" rel="noopener noreferrer" className="underline">
              {calendario.fuente}
            </a>
            .
          </p>
        </div>
      )}
    </div>
  )
}

