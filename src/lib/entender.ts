import { CANTIDAD, DIAS, MES, rango, resolverCuando, resolverPasado, suenaIgual } from '../../api/_lib/cuando'
import type { Pregunta } from './asistente'
import type { ContextoHogar, Propuesta, TipoCuidadoHecho } from './bandeja'
import type { Categoria } from './tipos'

// Lo más sencillo, entendido al momento en el propio móvil, sin IA (ni
// internet, ni gastar cupo): «¿qué me toca hoy?», «apunta leche y pan»,
// «recuérdame pagar el IBI el lunes», «ya he sacado la basura»…
//
// La regla: solo si se entiende la frase ENTERA. Ante cualquier duda (varias
// cosas a la vez, alguien más, algo que se repite…) devuelve null y la
// piensa la IA (api/asistente). Y en la pantalla siempre se puede pedir que
// la piense la IA («¿No es eso?»).

export type Entendido = { acciones: Propuesta[]; preguntas: Pregunta[] }

// Sin tildes y en minúsculas, letra a letra: así cada posición coincide con
// la del texto original y se puede recortar sin perder las tildes.
export const simple = (texto: string) => [...texto].map((c) => c.normalize('NFD')[0].toLowerCase()[0] ?? c).join('')
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

const DIA = `(?:${DIAS.join('|')})`
// Las formas de decir cuándo que se entienden sin dudas.
const CUANDO = [
  'hoy(?: a la (?:manana|tarde|noche))?',
  'pasado manana',
  'manana(?: (?:por|a) la (?:manana|tarde|noche))?',
  'esta (?:tarde|noche|semana)',
  'este (?:mes|finde|fin de semana)',
  'el (?:finde|fin de semana)(?: que viene)?',
  'la (?:semana que viene|proxima semana)',
  'el (?:mes que viene|proximo mes)',
  `(?:el|este) (?:proximo )?${DIA}(?: que viene)?`,
  `(?:el )?(?:${DIA} )?(?:dia )?\\d{1,2} de ${MES.replace('(', '(?:')}(?: de(?:l)? \\d{4})?`,
  '(?:el )?dia \\d{1,2}',
  `(?:dentro de|en) ${CANTIDAD.replace('(', '(?:')} (?:dias?|semanas?|mes|meses)`,
].join('|')

// ---------------------------------------------------------------------
// Preguntas
// ---------------------------------------------------------------------

const COMPRA = '(?:la )?(?:lista(?: de (?:la )?compra)?|compra)'

