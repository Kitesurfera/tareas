import { sumarMeses } from './fechas'
import type { Pais } from './pais'
import type { Tarea } from './tipos'

// El calendario de vacunas de cada país, agrupado por la edad a la que se
// ponen juntas. Copiado de las tablas oficiales:
//  - España: «Calendario común de vacunación e inmunización a lo largo de toda
//    la vida. Año 2027» (Consejo Interterritorial, aprobado el 19/11/2026).
//    Cada comunidad autónoma lo adapta.
//  - Argentina: «Calendario Nacional de Vacunación 2026» (Ministerio de Salud).
// Es orientativo: la app lo dice siempre y no sustituye al pediatra.
// Al cambiar una tabla, NO cambiar las claves: están guardadas (hijos.vacunas
// y tareas.vacuna).

export type GrupoVacunas = {
  clave: string
  // «los 2 meses»: «Vacunas de los 2 meses».
  edad: string
  meses: number
  vacunas: string[]
  nota?: string
  // Desde el 1 de enero del año en que cumple esa edad (no desde el día).
  porAnio?: boolean
}

const ESPANA: GrupoVacunas[] = [
  { clave: 'es2m', edad: 'los 2 meses', meses: 2, vacunas: ['Hexavalente (polio, difteria, tétanos, tosferina, Hib y hepatitis B)', 'Neumococo', 'Rotavirus', 'Meningococo B'] },
  { clave: 'es4m', edad: 'los 4 meses', meses: 4, vacunas: ['Hexavalente', 'Neumococo', 'Rotavirus', 'Meningococo B', 'Meningococo C'], nota: 'Según la marca, a los 6 meses puede tocar otra dosis de rotavirus o de neumococo.' },
  { clave: 'es11m', edad: 'los 11 meses', meses: 11, vacunas: ['Hexavalente', 'Neumococo'] },
  { clave: 'es12m', edad: 'los 12 meses', meses: 12, vacunas: ['Triple vírica (sarampión, rubeola y paperas)', 'Meningococo B', 'Meningococo C'] },
  { clave: 'es15m', edad: 'los 15 meses', meses: 15, vacunas: ['Varicela'] },
  { clave: 'es3a', edad: 'los 3-4 años', meses: 36, vacunas: ['Triple vírica', 'Varicela'] },
  { clave: 'es6a', edad: 'los 6 años', meses: 72, vacunas: ['Difteria, tétanos, tosferina y polio'] },
  { clave: 'es12a', edad: 'los 12 años', meses: 144, vacunas: ['Meningococo ACWY', 'Virus del papiloma humano (VPH)'] },
  { clave: 'es14a', edad: 'los 14 años', meses: 168, vacunas: ['Tétanos y difteria'] },
]

const ARGENTINA: GrupoVacunas[] = [
  { clave: 'ar0m', edad: 'recién nacido', meses: 0, vacunas: ['BCG', 'Hepatitis B'], nota: 'Se ponen en la maternidad.' },
  { clave: 'ar2m', edad: 'los 2 meses', meses: 2, vacunas: ['Neumococo', 'Quíntuple', 'Polio (IPV)', 'Rotavirus'], nota: 'La primera de rotavirus, antes de los 3 meses y medio.' },
  { clave: 'ar3m', edad: 'los 3 meses', meses: 3, vacunas: ['Meningococo ACYW'] },
  { clave: 'ar4m', edad: 'los 4 meses', meses: 4, vacunas: ['Neumococo', 'Quíntuple', 'Polio (IPV)', 'Rotavirus'], nota: 'La segunda de rotavirus, antes de los 6 meses.' },
  { clave: 'ar5m', edad: 'los 5 meses', meses: 5, vacunas: ['Meningococo ACYW'] },
  { clave: 'ar6m', edad: 'los 6 meses', meses: 6, vacunas: ['Quíntuple', 'Polio (IPV)'] },
  { clave: 'ar12m', edad: 'los 12 meses', meses: 12, vacunas: ['Neumococo (refuerzo)', 'Hepatitis A', 'Triple viral (sarampión, rubéola y paperas)'] },
  { clave: 'ar15m', edad: 'los 15-18 meses', meses: 15, vacunas: ['Meningococo ACYW (refuerzo)', 'Varicela', 'Quíntuple (refuerzo)', 'Triple viral (2.ª dosis)'], nota: 'En zonas de riesgo, también fiebre amarilla a los 18 meses.' },
  { clave: 'ar5a', edad: 'los 5 años', meses: 60, porAnio: true, vacunas: ['Polio (refuerzo)', 'Varicela (2.ª dosis)', 'Triple bacteriana (refuerzo)'], nota: 'En el año en que cumple 5. Si nació antes de julio de 2024, también la 2.ª de triple viral.' },
  { clave: 'ar11a', edad: 'los 11 años', meses: 132, porAnio: true, vacunas: ['Meningococo ACYW', 'Triple bacteriana acelular', 'Virus del papiloma humano (VPH)'], nota: 'En el año en que cumple 11. En zonas de riesgo, también el refuerzo de fiebre amarilla.' },
]

export function calendarioDeVacunas(pais: Pais): { grupos: GrupoVacunas[]; gripe: string; fuente: string; enlace: string; aviso: string } {
  return pais === 'AR'
    ? {
        grupos: ARGENTINA,
        gripe: 'Además, la antigripal todos los años entre los 6 y los 24 meses.',
        fuente: 'Calendario Nacional de Vacunación 2026',
        enlace: 'https://www.argentina.gob.ar/salud/vacunas',
        aviso: 'Es orientativo: confirmalo con su pediatra o en el vacunatorio.',
      }
    : {
        grupos: ESPANA,
        gripe: 'Además, la de la gripe cada otoño entre los 6 meses y los 4 años; y los bebés de hasta 6 meses, la protección frente al VRS.',
        fuente: 'Calendario común de vacunación 2027',
        enlace: 'https://www.sanidad.gob.es/areas/promocionPrevencion/vacunaciones/calendario/home.htm',
        aviso: 'Es orientativo y cambia un poco según la comunidad autónoma: confírmalo con su pediatra.',
      }
}

export const tituloDeGrupo = (g: GrupoVacunas) => (g.meses === 0 ? 'Vacunas de recién nacido' : `Vacunas de ${g.edad}`)

export type EstadoVacunas = GrupoVacunas & {
  // Desde qué día toca.
  desde: string
  estado: 'puesta' | 'con tarea' | 'toca' | 'futura'
  tarea?: Tarea
}

// Cómo va cada grupo: ya puesto (lo dijisteis o está hecha su tarea), con su
// tarea pendiente, si ya toca, o más adelante.
export function estadoDeVacunas(pais: Pais, nacimiento: string, yaPuestas: string[], tareas: Tarea[], hoy: string): EstadoVacunas[] {
  return calendarioDeVacunas(pais).grupos.map((g) => {
    const cumple = sumarMeses(nacimiento, g.meses)
    const desde = g.porAnio ? `${cumple.slice(0, 4)}-01-01` : cumple
    const suyas = tareas.filter((t) => t.vacuna === g.clave)
    const pendiente = suyas.find((t) => !t.completada)
    const estado =
      yaPuestas.includes(g.clave) || suyas.some((t) => t.completada) ? 'puesta' : pendiente ? 'con tarea' : desde <= hoy ? 'toca' : 'futura'
    return { ...g, desde, estado, tarea: pendiente }
  })
}
