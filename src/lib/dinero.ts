// 💶 Las cuentas de casa, para ingresos que no son fijos. Todo se calcula
// aquí, sin pedir nada a internet (los datos los trae useDinero).
//
// Mes a mes, desde que empezáis las cuentas:
//   1. Lo que gana cada una «en limpio» (lo que entra menos los gastos de su
//      trabajo, como los viajes).
//   2. Reserva de invierno: quien tiene meses de verano aparta en ellos lo
//      necesario para poner una cantidad fija cada mes del resto del año.
//   3. Los gastos de casa (lo pagado de verdad, o lo previsto en los meses
//      que vienen) se reparten: primero las cantidades fijas de invierno,
//      luego lo que los ingresos extra mandan a casa y el resto en proporción
//      a lo que ha ganado cada una. Si no llega, lo que falta sale de los
//      ahorros, en proporción a lo que tiene cada una.
//   4. Lo que cada una paga de verdad frente a su parte: la diferencia se
//      arrastra al mes siguiente (no es una deuda: se compensa pagando).
//   5. Con lo que le queda a cada una: lo que se propone para el colchón
//      común y lo que se puede gastar en caprichos sin tocarlo (bolsa común
//      y bolsa personal).
//   6. Los ahorros de cada una, calculados; si alguien pone su saldo real
//      del banco, la cuenta sigue desde ahí.
import { sumarMeses } from './fechas'

// ---------------------------------------------------------------------
// Tipos (como vienen de la base de datos)
// ---------------------------------------------------------------------

export type Reparto = { casa: number; colchon: number; comun: number; personal: number }

export type AjustesDinero = {
  hogar_id: string
  empieza: string // «2026-12-01»
  meses_colchon: number
  bolsa_comun: number
  reparto_casa: number
  reparto_colchon: number
  reparto_comun: number
  reparto_personal: number
}

export type PerfilDinero = {
  miembro_id: string
  ahorros_iniciales: number
  porcentaje_personal: number
  aportacion_invierno: number | null
  meses_verano: number[]
}

export type PrevistoDinero = { miembro_id: string; mes: number; ingresos: number; gastos_trabajo: number }

export type Cada = 'semana' | 'mes' | 'trimestre' | 'anio'
export type GastoPrevisto = { id: string; nombre: string; categoria: string; importe: number; cada: Cada; orden: number }

export type TipoMovimiento = 'ingreso' | 'gasto_trabajo' | 'pago_casa' | 'colchon' | 'ahorros'
export type Movimiento = {
  id: string
  miembro_id: string
  tipo: TipoMovimiento
  categoria: string | null
  importe: number
  fecha: string
  concepto: string | null
  extra: boolean
  reparto: Reparto | null
}

export type Renovacion = {
  nombre: string
  fecha_renovacion: string
  frecuencia_meses: number | null
  importe: number | null
  responsable_id: string | null
}

export type Persona = { id: string; nombre: string }

export type DatosDinero = {
  ajustes: AjustesDinero
  personas: Persona[]
  perfiles: PerfilDinero[]
  previstos: PrevistoDinero[]
  presupuesto: GastoPrevisto[]
  movimientos: Movimiento[]
  renovaciones: Renovacion[]
}

// ---------------------------------------------------------------------
// Categorías (para los botones y las listas)
// ---------------------------------------------------------------------

