// Código compartido por las funciones del servidor (Vercel).
// OJO: esto se ejecuta en el SERVIDOR, nunca en el móvil. Aquí sí se usan
// claves secretas, que viven en las variables de entorno de Vercel.
import { createClient } from '@supabase/supabase-js'
import { sendNotification, setVapidDetails } from 'web-push'

function variable(nombre: string): string {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre} en Vercel`)
  return valor
}

// Cliente de Supabase con la clave SECRETA: puede leer lo de todos los
// hogares, por eso solo existe aquí, en el servidor.
export function supabaseServidor() {
  return createClient(variable('VITE_SUPABASE_URL'), variable('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Claves VAPID: identifican a nuestro servidor ante el servicio de avisos
// del móvil (Google, Apple, Mozilla…), para que nadie más pueda mandar
// avisos en nombre de Tareas.
function prepararWebPush() {
  const web = process.env.VERCEL_PROJECT_PRODUCTION_URL
  setVapidDetails(
    web ? `https://${web}` : 'https://vercel.app',
    variable('VITE_VAPID_PUBLIC_KEY'),
    variable('VAPID_PRIVATE_KEY'),
  )
}

export type Aviso = {
  title: string
  body: string
  url: string
  tag: string
}

export type Movil = {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

// Los servicios de avisos de verdad: Google (Chrome, Android, Edge en
// Android…), Mozilla (Firefox), Apple (Safari, iPhone) y Microsoft (Edge en
// Windows). La «dirección» de cada móvil la guarda la app, y la base de
// datos solo comprueba que empiece por https://. Sin esta lista, alguien
// podría guardar la dirección de una web suya y hacer que nuestro servidor
// le mandara peticiones (cada mañana o al pulsar «Probar aviso»).
const SERVICIOS_DE_AVISOS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)?push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
]

export function esServicioDeAvisos(direccion: string): boolean {
  try {
    const url = new URL(direccion)
    return url.protocol === 'https:' && url.port === '' && !url.username && SERVICIOS_DE_AVISOS.some((s) => s.test(url.hostname))
  } catch {
    return false
  }
}

// Manda un aviso a un móvil. «borrar» = ese móvil ya no existe (se
// desinstaló la app o se quitaron los permisos), o su dirección no es de
// un servicio de avisos de verdad, y hay que olvidarlo.
export async function enviar(movil: Movil, aviso: Aviso): Promise<'ok' | 'borrar' | 'error'> {
  if (!esServicioDeAvisos(movil.endpoint)) {
    console.error('Dirección de avisos que no es de un servicio de avisos: se borra')
    return 'borrar'
  }
  prepararWebPush()
  try {
    await sendNotification(
      { endpoint: movil.endpoint, keys: { p256dh: movil.p256dh, auth: movil.auth } },
      JSON.stringify(aviso),
      { TTL: 12 * 60 * 60, urgency: 'normal' },
    )
    return 'ok'
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode
    if (codigo === 404 || codigo === 410) return 'borrar'
    console.error('No se pudo enviar un aviso', codigo)
    return 'error'
  }
}

// El aviso del día 1: abre directamente las cuentas.
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function avisoDelDinero(dia: string): Aviso {
  const anterior = MESES[(Number(dia.slice(5, 7)) + 10) % 12]
  return {
    title: '💶 Toca hacer las cuentas',
    body: `Pon lo que ganaste en ${anterior} y listo.`,
    url: '/#/dinero',
    tag: `dinero-${dia.slice(0, 7)}`,
  }
}

// Fecha y hora actuales en España (el servidor funciona en hora universal).
export function ahoraEnEspana(): { dia: string; hora: number } {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? ''
  return { dia: `${valor('year')}-${valor('month')}-${valor('day')}`, hora: Number(valor('hour')) }
}

// «Sacar la basura», «Sacar la basura y Comprar regalo», «A, B y 3 más»…
export function textoResumen(titulos: string[], total: number): string {
  if (total <= 1) return titulos[0] ?? ''
  if (total === 2) return `${titulos[0]} y ${titulos[1]}`
  const mostrados = titulos.slice(0, 2)
  return `${mostrados.join(', ')} y ${total - mostrados.length} más`
}
