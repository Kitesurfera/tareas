import { useEffect, useRef, useState, type FormEvent } from 'react'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto } from '../lib/fechas'
import { borrarFoto, enlacesDeFotos, prepararFoto, subirFoto } from '../lib/fotos'
import { buscarEnElLibro, estacionDe, infoEstacion, leerFichaGuardada, normalizar, textoRiego } from '../lib/libroBotanico'
import { FRECUENCIAS_CUIDADO, buscarFichaConIA } from '../lib/plantas'
import { reemplazar, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { UBICACIONES, type Planta } from '../lib/tipos'
import { useMiembros } from '../lib/useMiembros'
import { avisoError, botonPrincipal, campo, estiloChip } from './estilos'
import { ElegirFrecuencia, ElegirResponsable } from './FormularioCuidado'
import { FotoPlanta } from './FotoPlanta'

// Qué hacemos con la foto al guardar (como en la ficha de la mascota).
type CambioFoto = { tipo: 'igual' } | { tipo: 'nueva'; foto: Blob; vista: string } | { tipo: 'quitar' }

type Comun = {
  hogarId: string
  miUserId: string
}

// #/casa/plantas/nueva
export function PantallaNuevaPlanta(comun: Comun) {
  return <Formulario {...comun} />
}

// #/casa/plantas/<id>/editar
export function PantallaEditarPlanta({ id, ...comun }: Comun & { id: string }) {
  const [estado, setEstado] = useState<{ planta: Planta | null; foto?: string; error?: string } | null>(null)

  useEffect(() => {
    if (!supabase) return
    let vigente = true
    supabase
      .from('plantas')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (!vigente) return
        if (error) return setEstado({ planta: null, error: mensajeDeError(error) })
        const planta = data as Planta | null
        const foto = planta?.foto_ruta ? (await enlacesDeFotos([planta.foto_ruta]))[planta.foto_ruta] : undefined
        if (vigente) setEstado({ planta, foto })
      })
    return () => {
      vigente = false
    }
  }, [id])

  if (!estado) return <Aviso texto="Cargando…" />
  if (estado.error) return <Aviso texto={estado.error} />
  if (!estado.planta) return <Aviso texto="No encontramos esta planta en tu hogar." />
  return <Formulario planta={estado.planta} fotoActual={estado.foto} {...comun} />
}

function Aviso({ texto }: { texto: string }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md items-center justify-center px-5 text-center text-stone-500 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10">
      {texto}
    </main>
  )
}

