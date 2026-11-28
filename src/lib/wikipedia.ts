import { useEffect, useState } from 'react'
import { conocerPlanta } from './libroBotanico'
import type { Planta } from './tipos'

// La foto y la descripción de una planta, de la Wikipedia en español (es
// gratis y no necesita clave). Solo se manda el nombre de la planta
// («Epipremnum aureum»), nunca nada del hogar. Lo que contesta se guarda en
// el móvil un mes, para no pedirlo cada vez.
// Las fotos son de Wikimedia Commons (libres, con su autoría en la página).

export type DeWikipedia = {
  titulo: string
  extracto: string
  // Foto pequeña (para las listas) y mediana (para la cabecera de la ficha).
  imagen: string | null
  imagenGrande: string | null
  enlace: string
  // La página de la foto en Wikimedia Commons (con quién la hizo y su licencia).
  creditoFoto: string | null
}

const CLAVE = 'wikipedia:v1:'
const DIA = 86_400_000
const DURA_SI_HAY = 30 * DIA
const DURA_SI_NO_HAY = 3 * DIA

// Solo fotos de Wikimedia (son las que deja cargar la web: vercel.json).
const esFotoDeWikimedia = (url: unknown): url is string =>
  typeof url === 'string' && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url)

// Palabras que dicen que la página es de una planta (y no de un pueblo, una
// canción o un animal: «Paca» es un roedor). Primero se mira la descripción
// corta («especie de planta»); si no tiene, la primera frase.
const DE_PLANTAS = /plant|vegetal|arbust|[aá]rbol|hierba|herb[aá]ce|helech|cact|suculent|trepador|enredadera|bot[aá]nic|angiosperm/i

type Guardado = { cuando: number; datos: DeWikipedia | null }

function leerGuardado(titulo: string): Guardado | undefined {
  try {
    const crudo = localStorage.getItem(CLAVE + titulo)
    if (!crudo) return undefined
    const guardado = JSON.parse(crudo) as Guardado
    const dura = guardado.datos ? DURA_SI_HAY : DURA_SI_NO_HAY
    return Date.now() - guardado.cuando < dura ? guardado : undefined
  } catch {
    return undefined
  }
}

function guardar(titulo: string, datos: DeWikipedia | null) {
  try {
    localStorage.setItem(CLAVE + titulo, JSON.stringify({ cuando: Date.now(), datos }))
  } catch {
    // Sin sitio o en modo privado: da igual, se pedirá otra vez.
  }
}

// Recorta la descripción a unas frases.
function recortar(texto: string, maximo = 520): string {
  if (texto.length <= maximo) return texto
  const corte = texto.lastIndexOf('. ', maximo)
  return corte > 150 ? texto.slice(0, corte + 1) : `${texto.slice(0, maximo).trimEnd()}…`
}

type Resumen = {
  type?: string
  title?: string
  description?: string
  extract?: string
  thumbnail?: { source?: string; width?: number }
  originalimage?: { source?: string; width?: number }
  content_urls?: { mobile?: { page?: string }; desktop?: { page?: string } }
}

export function leerResumen(j: Resumen, soloPlantas: boolean): DeWikipedia | null {
  if (j.type !== 'standard' || !j.title) return null
  if (soloPlantas && !DE_PLANTAS.test(j.description?.trim() || (j.extract ?? '').split('. ')[0])) return null
  const pequena = esFotoDeWikimedia(j.thumbnail?.source) ? j.thumbnail.source : null
  // La mediana: 500 px si la original es más grande (es uno de los tamaños que da Wikimedia).
  let grande = pequena
  if (pequena && (j.originalimage?.width ?? 0) > 500) grande = pequena.replace(/\/\d+px-/, '/500px-')
  else if (esFotoDeWikimedia(j.originalimage?.source)) grande = j.originalimage.source
  const enlace = j.content_urls?.mobile?.page ?? j.content_urls?.desktop?.page ?? ''
  // «…/commons/thumb/d/d0/Epipremnum_aureum3.jpg/330px-…» → «File:Epipremnum_aureum3.jpg»
  const fichero = pequena?.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/)?.[1]
  return {
    titulo: j.title,
    extracto: recortar((j.extract ?? '').trim()),
    imagen: pequena,
    imagenGrande: grande,
    enlace: enlace.startsWith('https://es.') ? enlace : `https://es.wikipedia.org/wiki/${encodeURIComponent(j.title.replace(/ /g, '_'))}`,
    creditoFoto: fichero ? `https://commons.wikimedia.org/wiki/File:${fichero}` : null,
  }
}

const enCamino = new Map<string, Promise<DeWikipedia | null>>()

// Pide el resumen de una página. Si falla la conexión, devuelve null sin
// guardarlo (se volverá a intentar).
export function leerDeLaWikipedia(titulo: string, soloPlantas = false): Promise<DeWikipedia | null> {
  const clave = `${soloPlantas ? 'p:' : ''}${titulo.trim()}`
  const guardado = leerGuardado(clave)
  if (guardado) return Promise.resolve(guardado.datos)
  const yaVa = enCamino.get(clave)
  if (yaVa) return yaVa
  const promesa = fetch(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titulo.trim().replace(/ /g, '_'))}`)
    .then(async (respuesta) => {
      if (respuesta.status === 404) {
        guardar(clave, null)
        return null
      }
      if (!respuesta.ok) return null
      const datos = leerResumen((await respuesta.json()) as Resumen, soloPlantas)
      guardar(clave, datos)
      return datos
    })
    .catch(() => null)
    .finally(() => enCamino.delete(clave))
  enCamino.set(clave, promesa)
  return promesa
}

// En una pantalla: undefined mientras carga; null si no hay página.
export function useWikipedia(titulo: string | null | undefined, soloPlantas = false): DeWikipedia | null | undefined {
  const [estado, setEstado] = useState<{ titulo: string; datos: DeWikipedia | null } | null>(null)
  useEffect(() => {
    if (!titulo?.trim()) return
    let vigente = true
    void leerDeLaWikipedia(titulo, soloPlantas).then((datos) => {
      if (vigente) setEstado({ titulo, datos })
    })
    return () => {
      vigente = false
    }
  }, [titulo, soloPlantas])
  if (!titulo?.trim()) return null
  return estado?.titulo === titulo ? estado.datos : undefined
}

// La página de la Wikipedia de una planta: la de su especie en el libro, la
// que dijo la IA o, si no, la de su tipo o su nombre (solo si es de una planta).
export function usePaginaDePlanta(planta: Pick<Planta, 'nombre' | 'tipo' | 'ficha'>) {
  const conocida = conocerPlanta(planta)
  const titulo = conocida?.especie?.wiki ?? (conocida?.ficha.cientifico || null)
  const exacta = useWikipedia(titulo)
  const porNombre = useWikipedia(titulo ? null : (planta.tipo?.trim() || planta.nombre.trim()), true)
  return titulo ? exacta : porNombre
}
