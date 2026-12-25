import { esPdf, MAX_ARCHIVOS, MAX_BYTES, subirArchivo, type ArchivoDocumento } from './documentos'
import { mensajeDeError } from './errores'
import { supabase } from './supabase'

// El PDF de la cartilla se guarda como un documento del hogar («Cartilla de
// Luna») enlazado con la mascota, en el almacén privado de los documentos.

export type CartillaGuardada = { documentoId: string; archivos: ArchivoDocumento[] }

function mensaje(error: { code?: string; message: string }): string {
  return error.code === '42703' || error.code === 'PGRST204'
    ? 'Falta ejecutar en Supabase el SQL de la cartilla (20261225110000_cartilla_guardada.sql).'
    : mensajeDeError(error)
}

// null = aún no hay ninguna guardada.
export async function cartillaDe(mascotaId: string): Promise<CartillaGuardada | null> {
  if (!supabase) throw new Error('Sin conexión.')
  const documentos = await supabase.from('documentos').select('id').eq('mascota_id', mascotaId).order('creado_en').limit(1)
  if (documentos.error) throw new Error(mensaje(documentos.error))
  const documentoId = (documentos.data as { id: string }[])[0]?.id
  if (!documentoId) return null
  const archivos = await supabase.from('documento_archivos').select('*').eq('documento_id', documentoId).order('orden')
  if (archivos.error) throw new Error(mensaje(archivos.error))
  return { documentoId, archivos: archivos.data as ArchivoDocumento[] }
}

export const cabeGuardado = (archivo: File) => archivo.size <= MAX_BYTES

// Guarda un PDF en la cartilla de la mascota (si ya estaba, no lo repite).
export async function guardarPdfDeCartilla(hogarId: string, mascota: { id: string; nombre: string }, archivo: File): Promise<void> {
  if (!supabase) throw new Error('Sin conexión.')
  if (!esPdf(archivo)) throw new Error('Elige un archivo PDF.')
  if (!cabeGuardado(archivo)) throw new Error('El PDF pesa más de 10 MB: no se puede guardar.')
  const guardada = await cartillaDe(mascota.id)
  const archivos = guardada?.archivos ?? []
  if (archivos.some((a) => a.nombre === archivo.name.slice(0, 120) && a.tamano === archivo.size)) return
  if (archivos.length >= MAX_ARCHIVOS) throw new Error(`Ya hay ${MAX_ARCHIVOS} archivos en la cartilla: borra alguno antes.`)
  let documentoId = guardada?.documentoId
  if (!documentoId) {
    const { data, error } = await supabase
      .from('documentos')
      .insert({ hogar_id: hogarId, titulo: `Cartilla de ${mascota.nombre}`.slice(0, 80), tipo: 'mascota', mascota_id: mascota.id })
      .select('id')
      .single()
    if (error) throw new Error(mensaje(error))
    documentoId = (data as { id: string }).id
  }
  try {
    await subirArchivo(hogarId, documentoId, archivo, Math.min(10, Math.max(-1, ...archivos.map((a) => a.orden)) + 1))
  } catch (e) {
    // Que no quede un documento vacío.
    if (!guardada) await supabase.from('documentos').delete().eq('id', documentoId)
    throw e
  }
}
