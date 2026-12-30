import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { mensajeDeError } from '../lib/errores'
import { hoyComoTexto, sumarMeses } from '../lib/fechas'
import { borrarFoto, prepararFoto, subirFoto, useEnlacesDeFotos } from '../lib/fotos'
import { avisarHijosCambiados, edadDeHijo, useHijos, type Hijo } from '../lib/hijos'
import { reemplazar, volver } from '../lib/ruta'
import { supabase } from '../lib/supabase'
import { avisoError, botonPrincipal, campo } from './estilos'
import { FotoHijo } from './FotoHijo'

// #/hijos/nuevo y #/hijos/<id>/editar
export function FormularioHijo({ hogarId, id }: { hogarId: string; id?: string }) {
  const { hijos, error } = useHijos()
  const hijo = hijos?.find((h) => h.id === id)
  const fotos = useEnlacesDeFotos([hijo?.foto_ruta])
  if (!id) return <Formulario hogarId={hogarId} />
  if (error) return <Aviso>{error}</Aviso>
  if (!hijos) return <Aviso>Cargando…</Aviso>
  if (!hijo) return <Aviso>No encontramos esta ficha en tu hogar.</Aviso>
  return <Formulario hogarId={hogarId} hijo={hijo} fotoActual={hijo.foto_ruta ? fotos[hijo.foto_ruta] : undefined} />
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md items-center justify-center px-5 text-center text-stone-500 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10">
      {children}
    </main>
  )
}

type CambioFoto = { tipo: 'igual' } | { tipo: 'nueva'; foto: Blob; vista: string } | { tipo: 'quitar' }

