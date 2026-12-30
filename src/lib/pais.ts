// 🌎 En qué país está el hogar (hogares.pais). Se elige al crearlo y en
// Ajustes. Cambia lo que depende de dónde se vive: las vacunas de los hijos,
// las estaciones de las plantas, el dinero, las plataformas de «Para ver»,
// las plantillas y algunas palabras. La hora de los avisos la pone el
// servidor (api/_lib/pais.ts).
//
// OJO: el país se sabe después de abrir la app. En las listas fijas de un
// archivo, lo que cambie va con «get» para que se mire al enseñarlo.

export type Pais = 'ES' | 'AR'

export const PAISES: { valor: Pais; nombre: string; bandera: string }[] = [
  { valor: 'ES', nombre: 'España', bandera: '🇪🇸' },
  { valor: 'AR', nombre: 'Argentina', bandera: '🇦🇷' },
]

// Al abrir la app se apunta el del hogar (App.tsx), para usarlo en cualquier
// sitio. Quien no tiene hogar y solo ayuda en otra casa, el de esa casa.
let delHogar: Pais | null = null
let delEncargo: Pais | null = null
export function recordarPais(pais: Pais | null | undefined): void {
  delHogar = pais === 'AR' || pais === 'ES' ? pais : null
}
export function recordarPaisDelEncargo(pais: Pais | null | undefined): void {
  delEncargo = pais === 'AR' ? 'AR' : 'ES'
}
export const paisActual = (): Pais => delHogar ?? delEncargo ?? 'ES'

// Lo usan las frases con «vos» y «ustedes» (herramientas/vosYUstedes.ts).
export const enArgentina = () => paisActual() === 'AR'

// Una cosa en España y otra en Argentina.
export const segunPais = <T>(espana: T, argentina: T, pais: Pais = paisActual()): T => (pais === 'AR' ? argentina : espana)

// El que proponemos al crear un hogar: el de la hora del móvil.
export function paisDelMovil(): Pais {
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
  return /^America\/(Argentina\/|Buenos_Aires|Cordoba|Mendoza|Rosario|Jujuy|Catamarca)/.test(zona) ? 'AR' : 'ES'
}

// ---------------------------------------------------------------------
// El dinero: «1.500 €» en España, «$ 1.500» en Argentina
// ---------------------------------------------------------------------

export const moneda = () => segunPais('€', '$')
export const dibujoDinero = () => segunPais('💶', '💵')
export const conMoneda = (cifra: string, signo = '') => segunPais(`${signo}${cifra} €`, `${signo}$ ${cifra}`)

// ---------------------------------------------------------------------
// Palabras que cambian de un país a otro
// ---------------------------------------------------------------------

const PALABRAS = {
  ES: {
    talla: 'Talla', tallas: 'Tallas', zapato: 'Zapato', zapatillas: 'Zapatillas', camisetas: 'Camisetas', abrigo: 'Abrigo', crema: 'Crema del culito', material: 'Material del cole', cartilla: 'cartilla de vacunas',
    coche: 'Coche', nevera: 'nevera',
    identidad: 'DNI, pasaporte, carné de conducir', papelesCoche: 'ITV, permiso de circulación', papelesCasa: 'Contrato del piso, escrituras, recibos', papelesSalud: 'Tarjeta sanitaria, informes',
  },
  AR: {
    talla: 'Talle', tallas: 'Talles', zapato: 'Calzado', zapatillas: 'Zapatillas', camisetas: 'Remeras', abrigo: 'Campera', crema: 'Crema para la cola', material: 'Útiles', cartilla: 'libreta de vacunas',
    coche: 'Auto', nevera: 'heladera',
    identidad: 'DNI, pasaporte, registro de conducir', papelesCoche: 'VTV, cédula, patente', papelesCasa: 'Contrato de alquiler, escritura, expensas', papelesSalud: 'Credencial de la obra social, estudios',
  },
}
export const palabras = (pais: Pais = paisActual()) => PALABRAS[pais]
