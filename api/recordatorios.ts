// Avisos diarios: Vercel llama a esta función cada hora en la que son entre
// las 6:00 y las 23:00 en España o en Argentina (ver «crons» en vercel.json),
// y a cada móvil, con la hora del país de su hogar, le manda:
// - el aviso diario, a la hora que eligió su dueña (8:00 si no eligió
//   nada): sus rutinas de casa de hoy, por su nombre, cuántas tareas tiene,
//   y los planes y las fechas especiales del día (avisoDiario.ts);
// - el de la tarde, si lo pidió: lo que le queda de hoy;
// - el día 1, el de las cuentas (💶), si aún no ha puesto lo que ganó.
// Nada si es uno de sus días sin aviso o los tiene en pausa (⏰ Avisos a
// tu medida, api/_lib/horarios.ts), ni si no hay nada pendiente.
//
// Vercel (plan gratuito) programa en hora universal, puede llamar en
// cualquier momento de esa hora y no reintenta si algo falla. Por eso hay
// una llamada por cada hora (en verano y en invierno) y cada aviso tiene
// una segunda oportunidad a la hora siguiente. Nadie recibe el mismo aviso
// dos veces: avisos_push apunta el día del último de la mañana
// (ultimo_envio), del último de la tarde (ultimo_aviso_tarde) y del último
// de las cuentas (ultimo_aviso_dinero).
import type { SupabaseClient } from '@supabase/supabase-js'
import { avisoDelDinero, enviar, supabaseServidor, type Aviso } from './_lib/avisos.js'
import { avisoDelDia, type LoDelDia } from './_lib/avisoDiario.js'
import { ajustesPorMovil, tocaAviso, tocaDinero, type Turno } from './_lib/horarios.js'
import { ahoraEn, PAISES, type Pais } from './_lib/pais.js'

type Fila = LoDelDia & { aviso_id: string; endpoint: string; p256dh: string; auth: string }
type Cuentas = { moviles: number; enviados: number; borrados: number; fallidos: number; error?: boolean }

const TURNOS: Record<Turno | 'dinero', { funcion: string; opciones?: { tarde: boolean }; columna: string; aviso: (fila: Fila, dia: string, pais: Pais) => Aviso }> = {
  manana: { funcion: 'aviso_del_dia', opciones: { tarde: false }, columna: 'ultimo_envio', aviso: (fila, dia, pais) => avisoDelDia(fila, dia, 'manana', pais) },
  tarde: { funcion: 'aviso_del_dia', opciones: { tarde: true }, columna: 'ultimo_aviso_tarde', aviso: (fila, dia, pais) => avisoDelDia(fila, dia, 'tarde', pais) },
  dinero: { funcion: 'aviso_de_las_cuentas', columna: 'ultimo_aviso_dinero', aviso: (_, dia, pais) => avisoDelDinero(dia, pais) },
}

async function mandar(supabase: SupabaseClient, turno: Turno | 'dinero', dia: string, pais: Pais, moviles: Set<string>): Promise<Cuentas> {
  const cuentas: Cuentas = { moviles: moviles.size, enviados: 0, borrados: 0, fallidos: 0 }
  if (moviles.size === 0) return cuentas
  const { funcion, opciones, columna, aviso } = TURNOS[turno]
  const { data, error } = await supabase.rpc(funcion, { dia, ...opciones })
  if (error) {
    console.error(`Error al preparar los avisos (${turno})`, error.code)
    return { ...cuentas, error: true }
  }
  for (const fila of (data ?? []) as Fila[]) {
    // Solo los móviles a los que les toca a esta hora.
    if (!moviles.has(fila.aviso_id)) continue
    const resultado = await enviar({ id: fila.aviso_id, endpoint: fila.endpoint, p256dh: fila.p256dh, auth: fila.auth }, aviso(fila, dia, pais))
    if (resultado === 'ok') {
      cuentas.enviados++
      await supabase.from('avisos_push').update({ [columna]: dia }).eq('id', fila.aviso_id)
    } else if (resultado === 'borrar') {
      cuentas.borrados++
      await supabase.from('avisos_push').delete().eq('id', fila.aviso_id)
    } else {
      // No se apunta: en la segunda oportunidad se vuelve a intentar.
      cuentas.fallidos++
    }
  }
  return cuentas
}

export async function GET(request: Request): Promise<Response> {
  // Solo Vercel conoce CRON_SECRET: así nadie de fuera puede disparar avisos.
  const secreto = process.env.CRON_SECRET
  if (!secreto || request.headers.get('authorization') !== `Bearer ${secreto}`) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const supabase = supabaseServidor()
  let porMovil
  try {
    porMovil = await ajustesPorMovil(supabase)
  } catch {
    console.error('Avisos: no se pudieron leer los móviles')
    return Response.json({ error: 'No se pudieron preparar los avisos' }, { status: 500 })
  }

  // Cada país, con su día y su hora.
  const paises: Partial<Record<Pais, { dia: string; hora: number; manana: Cuentas; tarde: Cuentas; dinero: Cuentas }>> = {}
  let fallo = false
  for (const pais of PAISES) {
    const suyos = [...porMovil].filter(([, a]) => a.pais === pais)
    if (suyos.length === 0) continue
    const { dia, hora } = ahoraEn(pais)
    // A quién le toca cada aviso a esta hora.
    const quienes = (turno: Turno) => new Set(suyos.filter(([, a]) => tocaAviso(a, dia, hora, turno)).map(([id]) => id))
    const manana = await mandar(supabase, 'manana', dia, pais, quienes('manana'))
    const tarde = await mandar(supabase, 'tarde', dia, pais, quienes('tarde'))

    // El día 1, las cuentas. Va aparte: si falla (por ejemplo, porque falta
    // ejecutar su SQL), los demás avisos salen igual.
    const dinero = await mandar(supabase, 'dinero', dia, pais, new Set(suyos.filter(([, a]) => tocaDinero(a, dia, hora)).map(([id]) => id)))
    paises[pais] = { dia, hora, manana, tarde, dinero }
    fallo ||= Boolean(manana.error || tarde.error || dinero.error)
  }

  // En el registro solo se apuntan números, nunca datos de nadie (se ve en
  // Vercel → Schedules → Cron Jobs → View Logs).
  console.log('Avisos', paises)
  return Response.json(paises, { status: fallo ? 500 : 200 })
}
