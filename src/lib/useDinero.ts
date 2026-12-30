import { useEffect, useState } from 'react'
import { calcularMeses, mesDe, mesDeLasCuentas, sumarAlMes, type AjustesDelMes, type Correccion, type CuentaMes, type DatosDinero, type IngresoMes, type Movimiento, type PerfilDinero } from './dinero'
import { mensajeDeError } from './errores'
import { hoyComoTexto } from './fechas'
import { supabase } from './supabase'
import { useMiembros } from './useMiembros'
import { segunPais } from './pais'

// Los datos del dinero del hogar (gracias a RLS, solo los vuestros).
// Cuando algo cambia en otra pantalla, se avisa con el evento «dinero-cambiado».

export const EVENTO_DINERO = 'dinero-cambiado'
export const avisarDineroCambiado = () => window.dispatchEvent(new Event(EVENTO_DINERO))
export const FALTA_SQL = 'Falta ejecutar en Supabase el SQL del dinero (20261225100000_caprichos_y_efectivo.sql).'

export type EstadoDinero =
  | { estado: 'cargando' }
  | { estado: 'error'; mensaje: string }
  | { estado: 'falta-sql' }
  // «existe»: ya hay una fila de ajustes (de las cuentas de antes).
  | { estado: 'listo'; datos: DatosDinero; empezado: boolean; existe: boolean; ahorrosDeAntes: Record<string, number> }

type Fila = Record<string, unknown>
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0))

// ¿El error es porque falta ejecutar el SQL (la tabla no existe)?
function faltaLaTabla(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === '42703' || error.code === 'PGRST204' || error.code === 'PGRST205' || /does not exist|Could not find the table/i.test(error.message ?? '')))
}

export function useDinero(): EstadoDinero {
  const { miembros, error: errorMiembros } = useMiembros()
  const [estado, setEstado] = useState<EstadoDinero>({ estado: 'cargando' })
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    const alCambiar = () => setRecarga((n) => n + 1)
    // Al volver a la app, por si la otra persona ha puesto lo suyo.
    const alVolver = () => {
      if (document.visibilityState === 'visible') alCambiar()
    }
    window.addEventListener(EVENTO_DINERO, alCambiar)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.removeEventListener(EVENTO_DINERO, alCambiar)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [])

  useEffect(() => {
    if (!supabase || !miembros) return
    let vigente = true
    const cliente = supabase
    void (async () => {
      const [ajustes, perfiles, ingresos, meses, correcciones] = await Promise.all([
        cliente.from('ajustes_dinero').select('*'),
        cliente.from('perfiles_dinero').select('miembro_id, ahorros_iniciales, porcentaje_reserva, porcentaje_caprichos, meses_verano'),
        cliente.from('ingresos_mes').select('*'),
        cliente.from('meses_dinero').select('*'),
        cliente.from('correcciones_dinero').select('*').order('creado_en'),
      ])
      if (!vigente) return
      const fallo = ajustes.error ?? perfiles.error ?? ingresos.error ?? meses.error ?? correcciones.error
      if (fallo) return setEstado(faltaLaTabla(fallo) ? { estado: 'falta-sql' } : { estado: 'error', mensaje: mensajeDeError(fallo) })
      const correccion = (c: Fila): Correccion => ({
        que: c.que as Correccion['que'],
        miembro_id: (c.miembro_id as string | null) ?? null,
        mes: mesDe(String(c.mes)),
        antes: Boolean(c.antes),
        importe: num(c.importe),
        en_efectivo: Boolean(c.en_efectivo),
      })
      const a = (ajustes.data as Fila[])[0] as Fila | undefined
      const delMes = (f: Fila): AjustesDelMes => ({ gasto_casa: num(f.gasto_casa), meses_colchon: num(f.meses_colchon), bolsa_comun: num(f.bolsa_comun) })
      const empezado = Boolean(a && a.gasto_casa !== null && a.gasto_casa !== undefined)
      setEstado({
        estado: 'listo',
        empezado,
        existe: Boolean(a),
        ahorrosDeAntes: Object.fromEntries((perfiles.data as Fila[]).map((p) => [String(p.miembro_id), num(p.ahorros_iniciales)])),
        datos: {
          ajustes: a ? { empieza: String(a.empieza), ...delMes(a) } : { empieza: '2000-01-01', gasto_casa: 0, meses_colchon: 3, bolsa_comun: segunPais(100, 0) },
          personas: miembros.map((m) => ({ id: m.id, nombre: m.nombre_visible })),
          perfiles: (perfiles.data as Fila[]).map(
            (p): PerfilDinero => ({
              miembro_id: String(p.miembro_id),
              porcentaje_reserva: num(p.porcentaje_reserva),
              porcentaje_caprichos: num(p.porcentaje_caprichos),
              meses_verano: ((p.meses_verano as number[] | null) ?? []).map(Number),
            }),
          ),
          ingresos: (ingresos.data as Fila[]).map(
            (i): IngresoMes => ({
              miembro_id: String(i.miembro_id),
              mes: mesDe(String(i.mes)),
              importe: num(i.importe),
              porcentaje_reserva: num(i.porcentaje_reserva),
              porcentaje_caprichos: num(i.porcentaje_caprichos),
            }),
          ),
          meses: Object.fromEntries((meses.data as Fila[]).map((m) => [mesDe(String(m.mes)), delMes(m)])),
          correcciones: (correcciones.data as Fila[]).map(correccion),
          movimientos: (correcciones.data as Fila[])
            .filter((c) => c.movimiento)
            .map((c): Movimiento => ({ ...correccion(c), id: String(c.id), fecha: String(c.creado_en) }))
            .reverse(),
        },
      })
    })()
    return () => {
      vigente = false
    }
  }, [miembros, recarga])

  if (errorMiembros) return { estado: 'error', mensaje: 'No se ha podido cargar la gente del hogar.' }
  return estado
}