export const CATEGORIAS_CASA: { valor: string; texto: string; dibujo: string }[] = [
  { valor: 'super', texto: 'Súper', dibujo: '🛒' },
  { valor: 'gasolina', texto: 'Gasolina', dibujo: '⛽' },
  { valor: 'luz', texto: 'Luz', dibujo: '💡' },
  { valor: 'agua', texto: 'Agua', dibujo: '💧' },
  { valor: 'gas', texto: 'Gas', dibujo: '🔥' },
  { valor: 'internet', texto: 'Internet', dibujo: '🌐' },
  { valor: 'movil', texto: 'Móvil', dibujo: '📱' },
  { valor: 'veterinario', texto: 'Veterinario', dibujo: '🩺' },
  { valor: 'mascota', texto: 'Comida mascota', dibujo: '🦴' },
  { valor: 'casa', texto: 'Casa', dibujo: '🏠' },
  { valor: 'otro', texto: 'Otro', dibujo: '🧾' },
]
export const CATEGORIAS_INGRESO: { valor: string; texto: string; dibujo: string }[] = [
  { valor: 'premio', texto: 'Premio', dibujo: '🏆' },
  { valor: 'clases', texto: 'Clases', dibujo: '📚' },
  { valor: 'beca', texto: 'Beca', dibujo: '🎓' },
  { valor: 'patrocinio', texto: 'Patrocinio', dibujo: '🤝' },
  { valor: 'sueldo', texto: 'Sueldo', dibujo: '💼' },
  { valor: 'otro', texto: 'Otro', dibujo: '💶' },
]
export const CATEGORIAS_TRABAJO: { valor: string; texto: string; dibujo: string }[] = [
  { valor: 'viaje', texto: 'Viaje', dibujo: '✈️' },
  { valor: 'material', texto: 'Material', dibujo: '🎒' },
  { valor: 'otro', texto: 'Otro', dibujo: '🧾' },
]