function pregunta(t: string, original: string, c: ContextoHogar, hoy: string, ultima: Pregunta | null): Pregunta | null {
  let m: RegExpExecArray | null
  const es = (patron: string) => (m = new RegExp(`^(?:${patron})$`).exec(t))
  // El final de la frase, con sus tildes («la vacuna de Luna»).
  const resto = (trozo: string) => original.slice(original.length - trozo.length).trim()
  const toca = (quien: string, cuando: string | undefined): Pregunta => ({ tipo: 'que_toca', quien, ...rango(cuando ?? null, hoy) })

  // «¿Y mañana?», después de «¿qué me toca hoy?».
  if (ultima?.tipo === 'que_toca' && es(`y (?:para )?(${CUANDO})`)) return toca(ultima.quien, m![1])

  if (es(`que (?:cosas |tareas )?(me|nos) tocan?(?: hacer)?(?: (?:para )?(${CUANDO}))?`)) return toca(m![1] === 'me' ? 'yo' : 'todas', m![2])
  if (es(`que (?:cosas |tareas )?(tengo|tenemos|hay)(?: que hacer| pendientes?)?(?: (?:para )?(${CUANDO}))?`) && (m![2] || / (que hacer|pendientes?)$/.test(t))) return toca(m![1] === 'tengo' ? 'yo' : 'todas', m![2])
  if (es(`(?:mis tareas|que hago)(?: (?:de |para )?(${CUANDO}))?`)) return toca('yo', m![1])
  if (es(`que (?:cosas |tareas )?le tocan?(?: hacer)?(?: (?:para )?(${CUANDO}))? a ([a-z]+)`) || es(`que (?:cosas |tareas )?le tocan?(?: hacer)? a ([a-z]+)(?: (${CUANDO}))?`)) {
    const [uno, dos] = [m![1], m![2]]
    const persona = c.personas.find((p) => [uno, dos].includes(simple(p.nombre).split(' ')[0]))
    return persona ? toca(persona.id, new RegExp(`^(?:${CUANDO})$`).test(uno ?? '') ? uno : dos && new RegExp(`^(?:${CUANDO})$`).test(dos) ? dos : undefined) : null
  }
  if (es('que (?:tareas |cosas )?(?:hay|tengo|tenemos|estan|va|van)(?: \\w+)? atrasad[oa]s?|que se (?:me|nos) ha pasado|que (?:tareas )?atrasadas (?:hay|tengo|tenemos)')) return { tipo: 'atrasado' }

  if (es(`que (?:hay|tenemos|falta|hace falta|tengo|queda)(?: apuntado)?(?: que comprar| por comprar| en ${COMPRA})|que (?:compro|compramos)|${COMPRA.replace('(?:la )?', '')}|(?:ver|ensename|mostrame) ${COMPRA}`)) return { tipo: 'compra' }
  if (es('cuanto (?:pagamos|gastamos|pago|gasto|nos gastamos|me gasto)(?: al mes| al ano)? (?:de|en) (?:los |las )?(?:seguros|suscripciones)(?: y (?:los |las )?(?:seguros|suscripciones))?(?: al mes| al ano)?')) return { tipo: 'gasto' }
  if (es('que planes (?:hay|tenemos)|(?:nuestros |los )?proximos planes')) return { tipo: 'planes' }
  if (es('que (?:vemos|podemos ver|podriamos ver)(?: hoy| esta noche| en la tele)?|que (?:peli|pelicula|serie) (?:vemos|podemos ver)(?: hoy| esta noche)?')) return { tipo: 'que_ver' }
  // 🎒 «¿Quién recoge a Lea hoy?», «¿quién lleva mañana a los nenes?».
  if (es(`(?:a )?quien (?:le toca )?(?:va a |pasa a |tiene que )?(llevar?|recoger?|buscar?)(?: (${CUANDO}))?(?: a (.+?))?(?: (?:al cole|al colegio|al jardin|a la guarderia|a la escuela|del cole|del colegio))?(?: (${CUANDO}))?`)) {
    const nombre = m![3]
    const hijo = nombre && !/^(?:los |las )?(?:ninos|ninas|nenes|nenas|chicos|chicas|hijos|hijas|peques)$|^(?:el|la) (?:nino|nina|nene|nena|peque)$/.test(nombre) ? nombre : null
    // «¿Quién lleva la compra?» no es de esto.
    if (hijo === null || (/^[a-z]+$/.test(hijo) && !c.mascotas.some((x) => suenaIgual(simple(x.nombre), hijo)))) return { tipo: 'cole', momento: /^llev/.test(m![1]) ? 'llevar' : 'recoger', hijo, ...rango(m![2] ?? m![4] ?? 'hoy', hoy) }
  }
  if (es('quien esta de viaje|que viajes (?:hay|tenemos)|(?:los )?proximos viajes')) return { tipo: 'viajes' }
  if (es('(?:los |las )?proxim[oa]s (?:cumpleanos|cumples|fechas(?: especiales)?)|que (?:cumpleanos|cumples) (?:hay|vienen|tenemos)(?: pronto)?|de quien es el proximo (?:cumpleanos|cumple)')) return { tipo: 'fechas' }
  if (es('cuanto pesa (?:el |la )?(.+)')) {
    const mascota = c.mascotas.find((x) => suenaIgual(simple(x.nombre), m![1])) ?? (/^(?:perro|perra|gato|gata|mascota)$/.test(m![1]) && c.mascotas.length === 1 ? c.mascotas[0] : undefined)
    return mascota ? { tipo: 'peso', mascota_id: mascota.id } : null
  }

  if (/ (?:y|e) (?:cuando|que|a quien|donde|cuanto) /.test(t)) return null // dos preguntas: a la IA
  if (es('cuando (?:fue|es) la ultima vez que (?:se )?(.+)') || es('(?:cuando|hace cuanto) (?:que )?(?:no )?(?:hemos|he) (.+)')) return { tipo: 'ultima_vez', que: resto(m![1]) }
  if (es('a quien le toca(?: hacer)? (.+)') || es('quien (?:tiene que|se encarga de) (.+)')) return new RegExp(` (?:${CUANDO})$`).test(` ${m![1]}`) ? null : { tipo: 'quien', que: resto(m![1]) }
  if (es('cuando (?:nos |me |le )?(?:toca|caduca|vence|se renueva|hay que|tengo que|tenemos que|es|son) (.+)')) return { tipo: 'cuando', que: resto(m![1]) }
  if (es('(?:busca|buscame|encuentra|donde (?:esta|estan|tengo|tenemos|guarde|guardamos|he puesto|hemos puesto)) (.+)')) return { tipo: 'buscar', que: resto(m![1]) }
  return null
}

