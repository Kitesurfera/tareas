import { useEffect, useState } from 'react'
import type { AjustesDinero, DatosDinero, GastoPrevisto, Movimiento, PerfilDinero, PrevistoDinero, Renovacion } from './dinero'
import { mensajeDeError } from './errores'
import { supabase } from './supabase'
import { useMiembros } from './useMiembros'

// Los datos del dinero del hogar (gracias a RLS, solo los vuestros).
// Cuando algo cambia en otra pantalla, se avisa con el evento «dinero-cambiado».

export const EVENTO_DINERO = 'dinero-cambiado'
export const avisarDineroCambiado = () => window.dispatchEvent(new Event(EVENTO_DINERO))

export type EstadoDinero =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'falta-sql' }
  | { estado: 'sin-empezar' }
  | { estado: 'listo'; datos: DatosDinero }

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0))

// ¿El error es porque falta ejecutar el SQL (la tabla no existe)?
function faltaLaTabla(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|Could not find the table/i.test(error.message ?? '')))
}

export function useDinero(): EstadoDinero & { recargar: () => void } {
  const { miembros, error: errorMiembros } = useMiembros()
  const [estado, setEstado] = useState<EstadoDinero>({ estado: 'cargando' })
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    const alCambiar = () => setRecarga((n) => n + 1)
    window.addEventListener(EVENTO_DINERO, alCambiar)
    return () => window.removeEventListener(EVENTO_DINERO, alCambiar)
  }, [])

  useEffect(() => {
    if (!supabase || !miembros) return
    let vigente = true
    const cliente = supabase
    void (async () => {
      const ajustes = await cliente.from('ajustes_dinero').select('*').maybeSingle()
      if (!vigente) return
      if (faltaLaTabla(ajustes.error)) return setEstado({ estado: 'falta-sql' })
      if (ajustes.error) return setEstado({ estado: 'error', mensaje: mensajeDeError(ajustes.error) })
      const filaAjustes = (Array.isArray(ajustes.data) ? ajustes.data[0] : ajustes.data) as Record<string, unknown> | undefined | null
      if (!filaAjustes) return setEstado({ estado: 'sin-empezar' })
      const [perfiles, previstos, presupuesto, movimientos, vencimientos] = await Promise.all([
        cliente.from('perfiles_dinero').select('*'),
        cliente.from('previstos_dinero').select('*'),
        cliente.from('presupuesto_casa').select('*').order('orden').order('creado_en'),
        cliente.from('movimientos_dinero').select('*').order('fecha').order('creado_en'),
        cliente.from('vencimientos').select('nombre, fecha_renovacion, frecuencia_meses, importe, responsable_id'),
      ])
      if (!vigente) return
      const fallo = perfiles.error ?? previstos.error ?? presupuesto.error ?? movimientos.error ?? vencimientos.error
      if (fallo) return setEstado({ estado: 'error', mensaje: mensajeDeError(fallo) })
      const a = filaAjustes
      const datos: DatosDinero = {
        ajustes: {
          hogar_id: String(a.hogar_id),
          empieza: String(a.empieza),
          meses_colchon: num(a.meses_colchon),
          bolsa_comun: num(a.bolsa_comun),
          reparto_casa: num(a.reparto_casa),
          reparto_colchon: num(a.reparto_colchon),
          reparto_comun: num(a.reparto_comun),
          reparto_personal: num(a.reparto_personal),
        } satisfies AjustesDinero,
        personas: miembros.map((m) => ({ id: m.id, nombre: m.nombre_visible })),
        perfiles: (perfiles.data as Record<string, unknown>[]).map(
          (p): PerfilDinero => ({
            miembro_id: String(p.miembro_id),
            ahorros_iniciales: num(p.ahorros_iniciales),
            porcentaje_personal: num(p.porcentaje_personal),
            aportacion_invierno: p.aportacion_invierno === null ? null : num(p.aportacion_invierno),
            meses_verano: ((p.meses_verano as number[] | null) ?? []).map(Number),
          }),
        ),
        previstos: (previstos.data as Record<string, unknown>[]).map(
          (p): PrevistoDinero => ({ miembro_id: String(p.miembro_id), mes: num(p.mes), ingresos: num(p.ingresos), gastos_trabajo: num(p.gastos_trabajo) }),
        ),
        presupuesto: (presupuesto.data as Record<string, unknown>[]).map(
          (g): GastoPrevisto => ({
            id: String(g.id),
            nombre: String(g.nombre),
            categoria: String(g.categoria),
            importe: num(g.importe),
            cada: g.cada as GastoPrevisto['cada'],
            orden: num(g.orden),
          }),
        ),
        movimientos: (movimientos.data as Record<string, unknown>[]).map(
          (m): Movimiento => ({
            id: String(m.id),
            miembro_id: String(m.miembro_id),
            tipo: m.tipo as Movimiento['tipo'],
            categoria: (m.categoria as string | null) ?? null,
            importe: num(m.importe),
            fecha: String(m.fecha),
            concepto: (m.concepto as string | null) ?? null,
            extra: Boolean(m.extra),
            reparto: (m.reparto as Movimiento['reparto']) ?? null,
          }),
        ),
        renovaciones: (vencimientos.data as Record<string, unknown>[]).map(
          (v): Renovacion => ({
            nombre: String(v.nombre),
            fecha_renovacion: String(v.fecha_renovacion),
            frecuencia_meses: v.frecuencia_meses === null ? null : num(v.frecuencia_meses),
            importe: v.importe === null ? null : num(v.importe),
            responsable_id: (v.responsable_id as string | null) ?? null,
          }),
        ),
      }
      setEstado({ estado: 'listo', datos })
    })()
    return () => {
      vigente = false
    }
  }, [miembros, recarga])

  const recargar = () => setRecarga((n) => n + 1)
  if (errorMiembros) return { estado: 'error', mensaje: 'No se ha podido cargar la gente del hogar.', recargar }
  return { ...estado, recargar }
}