function Formulario({ hogarId, miUserId, planta, fotoActual }: Comun & { planta?: Planta; fotoActual?: string }) {
  const { miembros } = useMiembros()
  const editando = Boolean(planta)
  const [nombre, setNombre] = useState(planta?.nombre ?? '')
  const [tipo, setTipo] = useState(planta?.tipo ?? '')
  const [ubicacion, setUbicacion] = useState(planta?.ubicacion ?? '')
  const [notas, setNotas] = useState(planta?.notas ?? '')
  const [cambioFoto, setCambioFoto] = useState<CambioFoto>({ tipo: 'igual' })
  const [preparandoFoto, setPreparandoFoto] = useState(false)
  const selectorFoto = useRef<HTMLInputElement>(null)
  // Solo al crear: apuntar ya el riego.
  const [conRiego, setConRiego] = useState(true)
  const [frecuenciaElegida, setFrecuencia] = useState<number | null>(null)
  const [ultimoRiego, setUltimoRiego] = useState(hoyComoTexto)
  const [responsable, setResponsable] = useState<string | null | undefined>(undefined)
  // Solo al crear una que la app no conoce: que la IA busque sus cuidados.
  const [conIA, setConIA] = useState(true)
  const [buscandoFicha, setBuscandoFicha] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const miMiembroId = miembros?.find((m) => m.user_id === miUserId)?.id ?? null
  const responsableElegido = responsable !== undefined ? responsable : miembros ? miMiembroId : undefined
  const volverA = planta ? `/casa/plantas/${planta.id}` : '/casa'

  // 📖 ¿Está en el libro? Entonces sabemos cada cuánto regarla en esta estación.
  const especie = buscarEnElLibro(tipo, nombre)
  // Sin mote, se llama como lo que es: «Ficus».
  const nombreFinal = (nombre.trim() || tipo.trim()).slice(0, 40)
  const queEs = (tipo.trim() || nombre.trim()).slice(0, 80)
  const estacion = infoEstacion(estacionDe(hoyComoTexto()))
  const riegoDelLibro = especie?.riego[estacion.valor]
  // Mientras no se toque, el riego es el del libro (o una semana).
  const frecuencia = frecuenciaElegida ?? riegoDelLibro ?? 7
  const opcionesRiego =
    riegoDelLibro && !FRECUENCIAS_CUIDADO.riego.includes(riegoDelLibro)
      ? [...FRECUENCIAS_CUIDADO.riego, riegoDelLibro].sort((a, b) => a - b)
      : FRECUENCIAS_CUIDADO.riego

  // Libera la vista previa de la foto cuando ya no se usa.
  const vistaPrevia = cambioFoto.tipo === 'nueva' ? cambioFoto.vista : null
  useEffect(() => {
    return () => {
      if (vistaPrevia) URL.revokeObjectURL(vistaPrevia)
    }
  }, [vistaPrevia])
  const fotoVisible = cambioFoto.tipo === 'nueva' ? cambioFoto.vista : cambioFoto.tipo === 'igual' ? fotoActual : undefined

  async function elegirFoto(archivo: File | undefined) {
    if (!archivo) return
    setError(null)
    setPreparandoFoto(true)
    try {
      const foto = await prepararFoto(archivo)
      setCambioFoto({ tipo: 'nueva', foto, vista: URL.createObjectURL(foto) })
    } catch {
      setError('No se ha podido leer esa foto. Prueba con otra.')
    } finally {
      setPreparandoFoto(false)
      if (selectorFoto.current) selectorFoto.current.value = ''
    }
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase) return
    if (!nombreFinal) return setError('Escribe qué planta es (o ponle un nombre).')
    if (!editando && conRiego) {
      if (!(Number.isInteger(frecuencia) && frecuencia >= 1 && frecuencia <= 3650)) {
        return setError('Elige cada cuántos días se riega (entre 1 y 3650).')
      }
      if (!ultimoRiego || ultimoRiego > hoyComoTexto()) return setError('El último riego no puede ser en el futuro.')
    }
    setGuardando(true)
    setError(null)

    // 1. Si hay foto nueva, la subimos primero.
    let rutaNueva: string | null | undefined // undefined = la foto no cambia
    try {
      if (cambioFoto.tipo === 'nueva') rutaNueva = await subirFoto(hogarId, cambioFoto.foto)
      if (cambioFoto.tipo === 'quitar') rutaNueva = null
    } catch (e) {
      setGuardando(false)
      return setError(mensajeDeError(e as Error))
    }

    // 2. Los datos. Si ha cambiado qué planta es, la ficha que buscó la IA
    //    ya no vale (era de otra planta).
    const guardada = leerFichaGuardada(planta?.ficha)
    const fichaVieja = guardada && normalizar(guardada.para) !== normalizar(tipo.trim() || nombre.trim())
    const datos = {
      nombre: nombreFinal,
      tipo: tipo.trim() || null,
      ubicacion: ubicacion.trim() || null,
      notas: notas.trim() || null,
      ...(rutaNueva !== undefined && { foto_ruta: rutaNueva }),
      ...(fichaVieja && { ficha: null }),
    }

    if (planta) {
      const { error } = await supabase.from('plantas').update(datos).eq('id', planta.id)
      if (error) {
        if (rutaNueva) await borrarFoto(rutaNueva)
        setGuardando(false)
        return setError(mensajeDeError(error))
      }
      // 3. Si la foto cambió, borramos la antigua.
      if (rutaNueva !== undefined && planta.foto_ruta) await borrarFoto(planta.foto_ruta)
      return volver(volverA)
    }

    const { data, error } = await supabase
      .from('plantas')
      .insert({ hogar_id: hogarId, ...datos })
      .select('id')
      .single()
    if (error || !data) {
      // No dejamos fotos sueltas en el almacén.
      if (rutaNueva) await borrarFoto(rutaNueva)
      setGuardando(false)
      return setError(mensajeDeError(error))
    }
    const plantaId = (data as { id: string }).id
    // La que no conocemos: la IA busca sus cuidados (si falla, se puede pedir
    // luego desde su ficha). Con ellos sabemos cada cuánto regarla ahora.
    let riegoFinal = frecuencia
    if (!especie && conIA && queEs.length >= 3) {
      setBuscandoFicha(true)
      const { ficha } = await buscarFichaConIA(plantaId, queEs)
      setBuscandoFicha(false)
      if (ficha && frecuenciaElegida === null) riegoFinal = ficha.riego[estacion.valor]
    }
    if (conRiego) {
      const { error: errorRiego } = await supabase.from('cuidados').insert({
        hogar_id: hogarId,
        planta_id: plantaId,
        tipo: 'riego',
        fecha_ultima: ultimoRiego,
        frecuencia_dias: riegoFinal,
        responsable_id: responsableElegido ?? null,
      })
      if (errorRiego) {
        // La planta ya está creada: vamos a su ficha y desde ahí se puede añadir el riego.
        setGuardando(false)
        return reemplazar(`/casa/plantas/${plantaId}`)
      }
    }
    reemplazar(`/casa/plantas/${plantaId}`)
  }

  async function borrar() {
    if (!supabase || !planta) return
    if (!window.confirm(`¿Borrar «${planta.nombre}»? También se borrarán sus cuidados y sus tareas. No se puede deshacer.`)) return
    setGuardando(true)
    const { error } = await supabase.from('plantas').delete().eq('id', planta.id)
    if (error) {
      setGuardando(false)
      return setError(mensajeDeError(error))
    }
    if (planta.foto_ruta) await borrarFoto(planta.foto_ruta)
    reemplazar('/casa')
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-6 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver(volverA)} className="self-start text-sm font-medium text-marca">
        ← Cancelar
      </button>
      <h1 className="text-2xl font-extrabold text-marca">{editando ? 'Editar planta' : 'Nueva planta'}</h1>

      <form onSubmit={guardar} className="tarjeta flex flex-col gap-5">
        {/* Foto: la vuestra o, si no, la de su especie */}
        <div className="flex items-center gap-4">
          <div className="w-28 shrink-0">
            <FotoPlanta planta={{ nombre: nombreFinal || 'Planta', tipo: tipo || null, ficha: planta?.ficha }} enlace={fotoVisible} tamano="grande" />
          </div>
          <div className="flex flex-col items-start gap-2">
            <input
              ref={selectorFoto}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => elegirFoto(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => selectorFoto.current?.click()}
              disabled={preparandoFoto}
              className="rounded-full bg-marca-suave/70 px-4 py-2 text-sm font-semibold text-marca ring-1 ring-marca/15"
            >
              {preparandoFoto ? 'Preparando…' : fotoVisible ? '📷 Cambiar foto' : '📷 Poner una foto vuestra'}
            </button>
            {fotoVisible && (
              <button
                type="button"
                onClick={() => setCambioFoto(fotoActual ? { tipo: 'quitar' } : { tipo: 'igual' })}
                className="px-1 text-sm text-stone-500"
              >
                Quitar foto
              </button>
            )}
            {!fotoVisible && <p className="text-xs text-stone-500">Si no, sale la de su especie (o un dibujo).</p>}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">¿Qué planta es?</span>
          <input
            className={campo}
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            placeholder="Ficus, potos, cactus…"
            maxLength={60}
          />
        </label>
        {especie ? (
          <p className="-mt-3 rounded-xl bg-plantas px-3 py-2 text-sm text-plantas-tinta">
            🌿 Sabemos cómo cuidarla: <strong>{especie.comun}</strong> <em className="font-serif">({especie.cientifico})</em>.
          </p>
        ) : editando ? (
          queEs && <p className="-mt-3 text-xs text-stone-500">Aún no la conocemos: en su ficha podréis buscar sus cuidados con la IA.</p>
        ) : (
          queEs.length >= 3 && (
            <label className="-mt-3 flex items-start gap-3 rounded-xl bg-stone-50 px-3 py-2 text-sm text-stone-700">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-marca" checked={conIA} onChange={(e) => setConIA(e.target.checked)} />
              <span>✨ No la tenemos en el libro: que la IA busque sus cuidados al guardar. Solo se le manda «{queEs}».</span>
            </label>
          )
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">
            ¿Cómo la llamáis? <span className="font-normal text-stone-400">(opcional)</span>
          </span>
          <input
            className={campo}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={tipo.trim() || 'El ficus grande'}
            maxLength={40}
          />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium text-stone-700">
            ¿Dónde está? <span className="font-normal text-stone-400">(opcional)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {UBICACIONES.map((sitio) => (
              <button
                key={sitio}
                type="button"
                aria-pressed={ubicacion === sitio}
                onClick={() => setUbicacion(ubicacion === sitio ? '' : sitio)}
                className={estiloChip(ubicacion === sitio)}
              >
                {sitio}
              </button>
            ))}
          </div>
          <input
            className={campo}
            value={ubicacion}
            onChange={(e) => setUbicacion(e.target.value)}
            placeholder="U otro sitio: «Ventana de la cocina»"
            maxLength={40}
            aria-label="Dónde está"
          />
        </fieldset>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-stone-700">
            Notas <span className="font-normal text-stone-400">(opcional)</span>
          </span>
          <textarea
            className={`${campo} min-h-20`}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            maxLength={2000}
            placeholder="Luz indirecta, no le gusta el frío…"
          />
        </label>

        {!editando && (
          <fieldset className="flex flex-col gap-3 rounded-xl bg-stone-50 p-4">
            <legend className="sr-only">Riego</legend>
            <label className="flex items-center gap-3 font-medium">
              <input
                type="checkbox"
                className="h-5 w-5 accent-marca"
                checked={conRiego}
                onChange={(e) => setConRiego(e.target.checked)}
              />
              💧 Apuntar ya el riego
            </label>
            {conRiego && (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-stone-700">¿Cada cuánto se riega?</span>
                  <ElegirFrecuencia key={riegoDelLibro ?? 0} opciones={opcionesRiego} frecuencia={frecuencia} onCambio={setFrecuencia} />
                  {especie && riegoDelLibro && (
                    <span className="text-xs text-stone-500">
                      🌿 En {estacion.texto.toLowerCase()}, {especie.comun.toLowerCase()}: {textoRiego(riegoDelLibro)}, más o menos. Al cambiar
                      de estación, su ficha os avisará.
                    </span>
                  )}
                  {!especie && conIA && queEs.length >= 3 && frecuenciaElegida === null && (
                    <span className="text-xs text-stone-500">✨ Si no eliges nada, pondremos la que diga la IA para esta estación.</span>
                  )}
                </div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-stone-700">¿Cuándo se regó por última vez?</span>
                  <input
                    type="date"
                    className={campo}
                    value={ultimoRiego}
                    max={hoyComoTexto()}
                    onChange={(e) => setUltimoRiego(e.target.value)}
                    required
                  />
                </label>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-stone-700">¿Quién la riega?</span>
                  {miembros && (
                    <ElegirResponsable
                      miembros={miembros}
                      miUserId={miUserId}
                      elegido={responsableElegido}
                      onCambio={setResponsable}
                    />
                  )}
                </div>
                <p className="text-xs text-stone-500">El abono, el trasplante y lo demás se añaden luego desde su ficha.</p>
              </>
            )}
          </fieldset>
        )}

        {error && <p role="alert" className={avisoError}>{error}</p>}

        <button type="submit" disabled={guardando || preparandoFoto || !nombreFinal} className={botonPrincipal}>
          {buscandoFicha ? '✨ Buscando sus cuidados…' : guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Añadir planta'}
        </button>
      </form>

      {editando && (
        <button
          type="button"
          onClick={borrar}
          disabled={guardando}
          className="self-center px-4 py-2 text-sm font-medium text-red-700"
        >
          Borrar planta
        </button>
      )}
    </main>
  )
}