function Formulario({ hogarId, hijo, fotoActual }: { hogarId: string; hijo?: Hijo; fotoActual?: string }) {
  const [nombre, setNombre] = useState(hijo?.nombre ?? '')
  const [nacimiento, setNacimiento] = useState(hijo?.fecha_nacimiento ?? '')
  const [alergias, setAlergias] = useState(hijo?.alergias ?? '')
  const [pediatra, setPediatra] = useState(hijo?.pediatra ?? '')
  const [telefono, setTelefono] = useState(hijo?.pediatra_telefono ?? '')
  const [notas, setNotas] = useState(hijo?.notas ?? '')
  const [cambioFoto, setCambioFoto] = useState<CambioFoto>({ tipo: 'igual' })
  const [preparandoFoto, setPreparandoFoto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const selectorFoto = useRef<HTMLInputElement>(null)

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
    if (!supabase || !nombre.trim() || !nacimiento) return
    setGuardando(true)
    setError(null)
    // La foto se sube primero; undefined = no cambia.
    let rutaNueva: string | null | undefined
    try {
      if (cambioFoto.tipo === 'nueva') rutaNueva = await subirFoto(hogarId, cambioFoto.foto)
      if (cambioFoto.tipo === 'quitar') rutaNueva = null
    } catch (e) {
      setError(mensajeDeError(e as Error))
      setGuardando(false)
      return
    }
    const datos = {
      nombre: nombre.trim(),
      fecha_nacimiento: nacimiento,
      alergias: alergias.trim() || null,
      pediatra: pediatra.trim() || null,
      pediatra_telefono: telefono.trim() || null,
      notas: notas.trim() || null,
      ...(rutaNueva !== undefined && { foto_ruta: rutaNueva }),
    }
    const { data, error } = hijo
      ? await supabase.from('hijos').update(datos).eq('id', hijo.id).select('id').single()
      : await supabase.from('hijos').insert({ hogar_id: hogarId, ...datos }).select('id').single()
    if (error || !data) {
      if (rutaNueva) await borrarFoto(rutaNueva)
      setError(mensajeDeError(error))
      setGuardando(false)
      return
    }
    if (rutaNueva !== undefined && hijo?.foto_ruta) await borrarFoto(hijo.foto_ruta)
    avisarHijosCambiados()
    if (hijo) volver(`/hijos/${hijo.id}`)
    else reemplazar(`/hijos/${(data as { id: string }).id}`)
  }

  async function borrar() {
    if (!supabase || !hijo) return
    if (!window.confirm(`¿Borrar la ficha de ${hijo.nombre}? Se borran también sus tareas, sus medidas y su cumpleaños en el calendario. Sus documentos se quedan. No se puede deshacer.`)) return
    setGuardando(true)
    const { error } = await supabase.from('hijos').delete().eq('id', hijo.id)
    if (error) {
      setError(mensajeDeError(error))
      setGuardando(false)
      return
    }
    if (hijo.foto_ruta) await borrarFoto(hijo.foto_ruta)
    avisarHijosCambiados()
    reemplazar('/casa')
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col gap-6 px-5 py-8 md:max-w-2xl md:px-6 lg:max-w-xl lg:px-10 lg:py-10">
      <button type="button" onClick={() => volver(hijo ? `/hijos/${hijo.id}` : '/casa')} className="self-start text-sm font-medium text-marca">
        ← Cancelar
      </button>
      <h1 className="text-2xl font-extrabold text-coral-tinta">{hijo ? `Editar la ficha de ${hijo.nombre}` : 'Añadir hijo o hija'}</h1>

      <form onSubmit={guardar} className="tarjeta flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <FotoHijo hijo={{ nombre: nombre || 'tu peque', fecha_nacimiento: nacimiento }} enlace={fotoVisible} tamano="grande" />
          <div className="flex flex-col items-start gap-2">
            <input ref={selectorFoto} type="file" accept="image/*" className="hidden" aria-label="Elegir foto" onChange={(e) => elegirFoto(e.target.files?.[0])} />
            <button type="button" onClick={() => selectorFoto.current?.click()} disabled={preparandoFoto} className="rounded-full bg-marca-suave/70 px-4 py-2 text-sm font-semibold text-marca ring-1 ring-marca/15">
              {preparandoFoto ? 'Preparando…' : fotoVisible ? 'Cambiar foto' : 'Añadir foto'}
            </button>
            {fotoVisible && (
              <button type="button" onClick={() => setCambioFoto(fotoActual ? { tipo: 'quitar' } : { tipo: 'igual' })} className="px-1 text-sm text-stone-500">
                Quitar foto
              </button>
            )}
          </div>
        </div>

        <Campo texto="Nombre">
          <input className={campo} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} required autoComplete="off" />
        </Campo>
        <Campo
          texto="Fecha de nacimiento"
          ayuda={nacimiento ? `${edadDeHijo(nacimiento)}. Según la edad salen unas herramientas u otras.` : 'Según la edad salen unas herramientas u otras. Si está en camino, la fecha prevista.'}
        >
          <input type="date" className={campo} value={nacimiento} onChange={(e) => setNacimiento(e.target.value)} min="1980-01-01" max={sumarMeses(hoyComoTexto(), 10)} required />
        </Campo>
        <Campo texto="Alergias e intolerancias" opcional>
          <input className={campo} value={alergias} onChange={(e) => setAlergias(e.target.value)} maxLength={500} placeholder="Por ejemplo: frutos secos" />
        </Campo>
        <Campo texto="Pediatra" opcional>
          <input className={campo} value={pediatra} onChange={(e) => setPediatra(e.target.value)} maxLength={120} placeholder="Nombre o centro de salud" autoComplete="off" />
        </Campo>
        <Campo texto="Teléfono del pediatra" opcional>
          <input className={campo} type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} maxLength={30} autoComplete="off" />
        </Campo>
        <Campo texto="Notas" opcional>
          <textarea className={`${campo} min-h-24`} value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={2000} placeholder="Grupo sanguíneo, número de afiliación, su peluche para dormir…" />
        </Campo>

        {error && <p role="alert" className={avisoError}>{error}</p>}
        <button type="submit" disabled={guardando || preparandoFoto} className={botonPrincipal}>
          {guardando ? 'Guardando…' : hijo ? 'Guardar cambios' : 'Añadir'}
        </button>
      </form>

      {hijo && (
        <button type="button" onClick={borrar} disabled={guardando} className="self-center px-4 py-2 text-sm font-medium text-red-700">
          Borrar ficha
        </button>
      )}
    </main>
  )
}

function Campo({ texto, opcional, ayuda, children }: { texto: string; opcional?: boolean; ayuda?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-stone-700">
        {texto} {opcional && <span className="font-normal text-stone-400">(opcional)</span>}
      </span>
      {children}
      {ayuda && <span className="text-xs text-stone-500">{ayuda}</span>}
    </label>
  )
}