// Los gastos de casa típicos, para empezar (con importe 0: cada hogar pone el suyo).
export const GASTOS_TIPICOS: { nombre: string; categoria: string; cada: GastoPrevisto['cada'] }[] = [
  { nombre: 'Súper', categoria: 'super', cada: 'semana' },
  { nombre: 'Luz', categoria: 'luz', cada: 'mes' },
  { nombre: 'Agua', categoria: 'agua', cada: 'trimestre' },
  { nombre: 'Internet', categoria: 'internet', cada: 'mes' },
  { nombre: 'Móvil', categoria: 'movil', cada: 'mes' },
  { nombre: 'Gasolina', categoria: 'gasolina', cada: 'mes' },
  { nombre: 'Veterinario', categoria: 'veterinario', cada: 'trimestre' },
  { nombre: 'Comida de la mascota', categoria: 'mascota', cada: 'mes' },
]

// «✨ Empezar las cuentas»: los ajustes del hogar (desde este mes), un
// perfil y lo previsto (a 0) para cada persona, y los gastos típicos.
export async function empezarCuentas(hogarId: string, miembroIds: string[], hoy: string): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const empieza = `${hoy.slice(0, 7)}-01`
  const { error } = await supabase.from('ajustes_dinero').insert({ hogar_id: hogarId, empieza })
  // Si otra persona de casa empezó a la vez, ya están: también vale.
  if (error && error.code !== '23505') return faltaLaTabla(error) ? 'Falta ejecutar en Supabase el SQL del dinero (20261216100000_dinero.sql).' : mensajeDeError(error)
  if (error) return null
  const perfiles = await supabase.from('perfiles_dinero').upsert(
    miembroIds.map((id) => ({ miembro_id: id, hogar_id: hogarId })),
    { onConflict: 'miembro_id', ignoreDuplicates: true },
  )
  if (perfiles.error) return mensajeDeError(perfiles.error)
  const previstos = await supabase.from('previstos_dinero').upsert(
    miembroIds.flatMap((id) => Array.from({ length: 12 }, (_, i) => ({ miembro_id: id, mes: i + 1, hogar_id: hogarId }))),
    { onConflict: 'miembro_id,mes', ignoreDuplicates: true },
  )
  if (previstos.error) return mensajeDeError(previstos.error)
  const gastos = await supabase
    .from('presupuesto_casa')
    .insert(GASTOS_TIPICOS.map((g, i) => ({ hogar_id: hogarId, nombre: g.nombre, categoria: g.categoria, cada: g.cada, importe: 0, orden: i })))
  if (gastos.error) return mensajeDeError(gastos.error)
  avisarDineroCambiado()
  return null
}
