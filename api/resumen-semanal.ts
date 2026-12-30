// Resumen de la semana: cada domingo por la tarde, un aviso a cada móvil
// con lo que viene de lunes a domingo (tareas, planes, renovaciones y
// viajes). Al tocarlo se abre la pantalla «📆 La semana».
//
// Como el aviso diario: Vercel (plan gratuito) programa en hora universal,
// puede llamar en cualquier momento de esa hora y no reintenta. Por eso hay
// varios horarios (18, 19 y 20 UTC para España; 23 y 0 UTC para Argentina,
// ver «crons» en vercel.json) y se envía a cada móvil cuando en su país son
// las 20 o las 21 del domingo: siempre hay un primer intento sobre las 20 y
// otro sobre las 21. Nadie lo
// recibe dos veces (avisos_push.ultimo_resumen) y solo avisa si hay algo.
// Quien lo ha quitado o tiene los avisos en pausa (⏰ Avisos a tu medida)
// no lo recibe.
import type { SupabaseClient } from '@supabase/supabase-js'
import { enviar, supabaseServidor } from './_lib/avisos.js'
import { ajustesPorMovil, tocaResumen, type AjustesMovil } from './_lib/horarios.js'
import { ahoraEn, PAISES, type Pais } from './_lib/pais.js'
import { avisoDeLaSemana, diaDeLaSemana, hayAlgo, sumarDias, type CuentasSemana } from './_lib/semana.js'

const HORAS_DEL_RESUMEN = [20, 21]

type Fila = CuentasSemana & { aviso_id: string; endpoint: string; p256dh: string; auth: string }

export async function GET(request: Request): Promise<Response> {
  // Solo Vercel conoce CRON_SECRET: así nadie de fuera puede disparar avisos.
  const secreto = process.env.CRON_SECRET
  if (!secreto || request.headers.get('authorization') !== `Bearer ${secreto}`) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const ahora = PAISES.map((pais) => ({ pais, ...ahoraEn(pais) })).filter((p) => diaDeLaSemana(p.dia) === 0 && HORAS_DEL_RESUMEN.includes(p.hora))
  if (ahora.length === 0) {
    console.log('Resumen de la semana: fuera de hora')
    return Response.json({ enviados: 0, motivo: 'El resumen sale los domingos entre las 20 y las 21 (en la hora de cada país)' })
  }

  const supabase = supabaseServidor()
  let porMovil
  try {
    porMovil = await ajustesPorMovil(supabase)
  } catch {
    console.error('Resumen de la semana: no se pudieron leer los móviles')
    return Response.json({ error: 'No se pudo preparar el resumen' }, { status: 500 })
  }

  const cuentas = { enviados: 0, sinResumen: 0, tranquilos: 0, borrados: 0, fallidos: 0 }
  for (const { pais, dia } of ahora) {
    const error = await mandarResumenes(supabase, porMovil, pais, dia, cuentas)
    if (error) return Response.json({ error: 'No se pudo preparar el resumen' }, { status: 500 })
  }

  // En el registro solo números, nunca datos de nadie.
  console.log('Resumen de la semana', { paises: ahora.map((p) => p.pais), ...cuentas })
  return Response.json(cuentas)
}

type Totales = { enviados: number; sinResumen: number; tranquilos: number; borrados: number; fallidos: number }

// Los móviles de un país, donde hoy es domingo. (true = no se ha podido.)
async function mandarResumenes(supabase: SupabaseClient, porMovil: Map<string, AjustesMovil>, pais: Pais, dia: string, cuentas: Totales): Promise<boolean> {
  if (![...porMovil.values()].some((a) => a.pais === pais)) return false
  // La semana que empieza mañana.
  const lunes = sumarDias(dia, 1)
  const { data, error } = await supabase.rpc('resumen_de_la_semana', { lunes, hoy_es: dia })
  if (error) {
    console.error('Error al preparar el resumen de la semana', error.code)
    return true
  }
  for (const fila of (data ?? []) as Fila[]) {
    const ajustes = porMovil.get(fila.aviso_id)
    if (!ajustes || ajustes.pais !== pais) continue
    // Quien no lo quiere (o está en pausa), no.
    if (!tocaResumen(ajustes, dia)) {
      cuentas.sinResumen++
      continue
    }
    // Si no hay nada esa semana, no se molesta a nadie.
    if (!hayAlgo(fila)) {
      cuentas.tranquilos++
      continue
    }
    const movil = { id: fila.aviso_id, endpoint: fila.endpoint, p256dh: fila.p256dh, auth: fila.auth }
    const resultado = await enviar(movil, avisoDeLaSemana(fila, lunes, pais))
    if (resultado === 'ok') {
      cuentas.enviados++
      await supabase.from('avisos_push').update({ ultimo_resumen: lunes }).eq('id', fila.aviso_id)
    } else if (resultado === 'borrar') {
      cuentas.borrados++
      await supabase.from('avisos_push').delete().eq('id', fila.aviso_id)
    } else {
      // No se apunta: en la segunda oportunidad se vuelve a intentar.
      cuentas.fallidos++
    }
  }
  return false
}
