// 📖 «✨ Buscar sus cuidados»: para las plantas que no están en el libro de la
// app (src/lib/libroBotanico.ts), la IA escribe su ficha con la misma forma:
// luz, riego en cada estación, abono, frío que aguanta, si es tóxica para
// las mascotas… La app la guarda en la planta (plantas.ficha) y la vuelve a
// comprobar al leerla.
// A la IA solo le llega el nombre de la planta («Haworthia», «Plumbago»),
// nunca nada más del hogar.
// OJO: se ejecuta en el SERVIDOR (funciones de Vercel), nunca en el móvil.

export type FichaPropuesta = {
  comun: string
  cientifico: string
  familia?: string
  origen?: string
  donde: 'interior' | 'exterior' | 'ambos'
  luz: 'sol' | 'mucha' | 'media' | 'poca'
  riego: { primavera: number; verano: number; otono: number; invierno: number }
  comoRegar?: string
  abono: { desde: number; hasta: number; cada: number } | null
  minima: number
  humedad: 'baja' | 'media' | 'alta'
  mascotas: 'segura' | 'toxica' | 'muy_toxica' | 'no_se'
  notaMascotas?: string
  trasplante?: string
  poda?: string
  flor?: [number, number]
  consejo: string
}

export function instruccionesFicha(): string {
  return `Eres una experta en jardinería que escribe un libro de plantas para hogares de España. Te dicen el nombre de una planta (el común, el científico o como la llama la gente) y escribes su ficha de cuidados, para una planta en maceta o en una terraza en España.

Contesta SOLO con un objeto JSON con esta forma exacta:
{"es_planta": true, "comun": "...", "cientifico": "...", "familia": "...", "origen": "...", "donde": "...", "luz": "...", "riego": {"primavera": 7, "verano": 5, "otono": 10, "invierno": 14}, "como_regar": "...", "abono": {"desde": 3, "hasta": 9, "cada": 30}, "minima": 10, "humedad": "...", "mascotas": "...", "nota_mascotas": "...", "trasplante": "...", "poda": "...", "flor": [4, 9], "consejo": "..."}

- comun: su nombre común en España («Potos»). cientifico: su nombre científico («Epipremnum aureum»). familia: en español («Aráceas»). origen: de dónde viene, corto («Selvas de México»).
- donde: "interior", "exterior" o "ambos".
- luz: "sol" (sol directo varias horas), "mucha" (mucha luz con algo de sol suave), "media" (luz abundante sin sol directo) o "poca" (aguanta poca luz).
- riego: cada cuántos días se riega, más o menos, en cada estación (números enteros de 1 a 60).
- como_regar: solo si hay algo especial (agua sin cal, por inmersión, desde abajo…); si no, null.
- abono: de qué mes a qué mes (1 = enero … 12 = diciembre) y cada cuántos días; null si no necesita.
- minima: la temperatura más baja que aguanta, en °C (número entero).
- humedad: "baja", "media" o "alta".
- mascotas: si es tóxica para perros y gatos: "segura", "toxica" o "muy_toxica". Si no estás SEGURA del todo, "no_se": nunca digas "segura" si hay dudas.
- nota_mascotas: una frase si hay algo que saber (qué parte es tóxica…); si no, null.
- trasplante y poda: cuándo y cómo, en una frase; null si no hace falta.
- flor: [mes en que empieza, mes en que acaba] su floración; null si no florece o no es lo importante.
- consejo: el truco más útil para cuidarla bien, en una o dos frases.
- Frases cortas y sencillas, en español de España, tuteando.
- Si lo que te dicen no es una planta (o no sabes qué planta es), contesta {"es_planta": false}.`
}

const limpiar = (valor: unknown, maximo: number): string | undefined => {
  if (typeof valor !== 'string') return undefined
  const texto = valor
    .replace(/[\p{Cc}<>{}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximo)
  return texto || undefined
}
const entero = (valor: unknown, min: number, max: number): number | null => {
  const n = typeof valor === 'string' ? Number(valor) : valor
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : null
}
// La IA a veces lo escribe con tildes o mayúsculas: «Tóxica», «Mucha».
const opcion = <T extends string>(valor: unknown, opciones: readonly T[]): T | null => {
  if (typeof valor !== 'string') return null
  const v = valor
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, '_')
  return (opciones as readonly string[]).includes(v) ? (v as T) : null
}

// Comprueba lo que contesta la IA y lo deja en la forma de la app. Devuelve
// null si no es una planta o si falta lo importante.
export function validarFicha(datos: unknown): FichaPropuesta | null {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return null
  const d = datos as Record<string, unknown>
  if (d.es_planta === false) return null
  const comun = limpiar(d.comun, 60)
  const consejo = limpiar(d.consejo, 400)
  const donde = opcion(d.donde, ['interior', 'exterior', 'ambos'] as const)
  const luz = opcion(d.luz, ['sol', 'mucha', 'media', 'poca'] as const)
  const humedad = opcion(d.humedad, ['baja', 'media', 'alta'] as const)
  const riego = d.riego && typeof d.riego === 'object' ? (d.riego as Record<string, unknown>) : {}
  const dias = [riego.primavera, riego.verano, riego.otono ?? riego['otoño'], riego.invierno].map((v) => entero(v, 1, 60))
  if (!comun || !consejo || !donde || !luz || !humedad || dias.some((n) => n === null)) return null

  const abono = d.abono && typeof d.abono === 'object' ? (d.abono as Record<string, unknown>) : null
  const desde = abono && entero(abono.desde, 1, 12)
  const hasta = abono && entero(abono.hasta, 1, 12)
  const cada = abono && entero(abono.cada, 7, 120)
  const flor = Array.isArray(d.flor) && d.flor.length === 2 ? d.flor.map((m) => entero(m, 1, 12)) : null

  return {
    comun,
    cientifico: limpiar(d.cientifico, 80) ?? '',
    familia: limpiar(d.familia, 40),
    origen: limpiar(d.origen, 80),
    donde,
    luz,
    riego: { primavera: dias[0]!, verano: dias[1]!, otono: dias[2]!, invierno: dias[3]! },
    comoRegar: limpiar(d.como_regar, 250),
    abono: desde && hasta && cada ? { desde, hasta, cada } : null,
    minima: entero(d.minima, -30, 30) ?? 10,
    humedad,
    mascotas: opcion(d.mascotas, ['segura', 'toxica', 'muy_toxica', 'no_se'] as const) ?? 'no_se',
    notaMascotas: limpiar(d.nota_mascotas, 250),
    trasplante: limpiar(d.trasplante, 200),
    poda: limpiar(d.poda, 200),
    flor: flor && flor[0] && flor[1] ? [flor[0], flor[1]] : undefined,
    consejo,
  }
}
