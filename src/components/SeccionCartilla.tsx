import { useEffect, useRef, useState } from 'react'
import { cartillaDe, guardarPdfDeCartilla, type CartillaGuardada } from '../lib/cartillaGuardada'
import { enlacesTemporales, tamanoLegible } from '../lib/documentos'
import { ir } from '../lib/ruta'
import { avisoError, botonSecundario } from './estilos'
import { TituloSeccion } from './Piezas'

// Los enlaces a los archivos caducan en 5 minutos: los renovamos cada 4.
const RENOVAR_ENLACES_MS = 4 * 60 * 1000

// En la ficha de la mascota: el PDF de su cartilla, para tenerlo a mano.
export function SeccionCartilla({ hogarId, mascota }: { hogarId: string; mascota: { id: string; nombre: string } }) {
  const [cartilla, setCartilla] = useState<CartillaGuardada | null | undefined>(undefined)
  const [enlaces, setEnlaces] = useState<Record<string, string>>({})
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const selector = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vigente = true
    cartillaDe(mascota.id)
      .then((c) => vigente && setCartilla(c))
      .catch((e: unknown) => vigente && setError(e instanceof Error ? e.message : 'No se ha podido cargar la cartilla.'))
    return () => {
      vigente = false
    }
  }, [mascota.id, recarga])

  const archivos = cartilla?.archivos ?? []
  const rutas = archivos.map((a) => a.ruta).join('|')
  useEffect(() => {
    if (!rutas) return
    let vigente = true
    const pedir = () =>
      enlacesTemporales(rutas.split('|')).then((nuevos) => {
        if (vigente) setEnlaces(nuevos)
      })
    void pedir()
    const reloj = window.setInterval(pedir, RENOVAR_ENLACES_MS)
    return () => {
      vigente = false
      window.clearInterval(reloj)
    }
  }, [rutas])

  async function guardar(archivo: File | undefined) {
    if (!archivo) return
    setSubiendo(true)
    setError(null)
    try {
      await guardarPdfDeCartilla(hogarId, mascota, archivo)
      setRecarga((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido guardar el PDF.')
    }
    setSubiendo(false)
  }

  return (
    <section className="tarjeta flex flex-col gap-3">
      <TituloSeccion dibujo="🛂" titulo="Cartilla" subtitulo="Su PDF, siempre a mano" color="vencimientos" />
      {archivos.length > 0 && (
        <ul className="flex flex-col gap-2">
          {archivos.map((a) => {
            const enlace = enlaces[a.ruta]
            return (
              <li key={a.id}>
                <a
                  href={enlace}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!enlace}
                  onClick={(e) => {
                    if (!enlace) e.preventDefault()
                  }}
                  className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-900/5 transition hover:ring-marca/40"
                >
                  <span aria-hidden="true" className="text-3xl">{a.tipo_mime === 'application/pdf' ? '📄' : '🖼️'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.nombre ?? 'Cartilla'}</span>
                    <span className="text-xs text-stone-500">{tamanoLegible(a.tamano)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-marca">Abrir</span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p role="alert" className={avisoError}>{error}</p>}
      <input
        ref={selector}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Elegir el PDF de la cartilla"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          void guardar(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {cartilla !== undefined && (
        <button type="button" onClick={() => selector.current?.click()} disabled={subiendo} className={botonSecundario}>
          {subiendo ? 'Guardando…' : archivos.length > 0 ? '+ Añadir otro PDF' : '📄 Guardar el PDF'}
        </button>
      )}
      {cartilla && (
        <button type="button" onClick={() => ir(`/documentos/${cartilla.documentoId}/editar`)} className="self-center text-sm font-medium text-stone-600">
          Cambiar o borrar
        </button>
      )}
    </section>
  )
}