// Las cuentas hasta hoy. Si aún no han empezado (se empieza el mes que
// viene), sale el primer mes, sin nada puesto.
export function cuentasHastaHoy(datos: DatosDinero, hoy: string): { meses: CuentaMes[]; ahora: CuentaMes; esperando: boolean } {
  const mes = mesDeLasCuentas(hoy)
  const meses = calcularMeses(datos, mes)
  const ahora = meses[meses.length - 1]
  return { meses, ahora, esperando: ahora.mes > mes }
}

// El primer mes que pagan estas cuentas: este, si acaba de empezar; si no,
// el que viene (lo que ganasteis ya está en lo que tenéis ahorrado hoy).
export function mesParaEmpezar(hoy: string): string {
  return Number(hoy.slice(8, 10)) <= 10 ? mesDe(hoy) : sumarAlMes(mesDe(hoy), 1)
}

// «He gastado», «Entra» o «Sale»: un movimiento de una hucha o del efectivo.
export async function apuntarMovimiento(
  hogarId: string,
  cuenta: CuentaMes,
  m: Pick<Correccion, 'que' | 'miembro_id' | 'importe' | 'en_efectivo'>,
): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  // En el mes de las cuentas de ahora (como las correcciones de los ajustes).
  const mes = `${mesDeLasCuentas(hoyComoTexto())}-01`
  const { error } = await supabase.from('correcciones_dinero').insert({ hogar_id: hogarId, ...m, mes, antes: !cuenta.completo, movimiento: true })
  if (error) return faltaLaTabla(error) ? FALTA_SQL : mensajeDeError(error)
  avisarDineroCambiado()
  return null
}

export async function quitarMovimiento(id: string): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const { error } = await supabase.from('correcciones_dinero').delete().eq('id', id)
  if (error) return mensajeDeError(error)
  avisarDineroCambiado()
  return null
}

// Guarda lo que ganó cada persona un mes (solo lo que ha cambiado).
export async function guardarIngresos(hogarId: string, mes: string, nuevos: { miembro_id: string; importe: number }[], yaEstaban: IngresoMes[]): Promise<string | null> {
  if (!supabase) return 'Sin conexión.'
  const fecha = `${mes}-01`
  for (const { miembro_id, importe } of nuevos) {
    const anterior = yaEstaban.find((i) => i.miembro_id === miembro_id && i.mes === mes)
    if (anterior?.importe === importe) continue
    const cambiar = () => supabase!.from('ingresos_mes').update({ importe }).eq('miembro_id', miembro_id).eq('mes', fecha)
    let { error } = anterior ? await cambiar() : await supabase.from('ingresos_mes').insert({ hogar_id: hogarId, miembro_id, mes: fecha, importe })
    // La otra persona lo acaba de poner desde su móvil: se cambia.
    if (error?.code === '23505') ({ error } = await cambiar())
    if (error) return faltaLaTabla(error) ? FALTA_SQL : mensajeDeError(error)
  }
  avisarDineroCambiado()
  return null
}
