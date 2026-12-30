// Lo que dice el aviso del día (y el de la tarde): las rutinas de casa que le
// tocan a quien lo recibe, por su nombre, y solo el número de tareas.
import type { Aviso } from './avisos.js'
import { lineasDelCole, type CosaDelCole } from './cole.js'
import type { Pais } from './pais.js'

// Lo que da aviso_del_dia para cada móvil.
export type LoDelDia = { tareas: number; rutinas: string[]; plantas: string[]; otras: string[]; sin_asignar: number; cole?: CosaDelCole[] }

const MAXIMO = 5
const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`

// «Limpiar baños» → «limpiar baños», pero «ITV» se queda igual.
const enMinuscula = (texto: string) => (/^\p{Lu}\p{Ll}/u.test(texto) ? texto.charAt(0).toLowerCase() + texto.slice(1) : texto)

// «Fregar», «Fregar y limpiar baños», «Fregar, aspirar y 4 más»…
export function enumerar(titulos: string[]): string {
  const vistos = titulos.length > MAXIMO ? titulos.slice(0, MAXIMO - 1) : titulos
  const partes = vistos.map((t, i) => (i === 0 ? t : enMinuscula(t)))
  if (titulos.length > vistos.length) partes.push(`${titulos.length - vistos.length} más`)
  if (partes.length <= 1) return partes[0] ?? ''
  const ultima = partes[partes.length - 1]
  // «e» delante del sonido «i» («e hinchar»), como al hablar.
  const y = /^h?i(?!e)/i.test(ultima) ? 'e' : 'y'
  return `${partes.slice(0, -1).join(', ')} ${y} ${ultima}`
}

export function avisoDelDia(datos: LoDelDia, dia: string, turno: 'manana' | 'tarde', pais: Pais): Aviso {
  const ar = pais === 'AR'
  const { tareas, rutinas, plantas, otras, sin_asignar } = datos
  const tarde = turno === 'tarde'
  const cole = datos.cole ?? []
  const lineas = [
    ...otras,
    ...lineasDelCole(cole, pais),
    rutinas.length > 0 && `🧹 ${enumerar(rutinas)}`,
    plantas.length > 0 && (plantas.length === 1 ? `🪴 ${plantas[0]}` : `🪴 Cuidar ${plantas.length} plantas`),
    tareas > 0 && `📝 ${cuantas(tareas, 'tarea', 'tareas')}`,
    sin_asignar > 0 && `👋 ${cuantas(sin_asignar, 'cosa', 'cosas')} sin asignar`,
  ].filter((l): l is string => Boolean(l))

  let titulo = tarde ? '🌙 Aún te queda de hoy' : 'Hoy te toca'
  if (rutinas.length + plantas.length + tareas === 0 && !cole.some((c) => c.que !== 'lleva' && c.mio)) titulo = tarde ? '🌙 Aún queda en casa' : 'Hoy en casa'
  // Solo tareas: el número va en el título.
  if (tareas > 0 && lineas.length === 1) {
    titulo = tarde
      ? `🌙 Aún te ${tareas === 1 ? 'queda' : 'quedan'} ${cuantas(tareas, 'tarea', 'tareas')} de hoy`
      : `Hoy ${ar ? 'tenés' : 'tienes'} ${cuantas(tareas, 'tarea', 'tareas')}`
    lineas[0] = `${ar ? 'Tocá' : 'Toca'} para ${tareas === 1 ? 'verla' : 'verlas'}.`
  }
  return { title: titulo, body: lineas.join('\n'), url: '/', tag: `${tarde ? 'tarde' : 'resumen'}-${dia}` }
}
