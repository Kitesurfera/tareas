import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const ALMACEN = 'mascotas'
const LADO_MAXIMO = 1024

// Reduce la foto antes de subirla: las del móvil pesan varios MB.
// Además, al redibujarla se pierden los datos ocultos de la foto (EXIF),
// como el lugar GPS donde se hizo, que podría revelar dónde vivís.
// (Para leer la cartilla se usa un tamaño mayor, para que se lea la letra.)
export async function prepararFoto(archivo: File, ladoMaximo = LADO_MAXIMO, calidad = 0.85): Promise<Blob> {
  const imagen = await createImageBitmap(archivo)
  const escala = Math.min(1, ladoMaximo / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  lienzo.getContext('2d')?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  imagen.close()
  return new Promise((resolver, fallar) =>
    lienzo.toBlob(
      (blob) => (blob ? resolver(blob) : fallar(new Error('No se pudo preparar la foto'))),
      'image/jpeg',
      calidad,
    ),
  )
}

// Sube la foto a la carpeta del hogar y devuelve su ruta.
export async function subirFoto(hogarId: string, foto: Blob): Promise<string> {
  if (!supabase) throw new Error('Sin conexión con Supabase')
  const ruta = `${hogarId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from(ALMACEN)
    .upload(ruta, foto, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return ruta
}

// La foto que manda quien ayuda con su nota: va a la carpeta de SU acceso
// (es la única en la que la base de datos le deja subir).
async function subirFotoDeNota(hogarId: string, accesoId: string, foto: Blob): Promise<string> {
  if (!supabase) throw new Error('Sin conexión con Supabase')
  const ruta = `${hogarId}/encargos/${accesoId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from(ALMACEN)
    .upload(ruta, foto, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return ruta
}

export type FotoElegida = { foto: Blob; vista: string }

// Sube la foto (si hay) y devuelve su ruta, o un mensaje si no se ha podido.
export async function mandarFoto(
  encargo: { id: string; hogar_id: string },
  elegida: FotoElegida | null,
): Promise<{ ruta: string | null; error: string | null }> {
  if (!elegida) return { ruta: null, error: null }
  try {
    return { ruta: await subirFotoDeNota(encargo.hogar_id, encargo.id, elegida.foto), error: null }
  } catch {
    return { ruta: null, error: 'No se ha podido mandar la foto. Comprueba tu conexión o manda la nota sin ella.' }
  }
}

// Al borrar el hogar entero: todas sus fotos, también las de las notas de
// quien ayudó (cada acceso tiene su carpeta dentro de «encargos»).
export async function vaciarFotosDelHogar(hogarId: string): Promise<void> {
  if (!supabase) return
  const almacen = supabase.storage.from(ALMACEN)
  const nombres = async (carpeta: string) =>
    ((await almacen.list(carpeta, { limit: 1000 })).data ?? []).map((archivo) => archivo.name)
  const rutas = (await nombres(hogarId)).filter((n) => n.endsWith('.jpg')).map((n) => `${hogarId}/${n}`)
  for (const acceso of await nombres(`${hogarId}/encargos`)) {
    const carpeta = `${hogarId}/encargos/${acceso}`
    rutas.push(...(await nombres(carpeta)).map((n) => `${carpeta}/${n}`))
  }
  if (rutas.length > 0) await almacen.remove(rutas)
}

export async function borrarFoto(ruta: string): Promise<void> {
  await supabase?.storage.from(ALMACEN).remove([ruta])
}

// El almacén es privado: pedimos enlaces que caducan en 1 hora.
export async function enlacesDeFotos(rutas: string[]): Promise<Record<string, string>> {
  if (!supabase || rutas.length === 0) return {}
  const { data } = await supabase.storage.from(ALMACEN).createSignedUrls(rutas, 3600)
  const enlaces: Record<string, string> = {}
  for (const fila of data ?? []) {
    if (fila.path && fila.signedUrl) enlaces[fila.path] = fila.signedUrl
  }
  return enlaces
}

// Los enlaces de unas fotos, en una pantalla (se piden otra vez si cambian).
export function useEnlacesDeFotos(rutas: (string | null | undefined)[]): Record<string, string> {
  const [enlaces, setEnlaces] = useState<Record<string, string>>({})
  const clave = [...new Set(rutas.filter(Boolean))].sort().join('|')
  useEffect(() => {
    if (!clave) return
    let vigente = true
    void enlacesDeFotos(clave.split('|')).then((nuevos) => {
      if (vigente) setEnlaces(nuevos)
    })
    return () => {
      vigente = false
    }
  }, [clave])
  return enlaces
}
