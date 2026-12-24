// 💶 Las cuentas de casa, para ingresos que no son fijos. Todo se calcula
// aquí, sin pedir nada a internet (los datos los trae useDinero).
//
// El día 1, cada una pone lo que ganó el mes pasado en limpio (un número).
// Con eso se hacen las cuentas de este mes:
//   1. Reserva: quien tiene «meses de verano» aparta un % de lo que ganó en
//      ellos. En los demás meses pone la reserva que le queda dividida entre
//      los meses que faltan hasta el verano siguiente.
//   2. Casa: el resto se reparte en proporción a lo que ganó cada una. Si no
//      llega, lo que falta sale del colchón y después de los ahorros (en
//      proporción a lo que tiene cada una). Quien cubre, cubre: sin deudas.
//   3. Caprichos: la bolsa común entera si lo que entró cubre la casa; si no,
//      baja en la misma proporción.
//   4. Lo que sobra va al colchón hasta su objetivo y, una vez lleno, a los
//      ahorros de quien lo ganó.
//
// Los meses se nombran por cuándo se ganó el dinero: las cuentas de
// «2026-12» se hacen el 1 de enero y pagan la casa de enero.
import { sumarMeses } from './fechas'

// ---------------------------------------------------------------------
// Tipos (como vienen de la base de datos)
// ---------------------------------------------------------------------

export type AjustesDinero = {
  empieza: string // El primer mes que se paga con estas cuentas, «2027-01-01».
  gasto_casa: number
  meses_colchon: number
  bolsa_comun: number
}
export type AjustesDelMes = Omit<AjustesDinero, 'empieza'>
export type PerfilDinero = { miembro_id: string; porcentaje_reserva: number; meses_verano: number[] }
export type IngresoMes = { miembro_id: string; mes: string; importe: number; porcentaje_reserva: number }
export type Correccion = { que: 'colchon' | 'ahorros' | 'reserva'; miembro_id: string | null; mes: string; antes: boolean; importe: number }
export type Persona = { id: string; nombre: string }

export type DatosDinero = {
  ajustes: AjustesDinero
  personas: Persona[]
  perfiles: PerfilDinero[]
  ingresos: IngresoMes[]
  // Con qué ajustes se hizo cada mes (para que cambiarlos no toque lo de antes).
  meses: Record<string, AjustesDelMes>
  correcciones: Correccion[]
}

// ---------------------------------------------------------------------
// Euros: «1.500 €», «52,30 €» (decimales solo si hacen falta)
// ---------------------------------------------------------------------

export function dinero(importe: number): string {
  const centimos = Math.round(Math.abs(importe) * 100)
  const enteros = Math.floor(centimos / 100)
  const resto = centimos % 100
  const conPuntos = String(enteros).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const signo = importe < 0 && centimos > 0 ? '−' : ''
  return `${signo}${conPuntos}${resto ? `,${String(resto).padStart(2, '0')}` : ''} €`
}

// Para enseñarla en un campo: 52.3 → «52,3».
export const comoTexto = (n: number) => String(n).replace('.', ',')