// ---------------------------------------------------------------------
// La compra: «leche, dos barras de pan y pilas»
// ---------------------------------------------------------------------

const NUMERO = '(?:\\d{1,3}(?:[.,]\\d{1,2})?|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|media|medio)'
const ENVASE = '(?:litros?|paquetes?|kilos?|kg|gramos?|botes?|cajas?|latas?|botellas?|bolsas?|docenas?|barras?|bricks?|garrafas?|tarros?|rollos?|sobres?|packs?|bandejas?|sachets?|atados?)'
const CIFRAS: Record<string, string> = { un: '1', una: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10', doce: '12' }
// Lo que se compra pero no va en la lista del súper (o lleva más cosas).
const NO_ES_COMPRA = /\b(regalos?|entradas?|billetes?|vuelos?|cuando|porque|para|que|si|cumple|cumpleanos|casa|coche|auto|piso|departamento|depto|pasajes?|online|amazon|ayer|hoy|manana|antes|luego|tambien|poco|mucho|tiempo|horas?|dias?|semanas?|dinero)\b/

function articulos(original: string): { nombre: string; cantidad: string | null }[] | null {
  const trozos = original
    .split(/\s*[,;]\s*(?:[ye] )?|\s+[ye]\s+/i)
    .map((x) => x.trim())
    .filter(Boolean)
  if (trozos.length === 0 || trozos.length > 25) return null
  const salida: { nombre: string; cantidad: string | null }[] = []
  for (const trozo of trozos) {
    let nombre = trozo
    let cantidad: string | null = null
    const m = new RegExp(`^(${NUMERO})(?: (${ENVASE})(?: de)?)? (?=\\S)`).exec(`${simple(trozo)} `)
    if (m && m[0].trim().length < trozo.length) {
      const n = CIFRAS[m[1]] ?? m[1]
      // «una lechuga» es solo «lechuga»; «un litro de leche», no.
      cantidad = m[2] ? `${n} ${trozo.slice(m[1].length + 1, m[1].length + 1 + m[2].length).toLowerCase()}` : m[1] === 'un' || m[1] === 'una' ? null : n
      nombre = trozo.slice(m[0].length)
    }
    nombre = nombre.replace(/^(?:el|la|los|las|más|mas|unos|unas|algo de|algún|alguna)\s+/i, '').trim()
    if (nombre.length < 2 || nombre.split(' ').length > 5) return null
    salida.push({ nombre: mayuscula(nombre).slice(0, 80), cantidad })
  }
  return salida
}

// ---------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------

const CUIDADO_DE: Record<string, TipoCuidadoHecho> = { regado: 'riego', abonado: 'abono', trasplantado: 'trasplante', podado: 'poda' }

const CUIDADO_HECHO: Record<string, TipoCuidadoHecho> = { regue: 'riego', regamos: 'riego', abone: 'abono', abonamos: 'abono', trasplante: 'trasplante', trasplantamos: 'trasplante', pode: 'poda', podamos: 'poda' }

// De qué va una tarea, por sus palabras (la IA lo hace mejor, pero para
// ponerle el dibujo basta; se puede cambiar en la tarjeta).
const PISTAS: [Categoria, RegExp][] = [
  ['mascota', /\b(veterinari[oa]|pienso|arenero|perr[oa]|gat[oa]|pipeta|antiparasitario|desparasitar)\b/],
  ['plantas', /\b(plantas?|regar|abonar|trasplantar|podar|maceta|macetas|semillas)\b/],
  ['coche', /\b(coche|auto|furgo|furgoneta|camioneta|moto|itv|vtv|patente|taller|gasolina|nafta|ruedas|cubiertas|gomeria|neumaticos|aparcamiento|cochera)\b/],
  ['papeleo', /\b(pagar|factura|facturas|banco|hacienda|renta|impuesto|impuestos|ibi|dni|pasaporte|gestor|gestoria|notaria|contrato|multa|alquiler|hipoteca|certificado|ayuntamiento|empadronamiento|transferencia|afip|arca|monotributo|abl|expensas|prepaga|obra social|escribania|tramite)\b/],
  ['casa', /\b(limpiar|fregar|barrer|lavadora|lavavajillas|plancha|planchar|cocina|bano|banos|cristales|sabanas|toallas|basura|fontanero|electricista|bombilla|pintar|arreglar|colgar|montar|caldera|persiana|grifo|nevera|heladera|termotanque|canilla|plomero|gasista|horno|armario)\b/],
]

// Si sale algo de esto, hay más miga: la piensa la IA.
const CON_MIGA = /\b(cada|todos los|todas las|diario|seguros?|suscripcion|suscripciones|caduca|cumple|cumpleanos|aniversario|viaje|viajamos|peli|pelicula|serie|regalo|regalarle|regalar|si|porque|pero|vacuna|rutina|turnos|plan|kilos|pesa|cuando|mejor|ayer|deseos)\b/

export function entenderAlMomento(dicho: string, c: ContextoHogar, hoy: string, ultima: Pregunta | null = null): Entendido | null {
  // Sin signos al principio y al final, ni «oye», «por favor»…
  let original = dicho.normalize('NFC').replace(/[¿¡?!"«»…]/g, ' ').replace(/\s+/g, ' ').replace(/[\s.,;:]+$/, '').trim()
  original = original.replace(/^(?:(?:oye|hola|vale|venga|bueno|a ver|por favor)[\s,.]+)+/i, '').replace(/[\s,.]+(?:por favor|porfa|gracias)$/i, '').replace(/[\s,]+[ye]$/i, '').trim()
  const t = simple(original)
  if (t.length < 3 || t.length !== original.length) return null
  // Varias frases: a la IA.
  if (/[.;]\s/.test(t)) return null

  const nota = 'dicho'
  const accion = (p: Propuesta): Entendido => ({ acciones: [p], preguntas: [] })
  let m: RegExpExecArray | null

  const p = t.includes(',') ? null : pregunta(t, original, c, hoy, ultima)
  if (p) return { acciones: [], preguntas: [p] }
  if (/^(?:que|quien|cuando|cuanto|cuantos|donde|como|cual|por que|a quien|y)\b/.test(t)) return null

  // --- «Sin avisos hasta el lunes» (el lunes ya vuelven).
  if ((m = new RegExp(`^(?:sin avisos|no me avises|pausa los avisos|quita los avisos|saca los avisos)(?: de nada)? hasta (${CUANDO})$`).exec(t))) {
    const dia = resolverCuando(m[1], hoy)
    if (!dia) return null
    const antes = new Date(`${dia}T00:00:00Z`)
    if (dia > hoy) antes.setUTCDate(antes.getUTCDate() - 1)
    return accion({ nota, destino: 'pausa', hasta: antes.toISOString().slice(0, 10) })
  }

  // --- La compra.
  const compra =
    new RegExp(`^(?:apunta|apuntame|anota|anotame|anade|anademe|pon|ponme|pone|poneme|mete|agrega|agregame|suma|sumame) (.+) (?:en|a) (?:la )?(?:lista(?: de (?:la )?compra)?|compra)$`).exec(t) ??
    new RegExp(`^(?:apunta|anota|anade|pon|pone|mete|agrega|suma) (?:en|a) (?:la )?(?:lista(?: de (?:la )?compra)?|compra)[:,]? (.+)$`).exec(t) ??
    /^(?:compra|comprar|hay que comprar|tengo que comprar|tenemos que comprar|falta|faltan|nos falta|nos faltan|se ha acabado|se han acabado|se acabo|se acabaron|no queda|no quedan) (.+)$/.exec(t)
  if (compra) {
    const trozo = compra[1]
    const desde = t.indexOf(trozo, compra[0].indexOf(trozo))
    if (NO_ES_COMPRA.test(trozo) || resolverCuando(trozo, hoy)) return null
    const cosas = articulos(original.slice(desde, desde + trozo.length))
    // «Leche y llamar al banco»: hay algo que no se compra.
    if (!cosas || cosas.some((x) => esVerbo(simple(x.nombre).split(' ')[0]))) return null
    return { acciones: cosas.map((x) => ({ nota, destino: 'compra' as const, ...x })), preguntas: [] }
  }

  // --- Lo que ya está hecho.
  if ((m = /^(?:ya )?(?:he comprado|hemos comprado|compre|compramos) (.+)$/.exec(t))) {
    if (NO_ES_COMPRA.test(m[1])) return null
    const cosas = articulos(original.slice(-m[1].length))
    return cosas ? { acciones: cosas.map((x) => ({ nota, destino: 'comprado' as const, que: x.nombre })), preguntas: [] } : null
  }
  if ((m = /^(ayer |anteayer )?(?:ya )?(?:he|hemos|acabo de|acabamos de) (.+?)( ayer| anteayer| hoy| esta manana)?$/.exec(t))) {
    const que = m[2]
    if (/ (?:y|e|pero|que) |,/.test(que)) return null
    const [verbo, ...demas] = que.split(' ')
    if (!/(?:[ai]do|to|cho|ar|er|ir)$/.test(verbo) || demas.length === 0) return null
    const dia = resolverPasado(m[1] ?? m[3], hoy)
    const sitio = t.indexOf(que)
    if (CUIDADO_DE[verbo] && (!dia || dia === hoy)) {
      const nombre = demas.join(' ').replace(/^(?:el|la|los|las|al) /, '')
      const planta = c.plantas.filter((x) => simple(x.nombre) === nombre)
      if (planta.length === 1) return accion({ nota, destino: 'cuidado_hecho', planta_id: planta[0].id, tipo: CUIDADO_DE[verbo] })
    }
    return accion({ nota, destino: 'hecho', que: original.slice(sitio, sitio + que.length), fecha: dia })
  }

  // Lo mismo dicho como en Argentina: «ya saqué la basura», «ya regué el ficus».
  // Solo con «ya» delante y la tilde del pasado («saqué», «barrí»): sin dudas.
  if ((m = /^ya (.+?)( hoy| ayer| anoche)?$/.exec(t))) {
    const que = m[1]
    const sitio = t.indexOf(que)
    const [verbo, ...demas] = original.slice(sitio, sitio + que.length).split(' ')
    if (!/(?:é|í|amos|imos)$/i.test(verbo) || demas.length === 0 || / (?:y|e|pero|que) |,/.test(que) || CON_MIGA.test(que)) return null
    const dia = m[2] === ' anoche' ? resolverPasado(' ayer', hoy) : resolverPasado(m[2], hoy)
    const cuidado = CUIDADO_HECHO[simple(verbo)]
    if (cuidado && (!dia || dia === hoy)) {
      const nombre = simple(demas.join(' ')).replace(/^(?:el|la|los|las|al) /, '')
      const planta = c.plantas.filter((x) => simple(x.nombre) === nombre)
      if (planta.length === 1) return accion({ nota, destino: 'cuidado_hecho', planta_id: planta[0].id, tipo: cuidado })
    }
    return accion({ nota, destino: 'hecho', que: original.slice(sitio, sitio + que.length), fecha: dia })
  }

  // --- Una tarea: «recuérdame pagar el IBI el lunes».
  if ((m = /^(?:recuerdame|recuerda|recordarme|recordame|recorda|acuerdame|acordame|(?:haceme|hacerme) acordar(?: de)?|apunta|apuntame|anota|anotame|tengo que|tenemos que|hay que|necesito|que no se me olvide|no me dejes olvidar)(?: que)?(?: tengo que| hay que| tenemos que)? (.+)$/.exec(t))) {
    let tarea = m[1]
    if (CON_MIGA.test(tarea) || /,| (?:y|e|o|ni) /.test(tarea)) return null
    // Con otra persona de por medio («que lo haga Bea»), a la IA.
    const palabras = tarea.split(' ')
    if (c.personas.some((x) => palabras.includes(simple(x.nombre).split(' ')[0])) || c.gente.some((x) => palabras.includes(simple(x.nombre).split(' ')[0]))) return null
    let desde = t.length - tarea.length
    let cuando: string | null = null
    const alPrincipio = new RegExp(`^(${CUANDO}),? (?:que )?(?:tengo que |hay que )?(?=\\S)`).exec(tarea)
    const alFinal = new RegExp(` (?:para |antes de |antes del )?(${CUANDO})$`).exec(tarea)
    if (alFinal) {
      cuando = alFinal[1]
      tarea = tarea.slice(0, alFinal.index)
    } else if (alPrincipio) {
      cuando = alPrincipio[1]
      tarea = tarea.slice(alPrincipio[0].length)
      desde += alPrincipio[0].length
    }
    // Tiene que empezar por lo que hay que hacer, y no quedar otra fecha ni una hora dentro.
    if (!esVerbo(tarea.split(' ')[0]) || tarea.split(' ').length > 12 || resolverCuando(tarea, hoy) || /\b(?:a las?|sobre las|por la) /.test(tarea)) return null
    if (/^(?:comprar|ver|ir) /.test(tarea) && !cuando) return null // ¿la compra, una peli, un plan? Mejor la IA
    const deMascota = c.mascotas.filter((x) => tarea.split(' ').includes(simple(x.nombre)))
    const deCasa = c.plantas.some((x) => tarea.includes(simple(x.nombre)))
    const categoria: Categoria = deMascota.length > 0 ? 'mascota' : (PISTAS.find(([, r]) => r.test(tarea))?.[0] ?? (deCasa ? 'plantas' : 'otros'))
    return accion({
      nota,
      destino: 'tarea',
      titulo: mayuscula(original.slice(desde, desde + tarea.length).trim()).slice(0, 120),
      fecha: resolverCuando(cuando, hoy),
      categoria,
      responsable_id: /^(?:recuerdame|recordame|acuerdame|acordame|haceme|hacerme|tengo|necesito|que no se me)/.test(t) ? (c.personas.find((x) => x.yo)?.id ?? null) : null,
      mascota_id: deMascota.length === 1 ? deMascota[0].id : null,
      detalles: null,
      repetir: null,
    })
  }
  return null
}

// Un verbo en infinitivo («pagar», «ponerle»).
function esVerbo(palabra: string): boolean {
  return /^[a-z]{2,}(?:ar|er|ir)(?:me|te|se|le|les|lo|la|los|las|nos)*$/.test(palabra) && !/^(?:azucar|lugar|collar|calamar|bar|mar|par|dolar|alfiler|taller|mujer|ayer|caviar|yogur|hogar|pilar|celular)$/.test(palabra)
}