export function infoCategoria(tipo: TipoMovimiento, categoria: string | null): { texto: string; dibujo: string } {
  const lista = tipo === 'pago_casa' ? CATEGORIAS_CASA : tipo === 'ingreso' ? CATEGORIAS_INGRESO : tipo === 'gasto_trabajo' ? CATEGORIAS_TRABAJO : []
  const encontrada = lista.find((c) => c.valor === categoria)
  if (encontrada) return encontrada
  if (tipo === 'colchon') return { texto: 'Colchón', dibujo: '🐷' }
  if (tipo === 'ahorros') return { texto: 'Ahorros (saldo real)', dibujo: '🏦' }
  return { texto: 'Otro', dibujo: '🧾' }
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
export const nombreMesCorto = (mes: string) => nombreMes(mes).slice(0, 3)
export function nombreMesConAnio(mes: string): string {
  return `${nombreMes(mes)} ${mes.slice(0, 4)}`
}

// ---------------------------------------------------------------------
// Gastos previstos y renovaciones
// ---------------------------------------------------------------------

export function alMes(gasto: Pick<GastoPrevisto, 'importe' | 'cada'>): number {
  if (gasto.cada === 'semana') return (gasto.importe * 52) / 12
  if (gasto.cada === 'trimestre') return gasto.importe / 3
  if (gasto.cada === 'anio') return gasto.importe / 12
  return gasto.importe
}

export function presupuestoMensual(presupuesto: GastoPrevisto[]): number {
  return presupuesto.reduce((suma, g) => suma + alMes(g), 0)
}

// El día del mes en que se renueva (o null si ese mes no toca).
export function renovacionEnMes(r: Renovacion, mes: string): string | null {
  if (!r.importe) return null
  const mesRenovacion = mesDe(r.fecha_renovacion)
  if (!r.frecuencia_meses) return mesRenovacion === mes ? r.fecha_renovacion : null
  const distancia = (Number(mes.slice(0, 4)) - Number(mesRenovacion.slice(0, 4))) * 12 + numeroMes(mes) - numeroMes(mesRenovacion)
  if (distancia % r.frecuencia_meses !== 0) return null
  return sumarMeses(r.fecha_renovacion, distancia)
}

// Lo que cuestan al mes, de media (las que no se repiten no cuentan).
export function renovacionesAlMes(renovaciones: Renovacion[]): number {
  return renovaciones.reduce((suma, r) => suma + (r.importe && r.frecuencia_meses ? r.importe / r.frecuencia_meses : 0), 0)
}

export function gastoMedioMensual(d: Pick<DatosDinero, 'presupuesto' | 'renovaciones'>): number {
  return presupuestoMensual(d.presupuesto) + renovacionesAlMes(d.renovaciones)
}

export function objetivoColchon(d: Pick<DatosDinero, 'ajustes' | 'presupuesto' | 'renovaciones'>): number {
  return d.ajustes.meses_colchon * gastoMedioMensual(d)
}

// La parte del objetivo del colchón de cada una: en proporción a lo que
// espera ganar en limpio en el año (a partes iguales si no hay previsiones).
export function cuotasColchon(d: Pick<DatosDinero, 'personas' | 'previstos'>): Record<string, number> {
  const anual: Record<string, number> = {}
  for (const p of d.personas) {
    anual[p.id] = d.previstos
      .filter((x) => x.miembro_id === p.id)
      .reduce((suma, x) => suma + Math.max(0, x.ingresos - x.gastos_trabajo), 0)
  }
  const total = Object.values(anual).reduce((a, b) => a + b, 0)
  const cuotas: Record<string, number> = {}
  for (const p of d.personas) cuotas[p.id] = total > 0 ? anual[p.id] / total : 1 / Math.max(1, d.personas.length)
  return cuotas
}

export function repartoDeAjustes(a: AjustesDinero): Reparto {
  return { casa: a.reparto_casa, colchon: a.reparto_colchon, comun: a.reparto_comun, personal: a.reparto_personal }
}

// ✨ Un ingreso extra: cuánto va a cada sitio. Lo del colchón, solo hasta
// llenarlo; lo que sobre de esa parte se queda en los ahorros de quien lo gana.
export function repartirExtra(importe: number, reparto: Reparto, faltaColchon: number) {
  const parte = (pct: number) => Math.round(importe * pct) / 100
  const casa = parte(reparto.casa)
  const comun = parte(reparto.comun)
  const personal = parte(reparto.personal)
  const colchonYAhorros = Math.round((importe - casa - comun - personal) * 100) / 100
  const colchon = Math.min(colchonYAhorros, Math.max(0, Math.round(faltaColchon * 100) / 100))
  return { casa, colchon, ahorros: Math.round((colchonYAhorros - colchon) * 100) / 100, comun, personal }
}

// ---------------------------------------------------------------------
// Las cuentas de cada mes
// ---------------------------------------------------------------------

// Cuando el colchón no está lleno, se propone hasta este trozo de lo que le
// queda a cada una después de casa; cuando está lleno, este otro.
export const COLCHON_SI_FALTA = 0.3
export const COLCHON_SI_LLENO = 0.1

export type Aviso = { tipo: 'faltan' | 'comun' | 'reserva' | 'cubre' | 'trabajo' | 'personal'; texto: string }

export type CuentaPersona = {
  id: string
  nombre: string
  ingresos: number // todo lo que entra (también lo extra)
  extra: number
  trabajo: number
  limpio: number // lo de siempre, menos los gastos de su trabajo
  apartadoReserva: number // verano: lo que aparta para el invierno
  deReserva: number // invierno: lo que pone de su reserva
  reserva: number // lo que tiene en la reserva al acabar el mes
  fijoInvierno: number // invierno: su cantidad fija para casa
  parte: number // su parte de los gastos de casa
  parteDeAhorros: number // de su parte, lo que sale de sus ahorros
  porcentajeParte: number // su parte sobre el total (0-1)
  pagado: number
  saldoEntre: number // acumulado: + ha pagado de más; − le toca pagar más
  libre: number // lo que le queda de lo ganado después de casa
  colchonSugerido: number
  alColchon: number // real: lo que ha puesto (− si ha sacado); previsto: lo sugerido
  caprichosMax: number
  porcentajeCaprichos: number
  aporteComun: number
  bolsaPersonal: number
  ahorros: number // al acabar el mes (con la reserva dentro)
  corregido: boolean // el saldo real del banco se puso este mes
}

export type CuentaMes = {
  mes: string
  real: boolean // ya ha pasado o es el de ahora (con lo apuntado)
  actual: boolean
  gastosCasa: number
  gastosPrevistos: number
  hueco: number // lo que no cubren los ingresos (sale de los ahorros)
  bolsaComun: number // lo que debería haber en la bolsa común
  comunCubierta: number // lo que dan los ingresos de este mes
  colchon: number // al acabar el mes
  objetivoColchon: number
  personas: CuentaPersona[]
  avisos: Aviso[]
}

const redondo = (n: number) => Math.round(n * 100) / 100
const suma = (lista: number[]) => lista.reduce((a, b) => a + b, 0)

// Reparte «total» entre varias personas en proporción a sus pesos (si
// todos son 0, a partes iguales).
function enProporcion(total: number, pesos: number[]): number[] {
  const t = suma(pesos)
  if (pesos.length === 0) return []
  if (t <= 0) return pesos.map(() => total / pesos.length)
  return pesos.map((p) => (total * p) / t)
}

function listaDe(nombres: string[], importes: number[]): string {
  const partes = nombres.map((n, i) => (importes[i] > 0.005 ? `${dinero(importes[i])} de ${n}` : null)).filter(Boolean) as string[]
  if (partes.length <= 1) return partes[0] ?? ''
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

// Las cuentas desde el primer mes hasta «hasta» (incluido). Los meses hasta
// el de hoy usan lo apuntado; los que vienen, lo previsto.
export function calcularMeses(d: DatosDinero, hasta: string, hoy: string): CuentaMes[] {
  const mesHoy = mesDe(hoy)
  const primero = mesDe(d.ajustes.empieza)
  const personas = d.personas
  const perfil = (id: string): PerfilDinero =>
    d.perfiles.find((p) => p.miembro_id === id) ?? { miembro_id: id, ahorros_iniciales: 0, porcentaje_personal: 10, aportacion_invierno: null, meses_verano: [] }
  const objetivo = objetivoColchon(d)
  const presupuesto = presupuestoMensual(d.presupuesto)
  const repartoActual = repartoDeAjustes(d.ajustes)

  // Lo que se arrastra de un mes a otro.
  const ahorros = new Map(personas.map((p) => [p.id, perfil(p.id).ahorros_iniciales]))
  const reserva = new Map(personas.map((p) => [p.id, 0]))
  const saldoEntre = new Map(personas.map((p) => [p.id, 0]))
  let colchon = 0

  const cuentas: CuentaMes[] = []
  for (let mes = primero, vueltas = 0; mes <= hasta && vueltas < 600; mes = sumarAlMes(mes, 1), vueltas++) {
    const real = mes <= mesHoy
    const actual = mes === mesHoy
    const n = numeroMes(mes)
    const movs = real ? d.movimientos.filter((m) => mesDe(m.fecha) === mes && m.fecha >= d.ajustes.empieza) : []
    const deP = (id: string, tipo: TipoMovimiento) => movs.filter((m) => m.miembro_id === id && m.tipo === tipo)
    const ahorrosInicio = personas.map((p) => ahorros.get(p.id) ?? 0)

    // 1. Lo que gana cada una
    const filas = personas.map((p) => {
      const pf = perfil(p.id)
      let ordinario: number
      let trabajo: number
      let extras: { importe: number; reparto: Reparto }[] = []
      if (real) {
        ordinario = suma(deP(p.id, 'ingreso').filter((m) => !m.extra).map((m) => m.importe))
        extras = deP(p.id, 'ingreso')
          .filter((m) => m.extra)
          .map((m) => ({ importe: m.importe, reparto: m.reparto ?? repartoActual }))
        trabajo = suma(deP(p.id, 'gasto_trabajo').map((m) => m.importe))
      } else {
        const previsto = d.previstos.find((x) => x.miembro_id === p.id && x.mes === n)
        ordinario = previsto?.ingresos ?? 0
        trabajo = previsto?.gastos_trabajo ?? 0
      }
      const limpio = Math.max(0, ordinario - trabajo)
      // 2. Reserva de invierno
      const fijo = pf.aportacion_invierno ?? 0
      const verano = new Set(pf.meses_verano)
      const conReserva = fijo > 0 && verano.size > 0 && verano.size < 12
      let apartado = 0
      let fijoInvierno = 0
      if (conReserva && verano.has(n)) {
        apartado = Math.min(limpio, (fijo * (12 - verano.size)) / verano.size)
      } else if (conReserva) {
        fijoInvierno = fijo
      }
      const extraTotal = suma(extras.map((e) => e.importe))
      const parteExtra = (clave: keyof Reparto) => suma(extras.map((e) => (e.importe * e.reparto[clave]) / 100))
      return {
        p,
        pf,
        ordinario,
        trabajo,
        limpio,
        perdidaTrabajo: Math.max(0, trabajo - ordinario),
        apartado,
        base: limpio - apartado,
        fijoInvierno,
        extraTotal,
        extraCasa: parteExtra('casa'),
        extraComun: parteExtra('comun'),
        extraPersonal: parteExtra('personal'),
      }
    })

    // 3. Los gastos de casa
    const renovacionesDelMes = d.renovaciones
      .map((r) => ({ r, dia: renovacionEnMes(r, mes) }))
      .filter((x): x is { r: Renovacion; dia: string } => x.dia !== null && (!actual || x.dia <= hoy))
    const gastoRenovaciones = suma(renovacionesDelMes.map((x) => x.r.importe ?? 0))
    const pagosCasa = movs.filter((m) => m.tipo === 'pago_casa')
    const gastosPrevistos = presupuesto + suma(d.renovaciones.map((r) => (renovacionEnMes(r, mes) ? (r.importe ?? 0) : 0)))
    const total = real ? suma(pagosCasa.map((m) => m.importe)) + gastoRenovaciones : gastosPrevistos

    // Primero las cantidades fijas de invierno (así quien tiene reserva
    // siempre aporta algo), luego lo que los ingresos extra mandan a casa
    // (si es más que los gastos, lo que sobra se queda en sus ahorros).
    let queda = total
    const hastaLoQueQueda = (pedido: number[]) => {
      const t = suma(pedido)
      const escala = t > queda && t > 0 ? queda / t : 1
      const dado = pedido.map((x) => x * escala)
      queda -= suma(dado)
      return dado
    }
    const deFijo = hastaLoQueQueda(filas.map((f) => f.fijoInvierno))
    const deExtra = hastaLoQueQueda(filas.map((f) => f.extraCasa))
    const bases = filas.map((f) => f.base)
    const totalBases = suma(bases)
    let deIngresos: number[]
    let hueco = 0
    if (totalBases >= queda) {
      deIngresos = totalBases > 0 ? enProporcion(queda, bases) : filas.map(() => 0)
    } else {
      deIngresos = bases.slice()
      hueco = queda - totalBases
    }
    const deAhorros = hueco > 0 ? enProporcion(hueco, ahorrosInicio.map((a) => Math.max(0, a))) : filas.map(() => 0)
    const partes = filas.map((_, i) => deExtra[i] + deFijo[i] + deIngresos[i] + deAhorros[i])

    // 4. Lo pagado de verdad (y las renovaciones, por su responsable)
    const pagado = filas.map((f, i) => {
      if (!real) return partes[i]
      const deSusPagos = suma(pagosCasa.filter((m) => m.miembro_id === f.p.id).map((m) => m.importe))
      const deRenovaciones = suma(
        renovacionesDelMes.map(({ r }) => {
          const importe = r.importe ?? 0
          if (r.responsable_id && personas.some((p) => p.id === r.responsable_id)) return r.responsable_id === f.p.id ? importe : 0
          // Sin responsable: como si cada una pagara su parte.
          return total > 0 ? (importe * partes[i]) / total : importe / personas.length
        }),
      )
      return deSusPagos + deRenovaciones
    })

    // 5. Lo que queda: colchón y caprichos
    const libre = filas.map((f, i) => Math.max(0, f.base - deIngresos[i]))
    const totalLibre = suma(libre)
    const falta = Math.max(0, objetivo - colchon)
    const sugerido = libre.map((l) => (falta > 0 ? Math.min(l * COLCHON_SI_FALTA, totalLibre > 0 ? (falta * l) / totalLibre : 0) : l * COLCHON_SI_LLENO))
    const caprichosMax = libre.map((l, i) => Math.max(0, l - sugerido[i]))
    const bolsaComun = d.ajustes.bolsa_comun + suma(filas.map((f) => f.extraComun))
    const comunCubierta = Math.min(d.ajustes.bolsa_comun, suma(caprichosMax))
    const deComun = enProporcion(comunCubierta, caprichosMax)
    const aporteComun = filas.map((f, i) => (suma(caprichosMax) > 0 ? deComun[i] : 0) + f.extraComun)
    const personalPedido = filas.map((f) => (f.limpio * f.pf.porcentaje_personal) / 100)
    const personalBase = filas.map((_, i) => Math.min(personalPedido[i], Math.max(0, caprichosMax[i] - (aporteComun[i] - filas[i].extraComun))))
    const bolsaPersonal = filas.map((f, i) => personalBase[i] + f.extraPersonal)

    // Colchón y ahorros
    const alColchon = filas.map((f, i) => (real ? suma(deP(f.p.id, 'colchon').map((m) => m.importe)) : sugerido[i]))
    colchon += suma(alColchon)

    const cuentasPersona: CuentaPersona[] = filas.map((f, i) => {
      const id = f.p.id
      // Reserva
      let deReserva = 0
      let enReserva = reserva.get(id) ?? 0
      enReserva += f.apartado
      if (deFijo[i] > 0) {
        deReserva = Math.min(deFijo[i], enReserva)
        enReserva -= deReserva
      }
      reserva.set(id, enReserva)
      // Lo que se va (los caprichos se dan por gastados) y lo que entra
      const salidas = pagado[i] + aporteComun[i] + bolsaPersonal[i] + alColchon[i]
      let fin = ahorrosInicio[i] + f.ordinario + f.extraTotal - f.trabajo - salidas
      // ¿Ha puesto alguien su saldo real del banco este mes? Desde ahí.
      const correcciones = deP(id, 'ahorros').sort((a, b) => a.fecha.localeCompare(b.fecha))
      const ultima = correcciones[correcciones.length - 1]
      if (ultima) {
        const despues = movs.filter((m) => m.miembro_id === id && m.fecha > ultima.fecha)
        const entra = suma(despues.filter((m) => m.tipo === 'ingreso').map((m) => m.importe))
        const sale = suma(despues.filter((m) => m.tipo === 'gasto_trabajo' || m.tipo === 'pago_casa' || m.tipo === 'colchon').map((m) => m.importe))
        const renovacionesDespues = suma(renovacionesDelMes.filter((x) => x.r.responsable_id === id && x.dia > ultima.fecha).map((x) => x.r.importe ?? 0))
        fin = ultima.importe + entra - sale - renovacionesDespues
        // La reserva no puede ser más que lo que hay.
        reserva.set(id, Math.min(reserva.get(id) ?? 0, Math.max(0, fin)))
      }
      ahorros.set(id, fin)
      if (real) saldoEntre.set(id, (saldoEntre.get(id) ?? 0) + pagado[i] - partes[i])
      return {
        id,
        nombre: f.p.nombre,
        ingresos: redondo(f.ordinario + f.extraTotal),
        extra: redondo(f.extraTotal),
        trabajo: redondo(f.trabajo),
        limpio: redondo(f.limpio),
        apartadoReserva: redondo(f.apartado),
        deReserva: redondo(deReserva),
        reserva: redondo(reserva.get(id) ?? 0),
        fijoInvierno: redondo(deFijo[i]),
        parte: redondo(partes[i]),
        parteDeAhorros: redondo(deAhorros[i] + Math.max(0, deFijo[i] - deReserva)),
        porcentajeParte: total > 0 ? partes[i] / total : 0,
        pagado: redondo(pagado[i]),
        saldoEntre: redondo(saldoEntre.get(id) ?? 0),
        libre: redondo(libre[i]),
        colchonSugerido: redondo(sugerido[i]),
        alColchon: redondo(alColchon[i]),
        caprichosMax: redondo(caprichosMax[i]),
        porcentajeCaprichos: f.limpio > 0 ? caprichosMax[i] / f.limpio : 0,
        aporteComun: redondo(aporteComun[i]),
        bolsaPersonal: redondo(bolsaPersonal[i]),
        ahorros: redondo(fin),
        corregido: Boolean(ultima),
      }
    })

    // 8. Los avisos (claros y sin culpas)
    const avisos: Aviso[] = []
    const nombres = personas.map((p) => p.nombre)
    if (hueco > 0.005) {
      avisos.push({
        tipo: 'faltan',
        texto: `Lo que ${real && !actual ? 'ganasteis' : 'ganáis'} no llega para los gastos de casa: ${actual || !real ? 'faltan' : 'faltaron'} ${dinero(hueco)}. Sale de los ahorros: ${listaDe(nombres, deAhorros)}.`,
      })
    }
    if (d.ajustes.bolsa_comun > 0 && comunCubierta + 0.005 < d.ajustes.bolsa_comun) {
      const falta = d.ajustes.bolsa_comun - comunCubierta
      const deDonde = enProporcion(falta, cuentasPersona.map((c) => Math.max(0, c.ahorros)))
      avisos.push({
        tipo: 'comun',
        texto: `${comunCubierta > 0 ? `Para la bolsa común hay ${dinero(comunCubierta)}, no los ${dinero(d.ajustes.bolsa_comun)}.` : `Este mes los ingresos no dan para la bolsa común de ${dinero(d.ajustes.bolsa_comun)}.`} Si queréis salir igual, ${dinero(falta)} saldrían de los ahorros: ${listaDe(nombres, deDonde)}.`,
      })
    }
    for (const [i, c] of cuentasPersona.entries()) {
      if (deFijo[i] - c.deReserva > 0.005) {
        avisos.push({
          tipo: 'reserva',
          texto: `${c.deReserva > 0 ? `La reserva de invierno de ${c.nombre} solo llega para ${dinero(c.deReserva)}` : `${c.nombre} no tiene reserva de invierno`}: ${dinero(deFijo[i] - c.deReserva)} de su parte salen de sus ahorros.`,
        })
      }
      if (filas[i].perdidaTrabajo > 0.005) {
        avisos.push({ tipo: 'trabajo', texto: `Los gastos de trabajo de ${c.nombre} superan lo que ha ganado en ${dinero(filas[i].perdidaTrabajo)}: sale de sus ahorros.` })
      }
    }
    // «Una no ha ganado nada y la otra cubre» (queda apuntado, sin deuda).
    const conIngresos = cuentasPersona.filter((_, i) => deIngresos[i] > 0.005)
    const sinIngresos = cuentasPersona.filter((_, i) => filas[i].limpio <= 0 && deFijo[i] <= 0)
    if (total > 0 && conIngresos.length > 0 && sinIngresos.length > 0) {
      avisos.push({
        tipo: 'cubre',
        texto: `${sinIngresos.map((c) => c.nombre).join(' y ')} no ${sinIngresos.length === 1 ? 'ha' : 'han'} tenido ingresos: lo de casa lo ${conIngresos.length === 1 ? 'cubre' : 'cubren'} ${conIngresos.map((c) => c.nombre).join(' y ')}. Queda apuntado.`,
      })
    }

    cuentas.push({
      mes,
      real,
      actual,
      gastosCasa: redondo(total),
      gastosPrevistos: redondo(gastosPrevistos),
      hueco: redondo(hueco),
      bolsaComun: redondo(bolsaComun),
      comunCubierta: redondo(comunCubierta),
      colchon: redondo(colchon),
      objetivoColchon: redondo(objetivo),
      personas: cuentasPersona,
      avisos,
    })
  }
  return cuentas
}

// El colchón por persona: su parte del objetivo y lo que ha puesto.
export function colchonPorPersona(d: DatosDinero, hasta: string) {
  const objetivo = objetivoColchon(d)
  const cuotas = cuotasColchon(d)
  return d.personas.map((p) => {
    const puesto = suma(d.movimientos.filter((m) => m.tipo === 'colchon' && m.miembro_id === p.id && mesDe(m.fecha) <= hasta).map((m) => m.importe))
    const suParte = objetivo * (cuotas[p.id] ?? 0)
    return { id: p.id, nombre: p.nombre, suParte: redondo(suParte), puesto: redondo(puesto), falta: redondo(suParte - puesto) }
  })
}
