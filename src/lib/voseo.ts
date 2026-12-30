// 🇦🇷 De «tú» y «vosotras» a «vos» y «ustedes», para las casas de Argentina.
//
// Las frases de la app se escriben UNA vez, en español de España. Al construir
// la app, `herramientas/vosYUstedes.ts` pasa cada frase por aquí y guarda las
// dos versiones: se enseña la del país de la casa. Nunca toca lo que escribe
// la gente (tareas, notas…): solo las frases del código. Los mensajes que
// llegan ya hechos del servidor pasan por aquí en el momento (`mensajeDeFuera`).
//
// Si una frase nueva usa un verbo que no está, se añade abajo. Al construir se
// avisa si queda algún «vosotras» sin pasar.

import { paisActual } from './pais.ts'

const lista = (texto: string) => Object.fromEntries(texto.trim().split(/\s+/).map((par) => par.split('>'))) as Record<string, string>

// Siempre se cambian, estén donde estén.
const PALABRAS = lista(`
  tú>vos ti>vos contigo>con_vos eres>sos vosotras>ustedes vosotros>ustedes
  vuestra>su vuestro>su vuestras>sus vuestros>sus
  puedes>podés quieres>querés tienes>tenés sabes>sabés haces>hacés dices>decís escribes>escribís eliges>elegís
  pides>pedís compartes>compartís cubres>cubrís conviertes>convertís necesitas>necesitás
  perteneces>pertenecés pierdes>perdés propones>proponés conoces>conocés lees>leés regalas>regalás repites>repetís
  mojas>mojás cambias>cambiás contestas>contestás dejas>dejás encargas>encargás creas>creás avisas>avisás
  vives>vivís abres>abrís vuelves>volvés cierras>cerrás instalas>instalás entras>entrás vienes>venís guardas>guardás
  borras>borrás pones>ponés quitas>quitás usas>usás recuerdas>recordás prefieres>preferís piensas>pensás
  sigues>seguís añades>agregás tocas>tocás pulsas>pulsás llevas>llevás hablas>hablás cuentas>contás callas>callás
  encuentras>encontrás empiezas>empezás ganas>ganás pasas>pasás sales>salís

  sois>son tenéis>tienen podéis>pueden queréis>quieren habéis>han vais>van dais>dan salís>salen veis>ven hacéis>hacen
  sabéis>saben decís>dicen empezáis>empiezan movéis>mueven cerráis>cierran pensáis>piensan contáis>cuentan
  probáis>prueban volvéis>vuelven perdéis>pierden encontráis>encuentran recordáis>recuerdan jugáis>juegan
  pedís>piden elegís>eligen repetís>repiten preferís>prefieren dormís>duermen vivís>viven compartís>comparten
  teníais>tenían estabais>estaban erais>eran ibais>iban visteis>vieron fuisteis>fueron
  añadáis>agreguen añadís>agregan queráis>quieran estáis>están bonsáis>bonsáis miréis>miren preparéis>preparen compréis>compren
  sugeriros>sugerirles recordaros>recordarles avisaros>avisarles ayudaros>ayudarles organizaros>organizarse

  sacad>saquen tocad>toquen elegid>elijan apuntad>apunten añadid>agreguen añadidla>agréguenla añadidlas>agréguenlas
  subid>suban subidla>súbanla subidlas>súbanlas revisad>revisen guardad>guarden guardadla>guárdenla mirad>miren
  usad>usen descargad>descarguen abridla>ábranla cambiadlos>cámbienlos borradlos>bórrenlos pegad>peguen
  copiad>copien escribid>escriban quitad>quiten marcad>marquen pedid>pidan pedidlo>pídanlo contestad>contesten
  probad>prueben disfrutad>disfruten ponedlo>pónganlo rellenad>completen poned>pongan haced>hagan id>vayan
  decidid>decidan decid>digan abrid>abran cambiad>cambien esperad>esperen entrad>entren
`)

