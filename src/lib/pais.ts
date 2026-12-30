// En qué país está el hogar (hogares.pais). Se elige al crearlo y en Ajustes.
// Cambia lo que depende de dónde se vive: de momento, las vacunas y algunas
// palabras de «👧 Hijos».

export type Pais = 'ES' | 'AR'

export const PAISES: { valor: Pais; nombre: string; bandera: string }[] = [
  { valor: 'ES', nombre: 'España', bandera: '🇪🇸' },
  { valor: 'AR', nombre: 'Argentina', bandera: '🇦🇷' },
]

// Al abrir la app se apunta el del hogar (App.tsx), para usarlo en cualquier sitio.
let actual: Pais = 'ES'
export function recordarPais(pais: Pais | null | undefined): void {
  actual = pais === 'AR' ? 'AR' : 'ES'
}
export const paisActual = (): Pais => actual

// El que proponemos al crear un hogar: el de la hora del móvil.
export function paisDelMovil(): Pais {
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''
  return /^America\/(Argentina\/|Buenos_Aires|Cordoba|Mendoza|Rosario|Jujuy|Catamarca)/.test(zona) ? 'AR' : 'ES'
}

// Palabras que cambian de un país a otro.
export function palabras(pais: Pais = actual) {
  return pais === 'AR'
    ? { talla: 'Talle', tallas: 'Talles', zapato: 'Calzado', zapatillas: 'Zapatillas', camisetas: 'Remeras', abrigo: 'Campera', crema: 'Crema para la cola', material: 'Útiles', cartilla: 'libreta de vacunas' }
    : { talla: 'Talla', tallas: 'Tallas', zapato: 'Zapato', zapatillas: 'Zapatillas', camisetas: 'Camisetas', abrigo: 'Abrigo', crema: 'Crema del culito', material: 'Material del cole', cartilla: 'cartilla de vacunas' }
}
