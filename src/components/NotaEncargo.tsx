import { useEffect, useRef, useState, type FormEvent } from 'react'
import { avisarDeMiNota } from '../lib/accesos'
import { mensajeDeError } from '../lib/errores'
import { mandarFoto, prepararFoto, type FotoElegida } from '../lib/fotos'
import { supabase } from '../lib/supabase'
import { avisoError, campo } from './estilos'

// 📷 Elegir (o hacer) una foto para la nota, con su vista previa.
export function ElegirFoto({ elegida, onCambio }: { elegida: FotoElegida | null; onCambio: (foto: FotoElegida | null) => void }) {
  const selector = useRef<HTMLInputElement>(null)
  const [preparando, setPreparando] = useState(false)
  const [error, setError] = useState(false)
  const vista = elegida?.vista
  // Libera la vista previa cuando ya no se usa.
  useEffect(() => () => {
    if (vista) URL.revokeObjectURL(vista)
  }, [vista])

  async function elegir(archivo: File | undefined) {
    if (!archivo) return
    setError(false)
    setPreparando(true)
    try {
      // Más pequeña y sin los datos ocultos (como el lugar donde se hizo).
      const foto = await prepararFoto(archivo)
      onCambio({ foto, vista: URL.createObjectURL(foto) })
    } catch {
      setError(true)
    } finally {
      setPreparando(false)
      if (selector.current) selector.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={selector} type="file" accept="image/*" className="hidden" aria-label="Foto para la nota" onChange={(e) => void elegir(e.target.files?.[0])} />
      {elegida ? (
        <div className="flex items-center gap-3">
          <img src={elegida.vista} alt="La foto que vas a mandar" className="h-20 w-20 rounded-xl object-cover" />
          <button type="button" onClick={() => onCambio(null)} className="min-h-11 px-2 text-sm font-medium text-red-700">
            Quitar foto
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={preparando}
          onClick={() => selector.current?.click()}
          className="min-h-11 self-start rounded-full bg-white px-4 text-sm font-semibold text-marca ring-1 ring-marca/25 disabled:opacity-60"
        >
          {preparando ? 'Preparando…' : '📷 Añadir una foto'}
        </button>
      )}
      {error && <p role="alert" className={avisoError}>No se ha podido leer esa foto. Prueba con otra.</p>}
    </div>
  )
}

// Una nota para la casa, sin marcar nada. «sobre»: de qué planta o mascota.
export function NotaSuelta({
  encargo,
  sobre,
  soloMirar,
}: {
  encargo: { id: string; hogar_id: string }
  sobre?: string
  soloMirar?: boolean
}) {
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState<FotoElegida | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null)
  const id = `nota-${encargo.id}`

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!supabase || soloMirar || (!texto.trim() && !foto)) return
    setEnviando(true)
    setEstado(null)
    const subida = await mandarFoto(encargo, foto)
    if (subida.error) {
      setEnviando(false)
      return setEstado({ ok: false, texto: subida.error })
    }
    const cuerpo = sobre ? `${sobre}: ${texto.trim() || '📷 Foto'}` : texto.trim()
    const { error } = await supabase.rpc('nota_para_el_hogar', { acceso_id: encargo.id, texto: cuerpo, foto: subida.ruta })
    setEnviando(false)
    if (error) return setEstado({ ok: false, texto: mensajeDeError(error) })
    void avisarDeMiNota()
    setTexto('')
    setFoto(null)
    setEstado({ ok: true, texto: '✅ Enviada. La verán en la app.' })
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <label className="text-lg leading-tight font-bold" htmlFor={id}>
        📝 {sobre ? `¿Algo que contar de ${sobre}?` : 'Dejar una nota para la casa'}
      </label>
      <textarea
        id={id}
        className={campo}
        rows={2}
        maxLength={sobre ? 440 : 500}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          setEstado(null)
        }}
        placeholder={sobre ? '¿Esta hoja amarilla es normal?' : 'Ha llegado un paquete, lo he dejado en la entrada.'}
      />
      <ElegirFoto elegida={foto} onCambio={setFoto} />
      {estado && (
        <p role={estado.ok ? 'status' : 'alert'} className={estado.ok ? 'font-medium text-marca' : avisoError}>
          {estado.texto}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando || soloMirar || (!texto.trim() && !foto)}
        className="min-h-11 self-start rounded-full bg-marca-suave/70 px-5 font-semibold text-marca ring-1 ring-marca/15 disabled:opacity-40"
      >
        {enviando ? 'Enviando…' : 'Enviar nota'}
      </button>
    </form>
  )
}