// Palabras que allí son otras («cole» es el autobús: se dice «colegio»).
Object.assign(PALABRAS, lista(`
  móvil>celular móviles>celulares cole>colegio coles>colegios guardería>jardín
  coche>auto coches>autos fontanero>plomero nevera>heladera rotuladores>marcadores maleta>valija maletas>valijas tarta>torta
  caduca>vence caducan>vencen caduque>venza caducado>vencido caducada>vencida caducados>vencidos caducadas>vencidas caducidad>vencimiento
  autobús>colectivo festivo>feriado festivos>feriados
`))
delete PALABRAS.ganas // «Vuestras ganas» es un nombre.
delete PALABRAS.cuentas // Y «las cuentas», también.
delete PALABRAS.id // Es una palabra del código, no de una frase.

// Lo que se le pide a una persona. Solo al empezar la frase o detrás de un
// signo («Elige…», «…: elige», «y elige» si está claro): «Bea elige» se queda.
const PETICIONES = lista(`
  elige>elegí escribe>escribí añade>agregá apunta>apuntá toca>tocá pulsa>pulsá busca>buscá cambia>cambiá
  comprueba>comprobá mira>mirá prueba>probá revisa>revisá quita>quitá pon>poné haz>hacé di>decí ve>andá ten>tené
  sal>salí ven>vení usa>usá abre>abrí cierra>cerrá entra>entrá espera>esperá crea>creá guarda>guardá deja>dejá
  recarga>recargá instala>instalá invita>invitá pide>pedí copia>copiá comparte>compartí manda>mandá envía>enviá
  borra>borrá marca>marcá sube>subí baja>bajá sigue>seguí vuelve>volvé intenta>intentá activa>activá
  desactiva>desactivá actualiza>actualizá rellena>completá reduce>reducí recuerda>recordá habla>hablá suelta>soltá
  cuenta>contá lee>leé saca>sacá riega>regá pesa>pesá repite>repetí piensa>pensá explica>explicá contesta>contestá
  descarga>descargá ordena>ordená selecciona>seleccioná acepta>aceptá confirma>confirmá reparte>repartí
  limpia>limpiá lava>lavá corta>cortá despunta>despuntá pulveriza>pulverizá coloca>colocá mantén>mantené
  aparta>apartá recorta>recortá evita>evitá protege>protegé gira>girá retira>retirá siembra>sembrá
  sumerge>sumergí vigila>vigilá aprovecha>aprovechá coge>sacá respeta>respetá descansa>descansá
  dicta>dictá disfruta>disfrutá
`)

// Con el pronombre pegado no hay duda: se cambian siempre.
const PEGADOS = lista(`
  actívalos>activalos acuérdate>acordate añádela>agregala añádelas>agregalas añádelo>agregalo añádelos>agregalos
  cámbiala>cambiala cámbialo>cambialo ciérrala>cerrala ciérralo>cerralo compruébalo>comprobalo confírmalo>confirmalo
  corrígela>corregila corrígelo>corregilo córtala>cortala córtalas>cortalas cuéntame>contame cuídate>cuidate
  despúntala>despuntala devuélvelas>devolvelas díctalo>dictalo dímelo>decímelo dime>decime elígela>elegila
  elígelo>elegilo escríbelo>escribilo escríbela>escribila explícalo>explicalo fíate>confiá gírala>girala
  guárdala>guardala guárdalo>guardalo guíalas>guialas guíalo>guialo hazme>haceme hazlo>hacelo inténtalo>intentalo
  lávate>lavate mándale>mandale mándalo>mandalo mándala>mandala márcala>marcala márcalas>marcalas márcalo>marcalo
  métela>metela mírala>mirala míralas>miralas míralo>miralo pégalo>pegalo pídeme>pedime pídemelo>pedímelo
  pídeselo>pedíselo plántalos>plantalos ponle>ponele ponla>ponela ponlo>ponelo ponte>ponete pregúntame>preguntame
  protégela>protegela pulverízala>pulverizala pulverízalo>pulverizalo recórtala>recortala repártela>repartila
  repártelo>repartilo revísala>revisala revísalo>revisalo riégala>regala átala>atala escúrrela>escurrila sorpréndenos>sorprendenos suéltalo>soltalo
  tápala>tapala trátalo>tratalo únete>unite quítala>quitala quítalo>quitalo ábrelo>abrilo ábrela>abrila
  recuérdame>recordame espérate>esperate déjala>dejala déjalo>dejalo úsala>usala úsalo>usalo tócala>tocala tócalo>tocalo
  recárgala>recargala instálala>instalala pídelo>pedilo pídela>pedila sácala>sacala
`)

