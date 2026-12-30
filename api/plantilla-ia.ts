// Dos cosas que escribe la IA gratuita (api/_lib/ia.ts) para que la persona
// las revise:
//
// «✨ Hazme una plantilla»: la persona dice qué quiere organizar («la boda
// de mi hermana», «escapada a la montaña con la perra») y la IA propone la
// lista de tareas, cada una con cuántos días antes o después del día clave
// toca. La app no guarda nada hasta que la persona lo revisa.
//
// 📖 «✨ Buscar sus cuidados» ({ modo: 'planta', texto }): para una planta
// que no está en el libro de la app, la ficha de cuidados (luz, riego en
// cada estación…). Va aquí porque en el plan gratuito de Vercel caben como
// mucho 12 funciones.
//
// - Solo puede usarlo alguien con sesión y con hogar.
// - Máximo de usos al día por hogar, para no gastar el cupo gratuito.
// - A la IA solo le llega lo que escribe la persona (nada del hogar).
// - En el registro nunca se apunta el texto, solo números.
import { supabaseServidor } from './_lib/avisos.js'
import { instruccionesFicha, validarFicha } from './_lib/fichaPlanta.js'
import { faltaConfigurarLaIA, preguntarALaIA, respuestaDeError as error } from './_lib/ia.js'
import { paisDelHogar } from './_lib/pais.js'
import { instruccionesPlantilla, validarPlantilla } from './_lib/plantilla.js'

const MAX_USOS_AL_DIA = { plantilla: 20, planta: 20 }
const MAX_LETRAS = { plantilla: 300, planta: 80 }

type Supabase = ReturnType<typeof supabaseServidor>

// Cuenta los usos de las últimas 24 horas y apunta este (antes de llamar a
// la IA; sin poder apuntarlo, no se llama). Devuelve la respuesta de error
// si no se puede seguir.
async function apuntarUso(supabase: Supabase, hogarId: string, userId: string, tipo: 'plantilla' | 'planta'): Promise<Response | null> {
  const etiqueta = tipo === 'planta' ? 'Ficha de planta' : 'Plantilla'
  const haceUnDia = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const { count, error: errorCuenta } = await supabase
    .from('usos_ia')
    .select('id', { count: 'exact', head: true })
    .eq('hogar_id', hogarId)
    .eq('tipo', tipo)
    .gte('creado_en', haceUnDia)
  if (errorCuenta) {
    console.error(`${etiqueta}: no se pudo contar los usos`, errorCuenta.code)
    return error('No se ha podido comprobar el límite de usos.', 500)
  }
  if ((count ?? 0) >= MAX_USOS_AL_DIA[tipo]) {
    return error(
      tipo === 'planta'
        ? `Ya habéis buscado ${MAX_USOS_AL_DIA.planta} plantas con la IA en las últimas 24 horas. Prueba mañana.`
        : `Ya habéis pedido ${MAX_USOS_AL_DIA.plantilla} plantillas a la IA en las últimas 24 horas. Usa una sugerida o prueba mañana.`,
      429,
    )
  }
  const { error: errorApunte } = await supabase.from('usos_ia').insert({ hogar_id: hogarId, user_id: userId, tipo })
  if (errorApunte) {
    console.error(`${etiqueta}: no se pudo apuntar el uso`, errorApunte.code)
    if (errorApunte.code !== '23514') return error('No se ha podido apuntar el uso. Prueba otra vez.', 500)
    return error(
      tipo === 'planta'
        ? 'Falta ejecutar en Supabase el SQL del libro de las plantas (20261203100000_libro_de_plantas.sql).'
        : 'Falta ejecutar en Supabase el SQL de las plantillas (20261201100000_plantillas.sql).',
      500,
    )
  }
  return null
}

export async function POST(request: Request): Promise<Response> {
  // 1. ¿Quién eres y de qué hogar?
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!token) return error('Tienes que entrar con tu cuenta.', 401)
  const supabase = supabaseServidor()
  const { data: usuario, error: errorUsuario } = await supabase.auth.getUser(token)
  if (errorUsuario || !usuario.user) return error('Tu sesión no es válida. Vuelve a entrar.', 401)
  const { data: miembro } = await supabase.from('miembros').select('hogar_id').eq('user_id', usuario.user.id).maybeSingle()
  if (!miembro) return error('Primero tienes que crear o unirte a un hogar.', 403)

  // 2. Qué quieren.
  const cuerpo = ((await request.json().catch(() => null)) ?? {}) as { texto?: unknown; modo?: unknown }
  const modo = cuerpo.modo === 'planta' ? 'planta' : 'plantilla'
  const texto = typeof cuerpo.texto === 'string' ? cuerpo.texto.replace(/\s+/g, ' ').trim() : ''
  if (modo === 'planta' && texto.length < 2) return error('Escribe qué planta es (por ejemplo, «Haworthia»).', 400)
  if (modo === 'plantilla' && texto.length < 3) return error('Cuéntame un poco qué queréis organizar.', 400)
  if (texto.length > MAX_LETRAS[modo]) return error(`Como mucho ${MAX_LETRAS[modo]} letras.`, 400)

  // 3. Claves de Cloudflare y límite al día por hogar.
  const faltaAlgo = faltaConfigurarLaIA()
  if (faltaAlgo) return faltaAlgo
  const sinPoder = await apuntarUso(supabase, miembro.hogar_id, usuario.user.id, modo)
  if (sinPoder) return sinPoder

  // 4. Se lo pasamos a la IA y comprobamos lo que contesta.
  if (modo === 'planta') {
    const respuesta = await preguntarALaIA({
      etiqueta: 'Ficha de planta',
      instrucciones: instruccionesFicha(),
      contenido: `La planta: ${texto}`,
      maxTokens: 1200,
    })
    if ('error' in respuesta) return respuesta.error
    const ficha = validarFicha(respuesta.datos)
    console.log('Ficha de planta con IA', { letras: texto.length, encontrada: Boolean(ficha) })
    if (!ficha) return error('No sé qué planta es esa. Prueba con otro nombre (el que pone en la etiqueta de la tienda, por ejemplo).', 422)
    return Response.json({ ficha })
  }

  const respuesta = await preguntarALaIA({
    etiqueta: 'Plantilla',
    instrucciones: instruccionesPlantilla(await paisDelHogar(supabase, miembro.hogar_id)),
    contenido: `Lo que queremos organizar: ${texto}`,
    maxTokens: 1500,
  })
  if ('error' in respuesta) return respuesta.error
  const plantilla = validarPlantilla(respuesta.datos, texto)
  console.log('Plantilla con IA', { letras: texto.length, tareas: plantilla?.tareas.length ?? 0 })
  if (!plantilla) return error('La IA no ha sabido hacer una lista para eso. Prueba a contarlo de otra forma.', 422)
  return Response.json({ plantilla })
}