// «52,3» o «52.30» → 52.3 (lo que escribe la gente en el móvil).
export function leerImporte(texto: string): number | null {
  const limpio = texto.trim().replace(/\s|€/g, '')
  if (!limpio) return null
  // «1.500,50» → «1500.50»; «1500,5» → «1500.5»; «1500.5» se queda.
  const normal = /,/.test(limpio) ? limpio.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(limpio) ? limpio.replace(/\./g, '') : limpio
  const n = Number(normal)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

// ---------------------------------------------------------------------
// Meses («2026-12»)
// ---------------------------------------------------------------------

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const mesDe = (fecha: string) => fecha.slice(0, 7)
export const numeroMes = (mes: string) => Number(mes.slice(5, 7))
export const sumarAlMes = (mes: string, n: number) => sumarMeses(`${mes}-01`, n).slice(0, 7)
export const nombreMes = (mes: string) => MESES[numeroMes(mes) - 1]
export function nombreMesConAnio(mes: string): string {
  return `${nombreMes(mes)} ${mes.slice(0, 4)}`
}

// El mes cuyas cuentas tocan ahora: lo ganado el mes pasado.
export const mesDeLasCuentas = (hoy: string) => sumarAlMes(mesDe(hoy), -1)

export const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// ---------------------------------------------------------------------
// Las cuentas de cada mes
// ---------------------------------------------------------------------

export type CuentaPersona = Persona & {
  // null = aún no lo ha puesto.
  ingreso: number | null
  // Lo que aparta este mes para el invierno.
  apartado: number
  // Lo que pone en casa, y de dónde le sale.
  casa: number
  deReserva: number
  deAhorros: number
  // Lo que pone en la bolsa común de caprichos.
  caprichos: number
  alColchon: number
  aAhorros: number
}

export type CuentaMes = {
  mes: string
  // Falta alguien por poner lo que ganó: este mes no mueve nada.
  completo: boolean
  ajustes: AjustesDelMes
  personas: CuentaPersona[]
  // Qué parte de la casa cubre lo que entró (de 0 a 1).
  cobertura: number
  casaDelColchon: number
  // Lo que no se cubre ni con el colchón ni con los ahorros.
  sinCubrir: number
  caprichos: number
  // De esos, los que salen de los ahorros (porque no sobra bastante).
  caprichosDeAhorros: number
  // Al terminar el mes.
  colchon: number
  objetivo: number
  ahorros: Record<string, number>
  reservas: Record<string, number>
}

const redondo = (n: number) => Math.round(n * 100) / 100

// Reparte una cantidad en proporción a unos pesos, en euros enteros (los
// céntimos, si los hay, van a quien más le toca). La suma siempre es exacta.
export function repartir(total: number, pesos: number[]): number[] {
  const suma = pesos.reduce((a, b) => a + b, 0)
  if (total <= 0 || suma <= 0) return pesos.map(() => 0)
  const exactas = pesos.map((p) => (total * p) / suma)
  const partes = exactas.map((x) => Math.floor(x + 1e-9))
  const orden = exactas.map((x, i) => ({ i, resto: x - partes[i] })).sort((a, b) => b.resto - a.resto)
  let falta = redondo(total - partes.reduce((a, b) => a + b, 0))
  for (const { i } of orden) {
    if (falta < 1) break
    partes[i] += 1
    falta = redondo(falta - 1)
  }
  if (falta > 0) {
    const mayor = pesos.indexOf(Math.max(...pesos))
    partes[mayor] = redondo(partes[mayor] + falta)
  }
  return partes
}

// Cuántos meses quedan, contando este, hasta el verano siguiente.
function mesesDeInvierno(mes: string, verano: number[]): number {
  let n = 0
  while (n < 12 && !verano.includes(numeroMes(sumarAlMes(mes, n)))) n++
  return n
}

// Las cuentas de cada mes, desde que empezáis hasta «hasta» (incluido).
export function calcularMeses(d: DatosDinero, hasta: string): CuentaMes[] {
  const primero = sumarAlMes(mesDe(d.ajustes.empieza), -1)
  const ultimo = hasta > primero ? hasta : primero
  let colchon = 0
  const ahorros: Record<string, number> = {}
  const reservas: Record<string, number> = {}
  for (const p of d.personas) {
    ahorros[p.id] = 0
    reservas[p.id] = 0
  }
  const corregir = (mes: string, antes: boolean) => {
    for (const c of d.correcciones) {
      if (c.antes !== antes || (c.mes !== mes && !(mes === primero && c.mes < primero && antes))) continue
      if (c.que === 'colchon') colchon = redondo(colchon + c.importe)
      else if (c.miembro_id && c.miembro_id in ahorros) {
        const cual = c.que === 'ahorros' ? ahorros : reservas
        cual[c.miembro_id] = redondo(cual[c.miembro_id] + c.importe)
      }
    }
  }
  const lista: CuentaMes[] = []
  for (let mes = primero; mes <= ultimo; mes = sumarAlMes(mes, 1)) {
    corregir(mes, true)
    const { gasto_casa, meses_colchon, bolsa_comun } = d.meses[mes] ?? d.ajustes
    const ajustes = { gasto_casa, meses_colchon, bolsa_comun }
    const objetivo = Math.round(gasto_casa * meses_colchon)
    const apuntes = d.personas.map((p) => d.ingresos.find((i) => i.miembro_id === p.id && i.mes === mes))
    // En los meses que ya pasaron no se espera a quien llegó a casa después.
    const esperadas = d.personas.map((p) => mes === ultimo || d.ingresos.some((i) => i.miembro_id === p.id && i.mes <= mes))
    const completo = apuntes.some(Boolean) && apuntes.every((a, i) => a || !esperadas[i])
    const personas: CuentaPersona[] = d.personas.map((p, i) => ({
      ...p,
      ingreso: apuntes[i]?.importe ?? null,
      apartado: 0,
      casa: 0,
      deReserva: 0,
      deAhorros: 0,
      caprichos: 0,
      alColchon: 0,
      aAhorros: 0,
    }))
    let cobertura = 0
    let casaDelColchon = 0
    let sinCubrir = 0
    let caprichos = 0
    let caprichosDeAhorros = 0

    if (completo) {
      // 1. La reserva de invierno.
      personas.forEach((p, i) => {
        const verano = d.perfiles.find((x) => x.miembro_id === p.id)?.meses_verano ?? []
        const pct = apuntes[i]?.porcentaje_reserva ?? 0
        if (pct > 0) p.apartado = Math.min(p.ingreso ?? 0, Math.round(((p.ingreso ?? 0) * pct) / 100))
        else if (reservas[p.id] > 0 && !verano.includes(numeroMes(mes))) {
          const quedan = mesesDeInvierno(mes, verano)
          p.deReserva = quedan <= 1 || quedan === 12 ? reservas[p.id] : Math.min(reservas[p.id], Math.round(reservas[p.id] / quedan))
        }
      })
      const deReservas = personas.reduce((s, p) => s + p.deReserva, 0)
      if (deReservas > gasto_casa) repartir(gasto_casa, personas.map((p) => p.deReserva)).forEach((x, i) => (personas[i].deReserva = x))

      // 2. La casa.
      const disponible = personas.map((p) => (p.ingreso ?? 0) - p.apartado)
      const total = redondo(disponible.reduce((a, b) => a + b, 0))
      const resto = redondo(gasto_casa - personas.reduce((s, p) => s + p.deReserva, 0))
      cobertura = gasto_casa > 0 ? Math.min(1, (total + gasto_casa - resto) / gasto_casa) : 1
      const deIngresos = total >= resto ? repartir(resto, disponible) : disponible
      let hueco = redondo(Math.max(0, resto - total))
      casaDelColchon = Math.min(hueco, Math.max(0, colchon))
      colchon = redondo(colchon - casaDelColchon)
      hueco = redondo(hueco - casaDelColchon)
      // Saca de los ahorros, en proporción a lo que tiene cada una.
      const sacarDeAhorros = (cuanto: number) => {
        const hay = personas.map((p) => Math.max(0, ahorros[p.id]))
        const partes = repartir(Math.min(cuanto, hay.reduce((a, b) => a + b, 0)), hay)
        partes.forEach((x, i) => (ahorros[personas[i].id] = redondo(ahorros[personas[i].id] - x)))
        return partes
      }
      const deAhorros = sacarDeAhorros(hueco)
      sinCubrir = redondo(hueco - deAhorros.reduce((a, b) => a + b, 0))

      // 3. Los caprichos: primero de lo que sobra; si no llega, de los ahorros.
      const sobra = disponible.map((x, i) => redondo(x - deIngresos[i]))
      caprichos = cobertura >= 1 ? bolsa_comun : Math.round(bolsa_comun * cobertura)
      const deSobras = repartir(Math.min(caprichos, redondo(sobra.reduce((a, b) => a + Math.max(0, b), 0))), sobra.map((x) => Math.max(0, x)))
      const deLosAhorros = sacarDeAhorros(redondo(caprichos - deSobras.reduce((a, b) => a + b, 0)))
      caprichos = redondo([...deSobras, ...deLosAhorros].reduce((a, b) => a + b, 0))
      caprichosDeAhorros = redondo(deLosAhorros.reduce((a, b) => a + b, 0))

      // 4. Lo que sobra: al colchón hasta llenarlo y luego a sus ahorros.
      const queda = sobra.map((x, i) => redondo(x - deSobras[i]))
      const positivos = queda.map((x) => Math.max(0, x))
      const alColchon = repartir(Math.min(Math.max(0, redondo(objetivo - colchon)), redondo(positivos.reduce((a, b) => a + b, 0))), positivos)
      personas.forEach((p, i) => {
        p.deAhorros = deAhorros[i]
        p.casa = redondo(deIngresos[i] + p.deReserva + deAhorros[i])
        p.caprichos = redondo(deSobras[i] + deLosAhorros[i])
        p.alColchon = alColchon[i]
        p.aAhorros = redondo(queda[i] - alColchon[i])
        colchon = redondo(colchon + alColchon[i])
        ahorros[p.id] = redondo(ahorros[p.id] + p.aAhorros)
        reservas[p.id] = redondo(reservas[p.id] + p.apartado - p.deReserva)
      })
    }
    corregir(mes, false)
    lista.push({ mes, completo, ajustes, personas, cobertura, casaDelColchon, sinCubrir, caprichos, caprichosDeAhorros, colchon, objetivo, ahorros: { ...ahorros }, reservas: { ...reservas } })
  }
  return lista
}

// ---------------------------------------------------------------------
// Las frases (una como mucho para cada número)
// ---------------------------------------------------------------------

const lista = (partes: string[]) => (partes.length < 2 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`)

export function fraseCasa(c: CuentaMes): string | null {
  if (!c.completo) return null
  const ahorros = c.personas.filter((p) => p.deAhorros > 0)
  if (c.casaDelColchon > 0 || ahorros.length > 0 || c.sinCubrir > 0) {
    const falta = c.casaDelColchon + ahorros.reduce((s, p) => s + p.deAhorros, 0) + c.sinCubrir
    const salen = [
      c.casaDelColchon > 0 && `${dinero(c.casaDelColchon)} del colchón`,
      ...ahorros.map((p, i) => `${dinero(p.deAhorros)} de los ${i === 0 ? 'ahorros de ' : 'de '}${p.nombre}`),
    ].filter((x): x is string => Boolean(x))
    const porVer = c.sinCubrir > 0 && salen.length > 0 ? `, y ${dinero(c.sinCubrir)} están por ver` : ''
    return `Faltan ${dinero(falta)} para la casa: ${salen.length > 0 ? `salen ${lista(salen)}${porVer}` : 'están por ver'}.`
  }
  const ponen = c.personas.filter((p) => p.casa > 0)
  if (ponen.length > 0 && ponen.length < c.personas.length) return `Este mes cubre ${lista(ponen.map((p) => p.nombre))}.`
  return null
}

export function fraseCaprichos(c: CuentaMes): string | null {
  if (!c.completo || c.ajustes.bolsa_comun <= 0) return null
  if (c.cobertura >= 1) return c.caprichosDeAhorros > 0 ? `${dinero(c.caprichosDeAhorros)} salen de los ahorros.` : null
  return c.caprichos > 0
    ? `Lo que entró cubre el ${Math.round(c.cobertura * 100)} % de la casa, así que la bolsa baja a ${dinero(c.caprichos)} y sale de los ahorros.`
    : 'Este mes la bolsa descansa.'
}