const conMayuscula = (original: string, nueva: string) => (original[0] === original[0].toLocaleUpperCase('es') ? nueva[0].toLocaleUpperCase('es') + nueva.slice(1) : nueva)
const cambiar = (dic: Record<string, string>) => (palabra: string) => {
  const nueva = Object.hasOwn(dic, palabra.toLowerCase()) ? dic[palabra.toLowerCase()] : null
  return nueva ? conMayuscula(palabra, nueva.replace('_', ' ')) : palabra
}
const palabra = cambiar({ ...PALABRAS, ...PEGADOS })
const peticion = cambiar(PETICIONES)

// Las formas de «vosotras» que son regulares («necesitéis», «guardáis»).
const ACABADAS: [RegExp, string][] = [
  [/asteis$/i, 'aron'],
  [/isteis$/i, 'ieron'],
  [/([aeidbr])réis$/i, '$1rán'],
  [/([aei])ríais$/i, '$1rían'],
  [/áis$/i, 'an'],
  [/éis$/i, 'en'],
]
const deVosotras = (p: string) => /(?:[áé]is|steis|íais)$/i.test(p)
function regular(p: string): string {
  for (const [re, fin] of ACABADAS) if (re.test(p)) return p.replace(re, fin)
  return p
}

// Frases que las reglas de abajo no harían bien: cómo quedan en Argentina (o
// tal cual, si parecen una petición y no lo son: «Toca regar»).
const FRASES: [RegExp, string][] = [
  [/la foto vuestra|foto vuestra/g, 'foto propia'],
  [/un plan al azar de los vuestros/gi, 'Un plan al azar de su lista'],
  [/(?<!\p{L})(la|las|los|como) vuestr([oa]s?)(?=\s*(?:[.,:;)»]|$|y ))/giu, '$1 propi$2'],
  [/fíate de/g, 'guiate por'],
  [/(?<!\p{L})(?:toca (?:regar|abonar|hacer|el $)|riega…|respira y aprovecha|corta \(|prueba gratis|cuenta como|pesa (?:más|mucho)|entra (?:del|con su)|vuelve (?:hoy|a florecer)|guarda agua|marca, veterinario|deja más hueco)/giu, '$&'],
  // A los hijos allí se los va a buscar («recoger» la mesa, no).
  [/(?<!\p{L})(llevar? (?:y|ni|o) )recoge(r?)(?!\p{L})/giu, '$1busca$2'],
  [/(?<!\p{L})Recoger(?= a (?!\p{Ll}))/gu, 'Buscar'],
  [/(?<!\p{L})recoger(?= a |\s*(?:$|[\ue100-\ue1ff]))/gu, 'buscar'],
  [/^\s*Vale\s*$/g, 'Dale'],
  // Un trozo suelto («Toca» + la fecha): no se le pide nada a nadie.
  [/^[^\p{L}]*(?:toca|entra|sale|pesa|marca|prueba|baja|aparta)\s*$/giu, '$&'],
]

