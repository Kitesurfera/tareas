import { mensajeDeError } from './errores'
import { hoyComoTexto } from './fechas'
import { leerFichaGuardada, type FichaDeLaIA } from './libroBotanico'
import { supabase } from './supabase'
import type { TipoCuidado } from './tipos'
import { mensajeDeFuera } from './voseo'

// Frecuencias que se ofrecen como botones según el cuidado.
export const FRECUENCIAS_CUIDADO: Record<TipoCuidado, number[]> = {
  riego: [2, 3, 7, 14],
  abono: [14, 30, 60],
  trasplante: [365, 730],
  poda: [90, 182, 365],
  otro: [7, 30, 90],
}

// Ejemplo para las notas de cada cuidado.
export const EJEMPLO_NOTAS: Record<TipoCuidado, string> = {
  riego: 'Medio litro, sin mojar las hojas',
  abono: 'Abono líquido, 5 ml en el agua del riego',
  trasplante: 'Maceta un poco más grande, tierra universal',
  poda: 'Quitar las hojas secas',
  otro: 'Lo que haya que saber',
}

// ---------------------------------------------------------------------
// 📖 La ficha de la IA (para las plantas que no están en el libro)
// ---------------------------------------------------------------------

// Pide la ficha al servidor (api/plantilla-ia con modo «planta») y la guarda
// en la planta, para no tener que pedirla otra vez. Solo se manda el texto.
export async function buscarFichaConIA(plantaId: string, texto: string): Promise<{ ficha: FichaDeLaIA | null; error: string | null }> {
  if (!supabase) return { ficha: null, error: 'Sin conexión.' }
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return { ficha: null, error: 'Tienes que entrar con tu cuenta.' }
  let cuerpo: { ficha?: unknown; error?: string }
  try {
    const respuesta = await fetch('/api/plantilla-ia', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ modo: 'planta', texto }),
    })
    cuerpo = (await respuesta.json().catch(() => ({}))) as typeof cuerpo
    if (!respuesta.ok) return { ficha: null, error: mensajeDeFuera(cuerpo.error) ?? 'No se ha podido buscar. Prueba otra vez.' }
  } catch {
    return { ficha: null, error: 'Sin conexión. Prueba otra vez.' }
  }
  const ficha = leerFichaGuardada({ ...(cuerpo.ficha as object), de: 'ia', para: texto, creada: hoyComoTexto() })
  if (!ficha) return { ficha: null, error: 'La IA ha contestado algo raro. Prueba otra vez.' }
  const { error } = await supabase.from('plantas').update({ ficha }).eq('id', plantaId)
  if (error) return { ficha: null, error: mensajeDeError(error) }
  return { ficha, error: null }
}

// ---------------------------------------------------------------------
// 💧 «La tierra aún está húmeda»
// ---------------------------------------------------------------------

// Cuántos días más esperar: las que se riegan a menudo, menos.
export const diasDeEspera = (frecuencia: number) => (frecuencia <= 10 ? 2 : 4)

// Deja el cuidado para dentro de unos días, sin darlo por hecho.
export async function esperarCuidado(cuidadoId: string, dias: number): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const { error } = await supabase.rpc('esperar_cuidado', { el_cuidado: cuidadoId, dias })
  return error ? mensajeDeError(error) : null
}