const claves = (dic: Record<string, string>) => Object.keys(dic).sort((a, b) => b.length - a.length).join('|')
const Mayuscula = (p: string) => p[0].toLocaleUpperCase('es') + p.slice(1)
const conMayusculas = Object.keys(PETICIONES).map(Mayuscula).sort((a, b) => b.length - a.length).join('|')
// En mayúscula, si no va detrás de otra palabra; en minúscula, detrás de un
// signo («Para dictar, usa…») o de «luego», «primero», «ahora»…
const AL_EMPEZAR = new RegExp(`(?<![\\p{L}\\d,]\\s*)(?:${conMayusculas})(?!\\p{L})`, 'gu')
const TRAS_UN_SIGNO = new RegExp(`(?<=[.:;,!?¡¿…«(·]\\s*|(?<!\\p{L})(?:luego|ahora|también|entonces|después|primero) )(?:${claves(PETICIONES)})(?!\\p{L})`, 'gu')
// «Elige una y guarda»: si la frase ya pide algo, lo que sigue también.
const TRAS_Y = new RegExp(`(?<=(?<!\\p{L})(?:y|e|o) )(?:${claves(PETICIONES)})(?!\\p{L})`, 'giu')
const SIN_DUDA = new RegExp(`(?<=(?<!\\p{L})(?:y|o) )(?:elige|escribe|pulsa|añade|pon|haz|comprueba|revisa|prueba|recarga|coge)(?!\\p{L})`, 'giu')
const PALABRA = /\p{L}+/gu

const DE_COMPUTADORA: Record<string, string> = { este: 'esta', el: 'la', un: 'una', del: 'de la', al: 'a la', otro: 'otra', mismo: 'misma', u: 'o' }

export function aVos(texto: string): string {
  // Lo que ya está bien se aparta y se vuelve a poner al final.
  const apartado: string[] = []
  let t = texto
  for (const [re, nueva] of FRASES) {
    t = t.replace(re, (...todo) => {
      const trozo = todo[0] as string
      apartado.push(nueva === '$&' ? trozo : trozo.replace(new RegExp(re.source.replace(/\(\?=.*$/, ''), re.flags), nueva))
      return String.fromCharCode(0xe000 + apartado.length - 1)
    })
  }
  // «este ordenador» → «esta computadora»; «móvil u ordenador» → «celular o computadora».
  t = t.replace(/(?<!\p{L})(?:(este|el|un|del|al|otro|mismo|u) )?ordenador(es)?(?!\p{L})/giu, (_t, antes: string | undefined, varios: string | undefined) =>
    `${antes ? `${conMayuscula(antes, DE_COMPUTADORA[antes.toLowerCase()])} ` : ''}computadora${varios ? 's' : ''}`,
  )
  // «os lo recuerda» → «se lo recuerda»; «os vais» → «se van»; «os avisa» → «les avisa».
  t = t.replace(/(?<!\p{L})os(?= (\p{L}+))/giu, (os, detras: string) =>
    conMayuscula(os, /^l[oa]s?$/i.test(detras) || deVosotras(detras) || /^(?:vais|dais|sois)$/i.test(detras) ? 'se' : 'les'),
  )
  t = t.replace(/[^.!?¡¿]+/g, (frase) => {
    const pide = frase.replace(AL_EMPEZAR, peticion).replace(TRAS_UN_SIGNO, peticion).replace(SIN_DUDA, peticion)
    const yaPide = pide !== frase || Object.hasOwn(PEGADOS, /\p{L}+/u.exec(frase)?.[0].toLowerCase() ?? '')
    return yaPide ? pide.replace(TRAS_Y, peticion) : pide
  })
  t = t.replace(PALABRA, (p) => {
    const nueva = palabra(p)
    return nueva === p && !Object.hasOwn(PALABRAS, p.toLowerCase()) ? regular(p) : nueva
  })
  return t.replace(/[\ue000-\ue0ff]/g, (c) => apartado[c.charCodeAt(0) - 0xe000])
}

// Un mensaje que llega ya hecho del servidor o de la base de datos.
export const mensajeDeFuera = <T extends string | null | undefined>(texto: T): T => (texto && paisActual() === 'AR' ? (aVos(texto) as T) : texto)

// Para avisar al construir: ¿ha quedado algún «vosotras»?
export const quedaVosotras = (texto: string) => /(?<!\p{L})(?:os|vosotr[oa]s|vuestr[oa]s?|\p{L}+[áé]is|\p{L}+steis)(?!\p{L})/iu.test(texto.replace(/bonsáis/gi, ''))
