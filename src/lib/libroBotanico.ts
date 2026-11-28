// 📖 El libro de las plantas: cómo se cuida cada una según la estación del
// año y el sitio donde está. Lo de este archivo viene dentro de la app (no
// se pide a ningún sitio). Para las plantas que no están aquí, la IA puede
// buscar su ficha una vez y se guarda en la planta (plantas.ficha).
//
// Los días de riego son orientativos, para una planta en maceta en España:
// la regla de verdad es mirar la tierra. Lo de si es tóxica para perros y
// gatos sigue las listas de la ASPCA (la sociedad protectora de EE. UU.);
// ante la duda, se avisa.

export type Estacion = 'primavera' | 'verano' | 'otono' | 'invierno'
export type Luz = 'sol' | 'mucha' | 'media' | 'poca'
export type Humedad = 'baja' | 'media' | 'alta'
export type Mascotas = 'segura' | 'toxica' | 'muy_toxica' | 'no_se'
export type Donde = 'interior' | 'exterior' | 'ambos'

// Lo que sabemos de una planta (igual si viene del libro o de la IA).
export type Ficha = {
  comun: string
  cientifico: string
  familia?: string
  origen?: string
  donde: Donde
  luz: Luz
  // Cada cuántos días se riega, más o menos, en cada estación.
  riego: Record<Estacion, number>
  comoRegar?: string
  // De qué mes a qué mes (1-12, puede dar la vuelta: de 10 a 3) y cada cuántos días.
  abono: { desde: number; hasta: number; cada: number } | null
  // La temperatura más baja que aguanta (°C).
  minima: number
  humedad: Humedad
  mascotas: Mascotas
  notaMascotas?: string
  trasplante?: string
  poda?: string
  // Meses de flor (de… a…).
  flor?: [number, number]
  consejo: string
}

// Una ficha del libro: además, cómo la llama la gente y su página de la Wikipedia.
export type Especie = Ficha & {
  clave: string
  nombres: string[]
  // No es esta planta si el nombre lleva alguna de estas palabras («rosa del desierto»).
  excepto?: string[]
  wiki: string
  dibujo: string
}

// La ficha que ha buscado la IA (se guarda en plantas.ficha).
export type FichaDeLaIA = Ficha & { de: 'ia'; para: string; creada: string }

const r = (primavera: number, verano: number, otono: number, invierno: number) => ({ primavera, verano, otono, invierno })
const ab = (desde: number, hasta: number, cada: number) => ({ desde, hasta, cada })

export const LIBRO: Especie[] = [
  // --- De interior ---------------------------------------------------
  {
    clave: 'potos', comun: 'Potos', cientifico: 'Epipremnum aureum', wiki: 'Epipremnum aureum', dibujo: '🌿',
    nombres: ['potos', 'poto', 'pothos', 'potus', 'epipremnum', 'hiedra del diablo'],
    familia: 'Aráceas', origen: 'Islas de la Polinesia Francesa',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Deja que se seque la capa de arriba de la tierra entre riegos. Si las hojas amarillean, suele ser por exceso de agua; si pierden las manchas claras, le falta luz.',
  },
  {
    clave: 'monstera', comun: 'Monstera', cientifico: 'Monstera deliciosa', wiki: 'Monstera deliciosa', dibujo: '🌿',
    nombres: ['monstera', 'monstera deliciosa', 'costilla de adan', 'ceriman'],
    familia: 'Aráceas', origen: 'Selvas de México y Centroamérica',
    donde: 'interior', luz: 'media', riego: r(7, 6, 10, 14), abono: ab(3, 9, 30), minima: 12, humedad: 'alta',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera. Ponle un tutor de fibra de coco para que trepe.',
    consejo: 'Limpia sus hojas grandes con un paño húmedo: así respira y aprovecha mejor la luz. Las raíces que salen del tallo no se cortan: guíalas hacia la tierra o el tutor.',
  },
  {
    clave: 'ficus', comun: 'Ficus', cientifico: 'Ficus benjamina', wiki: 'Ficus benjamina', dibujo: '🌳',
    nombres: ['ficus', 'ficus benjamina', 'benjamina', 'ficus benjamin', 'ficus pumila'],
    familia: 'Moráceas', origen: 'Sur de Asia y norte de Australia',
    donde: 'interior', luz: 'mucha', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 13, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia blanca (látex) irrita la boca y la piel de perros y gatos.',
    trasplante: 'Cada 2 años, en primavera.',
    consejo: 'No la cambies de sitio: con los cambios de luz o las corrientes de aire suele tirar muchas hojas (luego se recupera).',
  },
  {
    clave: 'ficus-lyrata', comun: 'Ficus lira', cientifico: 'Ficus lyrata', wiki: 'Ficus lyrata', dibujo: '🌳',
    nombres: ['ficus lyrata', 'lyrata', 'ficus lira', 'ficus pandurata', 'pandurata'],
    familia: 'Moráceas', origen: 'África occidental tropical',
    donde: 'interior', luz: 'mucha', riego: r(7, 6, 10, 14), abono: ab(3, 9, 30), minima: 15, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia blanca (látex) irrita la boca y la piel de perros y gatos.',
    trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Gírala un poco cada mes para que crezca recta y limpia sus hojas con un paño húmedo. No le gustan los cambios de sitio ni las corrientes.',
  },
  {
    clave: 'gomero', comun: 'Gomero', cientifico: 'Ficus elastica', wiki: 'Ficus elastica', dibujo: '🌳',
    nombres: ['ficus elastica', 'elastica', 'gomero', 'arbol del caucho', 'caucho', 'ficus robusta'],
    familia: 'Moráceas', origen: 'Noreste de la India y sudeste asiático',
    donde: 'interior', luz: 'mucha', riego: r(10, 7, 12, 18), abono: ab(3, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia blanca (látex) irrita la boca y la piel de perros y gatos.',
    trasplante: 'Cada 2 años, en primavera.', poda: 'En primavera, si se estira mucho: brotará por los lados.',
    consejo: 'Mejor quedarse corta de agua que pasarse. Limpia sus hojas brillantes con un paño húmedo.',
  },
  {
    clave: 'ficus-ginseng', comun: 'Ficus ginseng', cientifico: 'Ficus microcarpa', wiki: 'Ficus microcarpa', dibujo: '🌳',
    nombres: ['ficus ginseng', 'ginseng', 'ficus microcarpa', 'microcarpa', 'ficus retusa'],
    familia: 'Moráceas', origen: 'Sudeste asiático',
    donde: 'interior', luz: 'mucha', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia blanca (látex) irrita la boca y la piel de perros y gatos.',
    trasplante: 'Cada 2 años, en primavera, con tierra para bonsáis.',
    poda: 'Cuando un brote tenga 6 u 8 hojas, córtalo dejando 2.',
    consejo: 'Riega cuando la tierra empiece a secarse, sin dejar que se seque del todo ni encharcarla. Le gusta la luz, pero no el sol fuerte de mediodía.',
  },
  {
    clave: 'sansevieria', comun: 'Sansevieria', cientifico: 'Dracaena trifasciata', wiki: 'Sansevieria trifasciata', dibujo: '🪴',
    nombres: ['sansevieria', 'sanseviera', 'sansevieria trifasciata', 'dracaena trifasciata', 'lengua de suegra', 'espada de san jorge'],
    familia: 'Asparagáceas', origen: 'África occidental',
    donde: 'interior', luz: 'poca', riego: r(14, 10, 21, 30), abono: ab(4, 9, 45), minima: 10, humedad: 'baja',
    mascotas: 'toxica', trasplante: 'Cada 2 o 3 años, cuando las raíces llenen la maceta.',
    consejo: 'Es casi imposible de matar… salvo con exceso de agua: riega solo cuando la tierra esté seca del todo y sin mojar el centro de las hojas.',
  },
  {
    clave: 'zamioculca', comun: 'Zamioculca', cientifico: 'Zamioculcas zamiifolia', wiki: 'Zamioculcas zamiifolia', dibujo: '🪴',
    nombres: ['zamioculca', 'zamioculcas', 'zamio', 'planta zz', 'planta de la eternidad'],
    familia: 'Aráceas', origen: 'África oriental',
    donde: 'interior', luz: 'poca', riego: r(14, 10, 21, 30), abono: ab(4, 9, 45), minima: 12, humedad: 'baja',
    mascotas: 'toxica', trasplante: 'Cada 2 o 3 años, en primavera.',
    consejo: 'Guarda agua en sus raíces gordas: riega poco y nunca dejes agua en el plato. Si amarillea, casi siempre es por exceso de riego.',
  },
  {
    clave: 'espatifilo', comun: 'Espatifilo', cientifico: 'Spathiphyllum wallisii', wiki: 'Spathiphyllum', dibujo: '🤍',
    nombres: ['espatifilo', 'spathiphyllum', 'espatifilum', 'cuna de moises', 'lirio de la paz', 'bandera blanca'],
    familia: 'Aráceas', origen: 'Selvas de América tropical',
    donde: 'interior', luz: 'media', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 15, humedad: 'alta',
    mascotas: 'toxica', flor: [4, 9], trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Ella misma te avisa: si las hojas se caen lacias, tiene sed (riégala y en unas horas se levanta). Si no florece, necesita algo más de luz, sin sol directo.',
  },
  {
    clave: 'calathea', comun: 'Calathea', cientifico: 'Goeppertia (antes Calathea)', wiki: 'Calathea', dibujo: '🌿',
    nombres: ['calathea', 'calatea', 'goeppertia', 'maranta', 'planta de la oracion', 'planta que reza', 'ctenanthe', 'stromanthe'],
    familia: 'Marantáceas', origen: 'Selvas de Sudamérica',
    donde: 'interior', luz: 'media', riego: r(5, 4, 7, 10), abono: ab(4, 9, 30), minima: 16, humedad: 'alta',
    mascotas: 'segura', trasplante: 'Cada 2 años, en primavera.',
    comoRegar: 'Con agua sin cal (de lluvia, filtrada o que haya reposado un día), con la tierra siempre algo húmeda y nunca encharcada.',
    consejo: 'Las puntas secas y marrones son por falta de humedad o por la cal del agua. Por la noche levanta sus hojas: es normal.',
  },
  {
    clave: 'cinta', comun: 'Cinta', cientifico: 'Chlorophytum comosum', wiki: 'Chlorophytum comosum', dibujo: '🌿',
    nombres: ['cinta', 'malamadre', 'lazo de amor', 'chlorophytum', 'clorofito', 'planta arana'],
    familia: 'Asparagáceas', origen: 'Sudáfrica',
    donde: 'ambos', luz: 'media', riego: r(7, 4, 10, 14), abono: ab(3, 9, 30), minima: 5, humedad: 'media',
    mascotas: 'segura', notaMascotas: 'A los gatos les encanta mordisquearla, pero no es tóxica.',
    trasplante: 'Cada año o dos, en primavera: crece deprisa.',
    consejo: 'Los hijuelos que cuelgan se pueden cortar y plantar en otra maceta: enraízan enseguida. Las puntas marrones suelen ser por la cal del agua.',
  },
  {
    clave: 'helecho', comun: 'Helecho', cientifico: 'Nephrolepis exaltata', wiki: 'Nephrolepis exaltata', dibujo: '🌿',
    nombres: ['helecho', 'helecho de boston', 'helecho espada', 'nephrolepis', 'nefrolepis', 'culantrillo'],
    familia: 'Nefrolepidáceas', origen: 'Zonas tropicales de América',
    donde: 'ambos', luz: 'media', riego: r(4, 3, 6, 8), abono: ab(3, 9, 30), minima: 10, humedad: 'alta',
    mascotas: 'segura', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Que la tierra no se seque nunca del todo y pulverízalo a menudo: el aire seco y el sol directo le ponen las hojas marrones.',
  },
  {
    clave: 'orquidea', comun: 'Orquídea', cientifico: 'Phalaenopsis', wiki: 'Phalaenopsis', dibujo: '🌸',
    nombres: ['orquidea', 'phalaenopsis', 'falaenopsis', 'orquidea mariposa'],
    familia: 'Orquidáceas', origen: 'Selvas del sudeste asiático',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(3, 10, 15), minima: 15, humedad: 'alta',
    mascotas: 'segura', flor: [12, 4],
    trasplante: 'Cada 2 años, después de florecer, en corteza de pino (nunca en tierra normal).',
    comoRegar: 'Sumerge la maceta 10 minutos en agua sin cal y escúrrela bien. Si las raíces están plateadas, tiene sed; si están verdes, aún no.',
    consejo: 'Cuando se le caigan las flores, corta la vara por encima del segundo nudo: muchas veces vuelve a florecer. En otoño le vienen bien unas noches algo más frescas.',
  },
  {
    clave: 'kentia', comun: 'Kentia', cientifico: 'Howea forsteriana', wiki: 'Howea forsteriana', dibujo: '🌴',
    nombres: ['kentia', 'howea', 'palmera de salon', 'palmera de interior', 'palmera kentia'],
    familia: 'Arecáceas', origen: 'Isla de Lord Howe (Australia)',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(4, 9, 30), minima: 10, humedad: 'media',
    mascotas: 'segura', trasplante: 'Cada 3 años, en primavera: no le gusta que le toquen las raíces.',
    consejo: 'Es de las palmeras que mejor aguantan la poca luz. Las puntas secas suelen ser por el aire seco o la cal del agua: córtalas sin llegar a lo verde.',
  },
  {
    clave: 'areca', comun: 'Areca', cientifico: 'Dypsis lutescens', wiki: 'Dypsis lutescens', dibujo: '🌴',
    nombres: ['areca', 'dypsis', 'palmera areca', 'palmera bambu', 'chrysalidocarpus', 'crisalidocarpus'],
    familia: 'Arecáceas', origen: 'Madagascar',
    donde: 'interior', luz: 'mucha', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 12, humedad: 'alta',
    mascotas: 'segura', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Necesita mucha luz y humedad. Si las hojas amarillean, puede ser por la cal del agua o por falta de abono.',
  },
  {
    clave: 'dracena', comun: 'Drácena', cientifico: 'Dracaena fragrans', wiki: 'Dracaena fragrans', dibujo: '🌴',
    nombres: ['dracena', 'dracaena', 'dracaena fragrans', 'dracaena marginata', 'marginata', 'massangeana', 'palo de brasil', 'tronco de brasil', 'palo de agua'],
    familia: 'Asparagáceas', origen: 'África tropical',
    donde: 'interior', luz: 'media', riego: r(10, 7, 14, 21), abono: ab(3, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'toxica', trasplante: 'Cada 2 o 3 años, en primavera.',
    consejo: 'Mejor quedarse corta de agua que pasarse. Las puntas marrones suelen ser por la cal o el cloro del agua: usa agua que haya reposado un día.',
  },
  {
    clave: 'yuca', comun: 'Yuca', cientifico: 'Yucca gigantea (Yucca elephantipes)', wiki: 'Yucca gigantea', dibujo: '🌴',
    nombres: ['yuca', 'yucca', 'izote', 'yucca elephantipes', 'yucca gigantea'],
    familia: 'Asparagáceas', origen: 'México y Centroamérica',
    donde: 'ambos', luz: 'mucha', riego: r(10, 7, 14, 21), abono: ab(4, 9, 30), minima: 0, humedad: 'baja',
    mascotas: 'toxica', trasplante: 'Cada 2 o 3 años, en primavera.',
    consejo: 'Necesita mucha luz: con poca, sus hojas se estiran y se doblan. Riega cuando la tierra esté seca a unos centímetros.',
  },
  {
    clave: 'peperomia', comun: 'Peperomia', cientifico: 'Peperomia', wiki: 'Peperomia', dibujo: '🌿',
    nombres: ['peperomia', 'peperomia obtusifolia', 'peperomia caperata'],
    familia: 'Piperáceas', origen: 'Selvas de América tropical',
    donde: 'interior', luz: 'media', riego: r(10, 7, 14, 21), abono: ab(4, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'segura', trasplante: 'Cada 2 o 3 años: le gustan las macetas pequeñas.',
    consejo: 'Sus hojas carnosas guardan agua: deja que se seque la tierra entre riegos. Pasarse de agua es lo que más daño le hace.',
  },
  {
    clave: 'pilea', comun: 'Pilea', cientifico: 'Pilea peperomioides', wiki: 'Pilea peperomioides', dibujo: '🌿',
    nombres: ['pilea', 'pilea peperomioides', 'planta china del dinero', 'planta de las monedas', 'planta del misionero'],
    familia: 'Urticáceas', origen: 'Montañas del sur de China',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 8, humedad: 'media',
    mascotas: 'segura', trasplante: 'Cada año o dos, en primavera.',
    consejo: 'Gírala cada semana: se inclina hacia la luz. Los hijuelos que salen alrededor se pueden separar y regalar.',
  },
  {
    clave: 'filodendro', comun: 'Filodendro', cientifico: 'Philodendron', wiki: 'Philodendron', dibujo: '🌿',
    nombres: ['filodendro', 'filodendron', 'philodendron', 'philodendro'],
    familia: 'Aráceas', origen: 'Selvas de América tropical',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 13, humedad: 'alta',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Si es trepador, ponle un tutor de fibra de coco: crece más y con hojas más grandes. Deja secar la capa de arriba de la tierra entre riegos.',
  },
  {
    clave: 'anturio', comun: 'Anturio', cientifico: 'Anthurium andraeanum', wiki: 'Anthurium andraeanum', dibujo: '🌺',
    nombres: ['anturio', 'anthurium', 'anthurium andraeanum'],
    familia: 'Aráceas', origen: 'Colombia y Ecuador',
    donde: 'interior', luz: 'media', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 15, humedad: 'alta',
    mascotas: 'toxica', flor: [3, 10], trasplante: 'Cada 2 años, en primavera, en tierra suelta (con corteza o fibra de coco).',
    consejo: 'Con buena luz (sin sol directo) y algo de humedad, florece casi todo el año. Corta las flores cuando se pongan verdes o marrones.',
  },
  {
    clave: 'flor-de-pascua', comun: 'Flor de Pascua', cientifico: 'Euphorbia pulcherrima', wiki: 'Euphorbia pulcherrima', dibujo: '🌺',
    nombres: ['flor de pascua', 'poinsettia', 'pascuero', 'flor de navidad', 'flor de nochebuena', 'nochebuena', 'estrella federal', 'euphorbia pulcherrima'],
    familia: 'Euforbiáceas', origen: 'México',
    donde: 'interior', luz: 'mucha', riego: r(5, 4, 5, 6), abono: ab(4, 9, 30), minima: 13, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia blanca irrita la boca y la tripa de perros y gatos. No suele ser grave, pero mejor fuera de su alcance.',
    flor: [11, 2], trasplante: 'En primavera, cuando pierda las hojas rojas, si quieres conservarla.',
    poda: 'Al final del invierno, corta los tallos a unos 15 cm para que brote con fuerza.',
    consejo: 'Necesita luz, lejos de corrientes y radiadores. Riega cuando la superficie esté seca, sin encharcar. Para que vuelva a ponerse roja, desde octubre necesita 14 horas de oscuridad cada noche.',
  },
  {
    clave: 'cheflera', comun: 'Cheflera', cientifico: 'Schefflera arboricola', wiki: 'Schefflera arboricola', dibujo: '🌳',
    nombres: ['cheflera', 'chefflera', 'schefflera', 'arbol paraguas', 'arbolito paraguas'],
    familia: 'Araliáceas', origen: 'Taiwán y sur de China',
    donde: 'interior', luz: 'mucha', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 10, humedad: 'media',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.', poda: 'En primavera, si se pone larguirucha: brotará más frondosa.',
    consejo: 'Le gusta la luz y que la tierra se seque un poco entre riegos. Si tira hojas, suele ser por frío, corrientes o exceso de agua.',
  },
  {
    clave: 'bambu-suerte', comun: 'Bambú de la suerte', cientifico: 'Dracaena sanderiana', wiki: 'Dracaena sanderiana', dibujo: '🎋',
    nombres: ['bambu de la suerte', 'lucky bamboo', 'dracaena sanderiana', 'sanderiana', 'bambu chino'],
    familia: 'Asparagáceas', origen: 'África central',
    donde: 'interior', luz: 'media', riego: r(14, 10, 14, 14), abono: ab(3, 9, 60), minima: 15, humedad: 'media',
    mascotas: 'toxica',
    comoRegar: 'Si está en agua, que cubra las raíces y cámbiala cada 1 o 2 semanas (mejor sin cal). Si está en tierra, que esté algo húmeda.',
    consejo: 'Sin sol directo, que amarillea. Si el agua huele mal o las raíces se ponen negras, limpia el jarrón y corta lo podrido.',
  },
  {
    clave: 'begonia', comun: 'Begonia', cientifico: 'Begonia', wiki: 'Begonia', dibujo: '🌸',
    nombres: ['begonia', 'begonia rex', 'begonia maculata'],
    familia: 'Begoniáceas', origen: 'Zonas tropicales de América, Asia y África',
    donde: 'ambos', luz: 'media', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 12, humedad: 'media',
    mascotas: 'toxica', flor: [5, 10], trasplante: 'Cada año o dos, en primavera.',
    consejo: 'No mojes sus hojas, que les salen manchas y hongos: riega la tierra. Le gusta la humedad en el aire, así que pon la maceta sobre un plato con piedras y agua.',
  },
  {
    clave: 'tradescantia', comun: 'Tradescantia', cientifico: 'Tradescantia', wiki: 'Tradescantia zebrina', dibujo: '🌿',
    nombres: ['tradescantia', 'amor de hombre', 'zebrina', 'tradescantia zebrina', 'tradescantia pallida', 'tradescantia fluminensis'],
    familia: 'Commelináceas', origen: 'América, de México a Argentina',
    donde: 'ambos', luz: 'mucha', riego: r(7, 4, 10, 14), abono: ab(3, 9, 30), minima: 5, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Su savia irrita la piel y la boca de perros y gatos.',
    trasplante: 'Cada año, en primavera, o haz esquejes nuevos.',
    consejo: 'Crece muy deprisa: despúntala para que se ponga frondosa. Los trozos que cortes echan raíces en un vaso de agua. Con poca luz pierde el color.',
  },
  {
    clave: 'cactus-navidad', comun: 'Cactus de Navidad', cientifico: 'Schlumbergera', wiki: 'Schlumbergera', dibujo: '🌺',
    nombres: ['cactus de navidad', 'schlumbergera', 'santa teresita', 'cactus de pascua', 'cactus de accion de gracias', 'zygocactus', 'flor de cangrejo'],
    familia: 'Cactáceas', origen: 'Selvas de Brasil',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 7), abono: ab(3, 9, 30), minima: 10, humedad: 'media',
    mascotas: 'segura', flor: [11, 1], trasplante: 'Cada 2 o 3 años, en primavera, después de florecer.',
    consejo: 'No es un cactus del desierto: no le gusta el sol fuerte ni pasar sed. Mientras tenga capullos, no la cambies de sitio ni la gires, o se le caerán.',
  },
  {
    clave: 'aspidistra', comun: 'Aspidistra', cientifico: 'Aspidistra elatior', wiki: 'Aspidistra elatior', dibujo: '🌿',
    nombres: ['aspidistra', 'pilistra', 'planta de hierro', 'hoja de salon'],
    familia: 'Asparagáceas', origen: 'Japón y China',
    donde: 'ambos', luz: 'poca', riego: r(10, 7, 14, 21), abono: ab(4, 9, 30), minima: -5, humedad: 'media',
    mascotas: 'segura', trasplante: 'Cada 3 o 4 años, en primavera: crece despacio.',
    consejo: 'La «planta de hierro»: aguanta poca luz, frío y descuidos. Solo le sientan mal el sol directo y el encharcamiento.',
  },
  {
    clave: 'croton', comun: 'Crotón', cientifico: 'Codiaeum variegatum', wiki: 'Codiaeum variegatum', dibujo: '🍂',
    nombres: ['croton', 'codiaeum'],
    familia: 'Euforbiáceas', origen: 'Sudeste asiático e islas del Pacífico',
    donde: 'interior', luz: 'mucha', riego: r(5, 4, 7, 10), abono: ab(3, 9, 30), minima: 15, humedad: 'alta',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Sin luz pierde sus colores; con frío o corrientes tira las hojas. Que la tierra no se seque del todo.',
  },
  {
    clave: 'alocasia', comun: 'Alocasia', cientifico: 'Alocasia', wiki: 'Alocasia', dibujo: '🌿',
    nombres: ['alocasia', 'oreja de elefante', 'colocasia'],
    familia: 'Aráceas', origen: 'Selvas del sudeste asiático',
    donde: 'interior', luz: 'media', riego: r(5, 4, 7, 10), abono: ab(4, 9, 30), minima: 15, humedad: 'alta',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.',
    consejo: 'En invierno puede perder hojas y descansar: riega menos y no la abones. Le encanta la humedad.',
  },
  {
    clave: 'dieffenbachia', comun: 'Dieffenbachia', cientifico: 'Dieffenbachia', wiki: 'Dieffenbachia', dibujo: '🌿',
    nombres: ['dieffenbachia', 'difenbachia', 'diefenbaquia', 'cana muda'],
    familia: 'Aráceas', origen: 'Selvas de América tropical',
    donde: 'interior', luz: 'media', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 15, humedad: 'alta',
    mascotas: 'toxica', notaMascotas: 'Muy irritante: su savia hincha la boca y la garganta de las mascotas (y de los niños).',
    trasplante: 'Cada 2 años, en primavera.',
    consejo: 'Lávate las manos después de tocarla. Gírala de vez en cuando para que crezca recta.',
  },
  {
    clave: 'hoya', comun: 'Flor de cera', cientifico: 'Hoya carnosa', wiki: 'Hoya carnosa', dibujo: '🌸',
    nombres: ['hoya', 'hoya carnosa', 'flor de cera', 'flor de porcelana'],
    familia: 'Apocináceas', origen: 'Sudeste asiático y Australia',
    donde: 'interior', luz: 'mucha', riego: r(10, 7, 14, 21), abono: ab(4, 9, 30), minima: 10, humedad: 'media',
    mascotas: 'segura', flor: [5, 9], trasplante: 'Cada 2 o 3 años: florece mejor con las raíces apretadas.',
    consejo: 'No cortes los tallitos donde salieron flores: vuelve a florecer en el mismo sitio. Deja secar la tierra entre riegos.',
  },

  // --- Cactus y crasas ------------------------------------------------
  {
    clave: 'cactus', comun: 'Cactus', cientifico: 'Cactaceae', wiki: 'Cactaceae', dibujo: '🌵',
    nombres: ['cactus', 'cacto', 'cactaceae', 'nopal', 'chumbera', 'mammillaria', 'asiento de suegra', 'echinocactus'],
    familia: 'Cactáceas', origen: 'Desiertos y zonas secas de América',
    donde: 'ambos', luz: 'sol', riego: r(14, 10, 21, 30), abono: ab(4, 8, 30), minima: 5, humedad: 'baja',
    mascotas: 'segura', notaMascotas: 'Los cactus no suelen ser tóxicos, pero sus espinas pueden hacer daño. Ojo con las euforbias, que parecen cactus y sí son tóxicas.',
    trasplante: 'Cada 2 o 3 años, en primavera, en tierra para cactus (con guantes o con un papel doblado).',
    comoRegar: 'A fondo, hasta que salga agua por abajo, y luego nada hasta que la tierra esté seca del todo.',
    consejo: 'En invierno, casi sin agua y en un sitio fresco y luminoso: es su descanso, y así florecen mejor en primavera.',
  },
  {
    clave: 'suculenta', comun: 'Suculenta', cientifico: 'Echeveria', wiki: 'Echeveria', dibujo: '🪴',
    nombres: ['suculenta', 'echeveria', 'crasa', 'planta crasa', 'siempreviva', 'sempervivum', 'graptopetalum', 'rosa de alabastro'],
    familia: 'Crasuláceas', origen: 'México y Centroamérica',
    donde: 'ambos', luz: 'sol', riego: r(10, 7, 14, 21), abono: ab(4, 8, 45), minima: 5, humedad: 'baja',
    mascotas: 'segura', trasplante: 'Cada 2 años, en primavera, en tierra para cactus.',
    consejo: 'Riega la tierra, no las hojas, y solo cuando esté seca. Si se estira y se abre hacia la ventana, le falta luz.',
  },
  {
    clave: 'jade', comun: 'Árbol de jade', cientifico: 'Crassula ovata', wiki: 'Crassula ovata', dibujo: '🪴',
    nombres: ['arbol de jade', 'jade', 'crassula', 'crassula ovata'],
    familia: 'Crasuláceas', origen: 'Sudáfrica',
    donde: 'ambos', luz: 'mucha', riego: r(14, 10, 21, 30), abono: ab(4, 9, 60), minima: 5, humedad: 'baja',
    mascotas: 'toxica', trasplante: 'Cada 2 o 3 años, en primavera; pesa mucho por arriba, así que mejor una maceta de barro.',
    consejo: 'Aguanta mucho sin agua: en invierno, riega muy poco. Si las hojas se arrugan, tiene sed; si se ponen blandas y amarillas, le sobra agua.',
  },
  {
    clave: 'aloe', comun: 'Aloe vera', cientifico: 'Aloe vera', wiki: 'Aloe vera', dibujo: '🌵',
    nombres: ['aloe', 'aloe vera', 'sabila', 'aloe barbadensis'],
    familia: 'Asfodeláceas', origen: 'Península arábiga',
    donde: 'ambos', luz: 'mucha', riego: r(14, 10, 21, 30), abono: ab(4, 9, 60), minima: 5, humedad: 'baja',
    mascotas: 'toxica', notaMascotas: 'Su jugo es laxante y sienta mal a perros y gatos.',
    trasplante: 'Cada 2 o 3 años, en primavera, en tierra para cactus.',
    consejo: 'Riega solo cuando la tierra esté seca del todo. Si se pone marrón o rojiza, le da demasiado sol; si se estira y se dobla, le falta luz.',
  },
  {
    clave: 'kalanchoe', comun: 'Kalanchoe', cientifico: 'Kalanchoe blossfeldiana', wiki: 'Kalanchoe blossfeldiana', dibujo: '🌺',
    nombres: ['kalanchoe', 'calanchoe', 'kalanchoe blossfeldiana'],
    familia: 'Crasuláceas', origen: 'Madagascar',
    donde: 'ambos', luz: 'mucha', riego: r(10, 7, 14, 21), abono: ab(3, 8, 30), minima: 10, humedad: 'baja',
    mascotas: 'toxica', notaMascotas: 'Puede afectar al corazón de perros y gatos si comen bastante.',
    flor: [12, 5], trasplante: 'Después de florecer, en tierra para cactus.',
    consejo: 'Riega poco y quita las flores secas para que salgan más. Para que vuelva a florecer, necesita noches largas (unas 14 horas de oscuridad) durante un mes.',
  },

  // --- De flor y de temporada -----------------------------------------
  {
    clave: 'ciclamen', comun: 'Ciclamen', cientifico: 'Cyclamen persicum', wiki: 'Cyclamen persicum', dibujo: '🌸',
    nombres: ['ciclamen', 'cyclamen', 'violeta de los alpes'],
    familia: 'Primuláceas', origen: 'Este del Mediterráneo',
    donde: 'ambos', luz: 'mucha', riego: r(6, 21, 5, 5), abono: ab(10, 3, 15), minima: 2, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Sobre todo su tubérculo (la «patata» de la base).',
    flor: [10, 3], trasplante: 'Al final del verano, cuando vuelva a brotar, sin enterrar del todo el tubérculo.',
    comoRegar: 'Desde abajo: pon agua en el plato y quita la que sobre a los 20 minutos. Si mojas el centro de la planta, se pudre.',
    consejo: 'Le gusta el fresco: en casa, en la habitación más fresca y luminosa (con la calefacción fuerte se le caen las flores). En verano descansa: casi sin agua hasta que vuelva a brotar.',
  },
  {
    clave: 'crisantemo', comun: 'Crisantemo', cientifico: 'Chrysanthemum', wiki: 'Chrysanthemum', dibujo: '🌼',
    nombres: ['crisantemo', 'chrysanthemum'],
    familia: 'Asteráceas', origen: 'Este de Asia',
    donde: 'exterior', luz: 'sol', riego: r(4, 3, 4, 7), abono: ab(4, 9, 15), minima: -5, humedad: 'media',
    mascotas: 'toxica', flor: [9, 11], trasplante: 'En primavera.',
    poda: 'Despunta los tallos en primavera y al principio del verano: saldrá más compacto y con más flores.',
    consejo: 'Quita las flores secas para que siga floreciendo. Cuando acabe la floración, corta los tallos a unos 10 cm.',
  },
  {
    clave: 'geranio', comun: 'Geranio', cientifico: 'Pelargonium', wiki: 'Pelargonium', dibujo: '🌺',
    nombres: ['geranio', 'gitanilla', 'pelargonio', 'pelargonium', 'geranio de pensamiento', 'geranio hiedra', 'malvon'],
    familia: 'Geraniáceas', origen: 'Sudáfrica',
    donde: 'exterior', luz: 'sol', riego: r(4, 2, 5, 10), abono: ab(3, 10, 15), minima: 3, humedad: 'baja',
    mascotas: 'toxica', flor: [3, 11], trasplante: 'Cada 2 años, en primavera.',
    poda: 'Al final del invierno, corta los tallos a un tercio para que brote con fuerza.',
    consejo: 'Quita las flores secas para que salgan más. En verano, ojo con la mariposa del geranio: si ves tallos agujereados o huecos, trátalo con un insecticida para el taladro del geranio.',
  },
  {
    clave: 'rosal', comun: 'Rosal', cientifico: 'Rosa', wiki: 'Rosa', dibujo: '🌹',
    nombres: ['rosal', 'rosa', 'mini rosal', 'rosal trepador'],
    excepto: ['desierto', 'china', 'jerico', 'alabastro', 'laurel', 'siria'],
    familia: 'Rosáceas', origen: 'Sobre todo de Asia; también de Europa y América',
    donde: 'exterior', luz: 'sol', riego: r(4, 2, 5, 10), abono: ab(3, 9, 30), minima: -15, humedad: 'media',
    mascotas: 'segura', notaMascotas: 'No es tóxico, pero ojo con las espinas.',
    flor: [4, 10], trasplante: 'En invierno, cuando no tiene hojas.',
    poda: 'La fuerte, al final del invierno (febrero). Durante el año, corta las rosas pasadas por encima de una hoja de cinco hojitas.',
    consejo: 'Riega la tierra, no las hojas, para evitar los hongos. Necesita al menos 6 horas de sol.',
  },
  {
    clave: 'hortensia', comun: 'Hortensia', cientifico: 'Hydrangea macrophylla', wiki: 'Hydrangea macrophylla', dibujo: '💠',
    nombres: ['hortensia', 'hydrangea'],
    familia: 'Hidrangeáceas', origen: 'Japón',
    donde: 'exterior', luz: 'media', riego: r(3, 2, 5, 10), abono: ab(3, 8, 15), minima: -10, humedad: 'media',
    mascotas: 'toxica', flor: [5, 8], trasplante: 'Cada 2 años, al final del invierno.',
    poda: 'Al final del invierno, quita las flores secas por encima del primer par de yemas gordas.',
    comoRegar: 'Con agua sin cal (de lluvia o que haya reposado) y en abundancia en verano, sin encharcar.',
    consejo: 'Semisombra y tierra ácida. Si las hojas amarillean con los nervios verdes, usa abono para plantas acidófilas.',
  },
  {
    clave: 'jazmin', comun: 'Jazmín', cientifico: 'Jasminum officinale', wiki: 'Jasminum officinale', dibujo: '🤍',
    nombres: ['jazmin', 'jasminum'],
    familia: 'Oleáceas', origen: 'Asia, del Cáucaso a China',
    donde: 'exterior', luz: 'sol', riego: r(5, 3, 7, 14), abono: ab(3, 9, 30), minima: -5, humedad: 'media',
    mascotas: 'segura', flor: [4, 9], trasplante: 'Cada 2 o 3 años, en primavera.',
    poda: 'Después de florecer, para guiarlo y que no se enrede.',
    consejo: 'Es trepador: guíalo por un enrejado o una celosía. Con sol florece y huele mucho más.',
  },
  {
    clave: 'buganvilla', comun: 'Buganvilla', cientifico: 'Bougainvillea', wiki: 'Bougainvillea', dibujo: '🌺',
    nombres: ['buganvilla', 'buganvilia', 'bugambilia', 'bougainvillea', 'santa rita', 'veranera'],
    familia: 'Nictagináceas', origen: 'Brasil',
    donde: 'exterior', luz: 'sol', riego: r(5, 3, 7, 14), abono: ab(3, 9, 30), minima: 0, humedad: 'baja',
    mascotas: 'toxica', notaMascotas: 'Leve: su savia y sus espinas pueden irritar la boca y la piel.',
    flor: [4, 11], trasplante: 'Con cuidado: no le gusta que le toquen las raíces.',
    poda: 'Al final del invierno; en verano, despunta para que dé más flor.',
    consejo: 'Florece más si pasa un poco de sed: riega cuando la tierra esté seca. Necesita pleno sol.',
  },
  {
    clave: 'adelfa', comun: 'Adelfa', cientifico: 'Nerium oleander', wiki: 'Nerium oleander', dibujo: '🌸',
    nombres: ['adelfa', 'laurel rosa', 'baladre', 'nerium', 'nerium oleander', 'oleandro'],
    familia: 'Apocináceas', origen: 'Mediterráneo',
    donde: 'exterior', luz: 'sol', riego: r(7, 4, 10, 21), abono: ab(3, 9, 30), minima: -5, humedad: 'baja',
    mascotas: 'muy_toxica', notaMascotas: 'Toda la planta es muy tóxica para perros, gatos… y personas. Lávate las manos después de podarla y no quemes sus ramas.',
    flor: [5, 10], poda: 'Al final del invierno o después de florecer, con guantes.',
    consejo: 'Aguanta el sol, el calor y la sequía. Ojo: es muy venenosa, mejor lejos de mascotas y niños.',
  },
  {
    clave: 'lirio', comun: 'Lirio (azucena)', cientifico: 'Lilium', wiki: 'Lilium', dibujo: '🌷',
    nombres: ['lilium', 'azucena', 'lirio'],
    familia: 'Liliáceas', origen: 'Hemisferio norte (Asia, Europa y América)',
    donde: 'ambos', luz: 'mucha', riego: r(4, 3, 5, 14), abono: ab(3, 7, 15), minima: -10, humedad: 'media',
    mascotas: 'muy_toxica', notaMascotas: 'Muy peligrosa para los gatos: basta un poco de polen o del agua del jarrón para dañar sus riñones. Si tenéis gato, mejor no tenerla en casa.',
    flor: [6, 8], trasplante: 'Los bulbos se plantan en otoño o al principio de la primavera.',
    consejo: 'Después de florecer, deja que las hojas se sequen solas: así el bulbo guarda fuerzas para el año que viene.',
  },
  {
    clave: 'petunia', comun: 'Petunia', cientifico: 'Petunia', wiki: 'Petunia', dibujo: '🌸',
    nombres: ['petunia', 'surfinia', 'calibrachoa'],
    familia: 'Solanáceas', origen: 'Sudamérica',
    donde: 'exterior', luz: 'sol', riego: r(3, 1, 4, 7), abono: ab(4, 9, 15), minima: 5, humedad: 'media',
    mascotas: 'segura', flor: [4, 10], trasplante: 'Se planta en primavera; suele durar una temporada.',
    poda: 'A mitad de verano, si se pone larguirucha, córtala a la mitad y volverá a florecer.',
    consejo: 'En verano, riégala a menudo (en maceta, a veces cada día) y quita las flores marchitas.',
  },
  {
    clave: 'margarita', comun: 'Margarita', cientifico: 'Argyranthemum frutescens', wiki: 'Argyranthemum frutescens', dibujo: '🌼',
    nombres: ['margarita', 'argyranthemum'],
    familia: 'Asteráceas', origen: 'Islas Canarias',
    donde: 'exterior', luz: 'sol', riego: r(4, 2, 5, 10), abono: ab(3, 9, 15), minima: -2, humedad: 'media',
    mascotas: 'toxica', flor: [3, 7], poda: 'Después de la floración, recórtala un tercio y volverá a florecer.',
    consejo: 'Quita las flores secas para que siga floreciendo. No le gustan ni el encharcamiento ni pasar mucha sed.',
  },
  {
    clave: 'gardenia', comun: 'Gardenia', cientifico: 'Gardenia jasminoides', wiki: 'Gardenia jasminoides', dibujo: '🤍',
    nombres: ['gardenia'],
    familia: 'Rubiáceas', origen: 'Sur de China y Japón',
    donde: 'ambos', luz: 'mucha', riego: r(4, 3, 5, 7), abono: ab(3, 9, 15), minima: 5, humedad: 'alta',
    mascotas: 'toxica', notaMascotas: 'Leve: puede dar vómitos o diarrea a perros y gatos.',
    flor: [5, 8], trasplante: 'Cada 2 años, en primavera, con tierra para plantas ácidas.',
    comoRegar: 'Siempre con agua sin cal (de lluvia, filtrada o que haya reposado).',
    consejo: 'Es delicada: los cambios de sitio o de temperatura hacen que se le caigan los capullos. Usa abono para plantas acidófilas.',
  },
  {
    clave: 'clivia', comun: 'Clivia', cientifico: 'Clivia miniata', wiki: 'Clivia miniata', dibujo: '🌺',
    nombres: ['clivia', 'clivia miniata'],
    familia: 'Amarilidáceas', origen: 'Sudáfrica',
    donde: 'ambos', luz: 'media', riego: r(7, 5, 10, 21), abono: ab(3, 8, 30), minima: 5, humedad: 'media',
    mascotas: 'toxica', flor: [2, 4], trasplante: 'Cada 3 o 4 años: florece mejor con las raíces apretadas.',
    consejo: 'Para que florezca, en invierno necesita unas semanas de fresco (unos 10 °C) y muy poca agua.',
  },
  {
    clave: 'ave-del-paraiso', comun: 'Ave del paraíso', cientifico: 'Strelitzia reginae', wiki: 'Strelitzia reginae', dibujo: '🐦',
    nombres: ['ave del paraiso', 'pajaro del paraiso', 'flor del paraiso', 'estrelitzia', 'strelitzia', 'strelitzia nicolai'],
    familia: 'Estrelitziáceas', origen: 'Sudáfrica',
    donde: 'ambos', luz: 'sol', riego: r(7, 5, 10, 14), abono: ab(3, 9, 30), minima: 5, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Sus frutos y semillas sientan mal a perros y gatos.',
    flor: [1, 5], trasplante: 'Cada 2 o 3 años, en primavera: florece mejor con las raíces algo apretadas.',
    consejo: 'Necesita mucha luz (mejor con sol) para florecer. Deja secar un poco la tierra entre riegos.',
  },

  // --- De exterior, árboles y trepadoras ------------------------------
  {
    clave: 'hiedra', comun: 'Hiedra', cientifico: 'Hedera helix', wiki: 'Hedera helix', dibujo: '🍃',
    nombres: ['hiedra', 'yedra', 'hedera', 'hedera helix'],
    familia: 'Araliáceas', origen: 'Europa (también la península ibérica)',
    donde: 'ambos', luz: 'media', riego: r(7, 4, 10, 14), abono: ab(3, 9, 30), minima: -10, humedad: 'media',
    mascotas: 'toxica', trasplante: 'Cada 2 años, en primavera.', poda: 'Cuando quieras, para que no se desmadre; mejor en primavera.',
    consejo: 'Aguanta el frío y la sombra. Dentro de casa, el aire seco favorece la araña roja (puntitos y telillas en las hojas): pulverízala de vez en cuando.',
  },
  {
    clave: 'cica', comun: 'Cica', cientifico: 'Cycas revoluta', wiki: 'Cycas revoluta', dibujo: '🌴',
    nombres: ['cica', 'cicas', 'cyca', 'cycas', 'palmera cica', 'palma de sagu', 'sagu'],
    familia: 'Cicadáceas', origen: 'Sur de Japón',
    donde: 'ambos', luz: 'mucha', riego: r(10, 7, 14, 30), abono: ab(4, 9, 60), minima: -5, humedad: 'baja',
    mascotas: 'muy_toxica', notaMascotas: 'Muy tóxica, sobre todo sus semillas: puede dañar el hígado de perros y gatos. Si la muerden, llamad enseguida a la veterinaria.',
    trasplante: 'Cada 3 o 4 años: crece muy despacio.',
    consejo: 'Riega poco y nunca encima del cogollo, que se pudre. Saca una corona de hojas nuevas al año: no las toques mientras se abren.',
  },
  {
    clave: 'olivo', comun: 'Olivo', cientifico: 'Olea europaea', wiki: 'Olea europaea', dibujo: '🫒',
    nombres: ['olivo', 'olivera', 'acebuche', 'olea'],
    familia: 'Oleáceas', origen: 'Mediterráneo',
    donde: 'exterior', luz: 'sol', riego: r(10, 5, 14, 30), abono: ab(3, 9, 30), minima: -8, humedad: 'baja',
    mascotas: 'segura', trasplante: 'Cada 3 o 4 años, en primavera, a una maceta más grande.',
    poda: 'Al final del invierno, quitando las ramas de dentro para que entre la luz.',
    consejo: 'En maceta, riega a fondo cuando la tierra esté seca; aguanta mejor la sequía que el exceso de agua. Necesita mucho sol.',
  },
  {
    clave: 'limonero', comun: 'Limonero', cientifico: 'Citrus × limon', wiki: 'Citrus × limon', dibujo: '🍋',
    nombres: ['limonero', 'limon', 'citrico', 'naranjo', 'mandarino', 'kumquat', 'calamondin'],
    familia: 'Rutáceas', origen: 'Sudeste asiático',
    donde: 'exterior', luz: 'sol', riego: r(5, 3, 7, 14), abono: ab(3, 9, 30), minima: 0, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Sus hojas, la piel de la fruta y sus aceites son tóxicos para perros y gatos.',
    flor: [3, 5], trasplante: 'Cada 2 o 3 años, en primavera.', poda: 'Al final del invierno, quitando las ramas secas y las que se cruzan.',
    consejo: 'Si las hojas amarillean con los nervios verdes, le falta hierro: usa un abono para cítricos con quelato de hierro. En maceta, que no le falte agua en verano.',
  },

  // --- Aromáticas y huerto --------------------------------------------
  {
    clave: 'lavanda', comun: 'Lavanda', cientifico: 'Lavandula', wiki: 'Lavandula', dibujo: '🪻',
    nombres: ['lavanda', 'espliego', 'cantueso', 'lavandula'],
    familia: 'Lamiáceas', origen: 'Mediterráneo',
    donde: 'exterior', luz: 'sol', riego: r(7, 5, 10, 20), abono: null, minima: -10, humedad: 'baja',
    mascotas: 'toxica', notaMascotas: 'Es tóxica en grandes cantidades, sobre todo su aceite esencial.',
    flor: [5, 8], trasplante: 'En primavera o en otoño.',
    poda: 'Al acabar la floración, corta las varas secas y un poco de la planta, sin llegar a la madera vieja.',
    consejo: 'Más vale poca agua que mucha: no soporta los encharcamientos. No necesita abono; con tierra pobre huele más.',
  },
  {
    clave: 'romero', comun: 'Romero', cientifico: 'Salvia rosmarinus', wiki: 'Salvia rosmarinus', dibujo: '🌿',
    nombres: ['romero', 'rosmarinus', 'salvia rosmarinus'],
    familia: 'Lamiáceas', origen: 'Mediterráneo',
    donde: 'exterior', luz: 'sol', riego: r(7, 5, 10, 20), abono: null, minima: -10, humedad: 'baja',
    mascotas: 'segura', flor: [2, 5], trasplante: 'En primavera.', poda: 'Después de florecer, recorta las puntas para que se ponga compacto.',
    consejo: 'Aguanta la sequía y el sol: el exceso de agua es su peor enemigo. Corta ramitas para cocinar siempre que quieras.',
  },
  {
    clave: 'tomillo', comun: 'Tomillo', cientifico: 'Thymus vulgaris', wiki: 'Thymus vulgaris', dibujo: '🌿',
    nombres: ['tomillo', 'thymus'],
    familia: 'Lamiáceas', origen: 'Mediterráneo',
    donde: 'exterior', luz: 'sol', riego: r(7, 5, 10, 20), abono: null, minima: -10, humedad: 'baja',
    mascotas: 'segura', flor: [3, 6], poda: 'Después de florecer, recórtalo para que no se ponga leñoso.',
    consejo: 'Le gustan el sol y la tierra seca: riega poco. No necesita abono.',
  },
  {
    clave: 'albahaca', comun: 'Albahaca', cientifico: 'Ocimum basilicum', wiki: 'Ocimum basilicum', dibujo: '🌿',
    nombres: ['albahaca', 'basilico', 'ocimum'],
    familia: 'Lamiáceas', origen: 'Asia tropical (India)',
    donde: 'ambos', luz: 'sol', riego: r(3, 2, 4, 7), abono: ab(4, 9, 30), minima: 10, humedad: 'media',
    mascotas: 'segura', flor: [7, 9], trasplante: 'En primavera, cuando ya no hace frío: es de temporada.',
    consejo: 'Es de verano: con el frío se muere. Corta las flores en cuanto salgan y coge las hojas de arriba para que siga dando y se ponga frondosa.',
  },
  {
    clave: 'hierbabuena', comun: 'Hierbabuena', cientifico: 'Mentha spicata', wiki: 'Mentha spicata', dibujo: '🌿',
    nombres: ['hierbabuena', 'yerbabuena', 'menta', 'mentha', 'poleo', 'menta piperita'],
    familia: 'Lamiáceas', origen: 'Europa y Asia',
    donde: 'ambos', luz: 'mucha', riego: r(3, 2, 4, 7), abono: ab(3, 9, 30), minima: -10, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'En grandes cantidades puede sentar mal a perros y gatos.',
    flor: [7, 9], trasplante: 'Cada año, en primavera: crece muchísimo.',
    consejo: 'Mejor en su propia maceta, que lo invade todo. Le gusta la tierra siempre algo húmeda y algo de sombra en las horas de más calor.',
  },
  {
    clave: 'perejil', comun: 'Perejil', cientifico: 'Petroselinum crispum', wiki: 'Petroselinum crispum', dibujo: '🌿',
    nombres: ['perejil', 'petroselinum'],
    familia: 'Apiáceas', origen: 'Mediterráneo',
    donde: 'ambos', luz: 'mucha', riego: r(3, 2, 4, 7), abono: ab(3, 9, 30), minima: -5, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'En grandes cantidades no es bueno para perros y gatos.',
    trasplante: 'Vive un par de años: cuando florezca, siembra otro.',
    consejo: 'Corta los tallos de fuera hacia dentro, desde la base, y la planta seguirá dando. Le gusta la tierra húmeda, sin encharcar.',
  },
  {
    clave: 'tomatera', comun: 'Tomatera', cientifico: 'Solanum lycopersicum', wiki: 'Solanum lycopersicum', dibujo: '🍅',
    nombres: ['tomatera', 'tomate', 'tomatito'],
    familia: 'Solanáceas', origen: 'Andes de Sudamérica',
    donde: 'exterior', luz: 'sol', riego: r(3, 2, 4, 7), abono: ab(4, 9, 15), minima: 10, humedad: 'media',
    mascotas: 'toxica', notaMascotas: 'Sus hojas, sus tallos y los tomates verdes son tóxicos para perros y gatos; el tomate maduro, no.',
    flor: [5, 8], trasplante: 'Se planta en primavera (abril o mayo) y se quita en otoño.',
    poda: 'Quita los chupones: los brotes que salen entre el tallo y las ramas.',
    consejo: 'Riego regular, en la base y sin mojar las hojas. Ponle un tutor (una caña) y átala según crezca.',
  },
  {
    clave: 'fresa', comun: 'Fresa', cientifico: 'Fragaria × ananassa', wiki: 'Fragaria × ananassa', dibujo: '🍓',
    nombres: ['fresa', 'freson', 'fresal', 'fragaria'],
    familia: 'Rosáceas', origen: 'Cultivada (cruce de fresas de América)',
    donde: 'exterior', luz: 'sol', riego: r(3, 2, 4, 10), abono: ab(3, 8, 15), minima: -10, humedad: 'media',
    mascotas: 'segura', flor: [3, 6], trasplante: 'En otoño o al final del invierno; renueva las plantas cada 2 o 3 años.',
    consejo: 'Riego regular, sin mojar las fresas. Corta los estolones (los tallos largos que echa) si quieres más fruta, o plántalos para tener plantas nuevas.',
  },
]

// ---------------------------------------------------------------------
// Buscar en el libro
// ---------------------------------------------------------------------

// «Árbol del Caucho» → «arbol del caucho»
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// El texto tal cual y en singular («geranios» → «geranio», «rosales» → «rosal»).
function variantes(texto: string): string[] {
  const palabras = normalizar(texto).split(' ').filter(Boolean)
  return [
    palabras.join(' '),
    palabras.map((p) => (p.length > 3 && p.endsWith('s') && !p.endsWith('us') ? p.slice(0, -1) : p)).join(' '),
    palabras.map((p) => (p.length > 4 && p.endsWith('es') ? p.slice(0, -2) : p)).join(' '),
  ]
}

const NOMBRES = LIBRO.map((especie) => ({
  especie,
  nombres: especie.nombres.map(normalizar),
  excepto: (especie.excepto ?? []).map(normalizar),
}))

// La planta del libro que más se parece a lo escrito (primero el tipo, luego
// el nombre), o null. Gana el nombre más largo: «ficus lyrata» antes que «ficus».
export function buscarEnElLibro(...textos: (string | null | undefined)[]): Especie | null {
  for (const texto of textos) {
    if (!texto?.trim()) continue
    const formas = variantes(texto).map((f) => ` ${f} `)
    let mejor: { especie: Especie; largo: number } | null = null
    for (const { especie, nombres, excepto } of NOMBRES) {
      if (excepto.some((palabra) => formas[0].includes(` ${palabra} `))) continue
      for (const nombre of nombres) {
        if (formas.some((f) => f.includes(` ${nombre} `)) && (!mejor || nombre.length > mejor.largo)) {
          mejor = { especie, largo: nombre.length }
        }
      }
    }
    if (mejor) return mejor.especie
  }
  return null
}

// Para sugerir mientras se escribe el tipo («Potos», «Monstera»…).
export const NOMBRES_DEL_LIBRO = LIBRO.map((e) => e.comun).sort((a, b) => a.localeCompare(b, 'es'))

// Un dibujo según el nombre, para cuando no hay foto ni está en el libro.
export function dibujoDePlanta(...textos: (string | null | undefined)[]): string {
  const especie = buscarEnElLibro(...textos)
  if (especie) return especie.dibujo
  const t = normalizar(textos.filter(Boolean).join(' '))
  const reglas: [RegExp, string][] = [
    [/cact|chumber|nopal/, '🌵'],
    [/suculent|crasa|aloe|haworthia/, '🪴'],
    [/palmer|palmit|palma /, '🌴'],
    [/orquid|flor|rosa|petun|geran|hibisc|tulip|clavel|dalia|camelia|azalea|violeta|amapola/, '🌸'],
    [/girasol/, '🌻'],
    [/arbol|bonsai|pino|abeto|arce|naranj|manzan|higuer/, '🌳'],
    [/tomat/, '🍅'],
    [/limon|lima|citric/, '🍋'],
    [/fres/, '🍓'],
    [/pimient|guindill|chile/, '🌶️'],
    [/lechug|acelg|espinac|col /, '🥬'],
    [/lavand/, '🪻'],
    [/hierb|aromatic|menta|perejil|cilantro|oregano|salvia|eneldo|cebollino/, '🌿'],
    [/bambu|cana/, '🎋'],
  ]
  return reglas.find(([patron]) => patron.test(` ${t} `))?.[1] ?? '🪴'
}

// ---------------------------------------------------------------------
// La estación y el sitio
// ---------------------------------------------------------------------

export const ESTACIONES: { valor: Estacion; texto: string; dibujo: string; empieza: string }[] = [
  { valor: 'primavera', texto: 'Primavera', dibujo: '🌷', empieza: '03-20' },
  { valor: 'verano', texto: 'Verano', dibujo: '☀️', empieza: '06-21' },
  { valor: 'otono', texto: 'Otoño', dibujo: '🍂', empieza: '09-23' },
  { valor: 'invierno', texto: 'Invierno', dibujo: '❄️', empieza: '12-21' },
]

export function infoEstacion(estacion: Estacion) {
  return ESTACIONES.find((e) => e.valor === estacion)!
}

// La estación de una fecha («2026-11-28» → otoño), en España (hemisferio norte).
export function estacionDe(fecha: string): Estacion {
  const dia = fecha.slice(5, 10)
  if (dia >= '03-20' && dia < '06-21') return 'primavera'
  if (dia >= '06-21' && dia < '09-23') return 'verano'
  if (dia >= '09-23' && dia < '12-21') return 'otono'
  return 'invierno'
}

// La siguiente estación y cuántos días faltan.
export function siguienteEstacion(fecha: string): { estacion: Estacion; dias: number } {
  const actual = ESTACIONES.findIndex((e) => e.valor === estacionDe(fecha))
  const siguiente = ESTACIONES[(actual + 1) % 4]
  const anio = Number(fecha.slice(0, 4))
  let inicio = `${anio}-${siguiente.empieza}`
  if (inicio <= fecha) inicio = `${anio + 1}-${siguiente.empieza}`
  const dias = Math.round((Date.parse(`${inicio}T12:00:00Z`) - Date.parse(`${fecha.slice(0, 10)}T12:00:00Z`)) / 86_400_000)
  return { estacion: siguiente.valor, dias }
}

export type Sitio = 'fuera' | 'bano' | 'cocina' | 'ventana' | 'oscuro' | 'dentro' | 'no_se'

// Qué clase de sitio es («Terraza» → fuera, «Baño» → baño…).
export function sitioDe(ubicacion: string | null | undefined): Sitio {
  const t = ` ${normalizar(ubicacion ?? '')} `
  if (!t.trim()) return 'no_se'
  if (/ (terraza|balcon|jardin|patio|huerto|exterior|fuera|azotea|porche|calle|tejado|alfeizar) /.test(t)) return 'fuera'
  if (/ (bano|aseo|ducha) /.test(t)) return 'bano'
  if (/ (cocina) /.test(t)) return 'cocina'
  if (/ (ventana|ventanal|galeria|mirador|cristalera) /.test(t)) return 'ventana'
  if (/ (pasillo|recibidor|entrada|escalera|rellano|hall) /.test(t)) return 'oscuro'
  return 'dentro'
}

export const estaFuera = (sitio: Sitio, ficha: Pick<Ficha, 'donde'>) =>
  sitio === 'fuera' || (sitio === 'no_se' && ficha.donde === 'exterior')

// ---------------------------------------------------------------------
// Textos de la ficha
// ---------------------------------------------------------------------

export const TEXTO_LUZ: Record<Luz, string> = {
  sol: 'Sol directo: al menos 4-6 horas al día.',
  mucha: 'Mucha luz, con algo de sol suave (mejor el de la mañana).',
  media: 'Luz abundante, pero sin sol directo (le quema las hojas).',
  poca: 'Aguanta poca luz, aunque crece mejor con algo más.',
}

export const TEXTO_HUMEDAD: Record<Humedad, string> = {
  alta: 'Le gusta la humedad: pulverízala o pon la maceta sobre un plato con piedras y agua.',
  media: 'La humedad normal de una casa le va bien.',
  baja: 'Prefiere el ambiente seco: no hace falta pulverizarla.',
}

export function textoMinima(minima: number): string {
  if (minima >= 10) return `Por debajo de ${minima} °C lo pasa mal.`
  if (minima >= 0) return `Aguanta hasta unos ${minima} °C, pero no las heladas.`
  return `Aguanta el frío: hasta unos ${minima} °C.`
}

export function textoMascotas(ficha: Pick<Ficha, 'mascotas'>, deLaIA: boolean): string {
  switch (ficha.mascotas) {
    case 'segura':
      return deLaIA ? 'Según la IA, no es tóxica para perros ni gatos (compruébalo con vuestra veterinaria).' : 'No es tóxica para perros ni gatos.'
    case 'toxica':
      return 'Tóxica para perros y gatos si la muerden: mejor fuera de su alcance.'
    case 'muy_toxica':
      return 'Muy tóxica para perros y gatos: mejor que no esté a su alcance.'
    default:
      return 'No sabemos si es tóxica: si tenéis mascota, preguntad a vuestra veterinaria.'
  }
}

export const DIBUJO_MASCOTAS: Record<Mascotas, string> = { segura: '✅', toxica: '⚠️', muy_toxica: '☠️', no_se: '❔' }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const nombreDelMes = (mes: number) => MESES[(mes + 11) % 12]
export const INICIALES_MESES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

// ¿Cae este mes (1-12) entre «desde» y «hasta»? (Puede dar la vuelta: de octubre a marzo.)
export function enLosMeses(mes: number, desde: number, hasta: number): boolean {
  return desde <= hasta ? mes >= desde && mes <= hasta : mes >= desde || mes <= hasta
}

export function textoRiego(dias: number): string {
  if (dias <= 1) return 'cada día'
  if (dias >= 28) return 'una vez al mes (o menos)'
  if (dias % 7 === 0) return dias === 7 ? 'cada semana' : `cada ${dias / 7} semanas`
  return `cada ${dias} días`
}

export function textoAbono(abono: Ficha['abono']): string {
  if (!abono) return 'No necesita abono.'
  return `${textoRiego(abono.cada).replace(/^./, (c) => c.toUpperCase())}, de ${nombreDelMes(abono.desde)} a ${nombreDelMes(abono.hasta)}.`
}

// ---------------------------------------------------------------------
// Lo que toca ahora: según la estación, el mes y el sitio
// ---------------------------------------------------------------------

export type Consejo = { dibujo: string; texto: string; aviso?: boolean }

export function consejosDeAhora(ficha: Ficha, hoy: string, ubicacion: string | null | undefined): { estacion: Consejo[]; sitio: Consejo[] } {
  const estacion = estacionDe(hoy)
  const mes = Number(hoy.slice(5, 7))
  const sitio = sitioDe(ubicacion)
  const fuera = estaFuera(sitio, ficha)
  const deEstacion: Consejo[] = []
  const delSitio: Consejo[] = []
  const riego = ficha.riego[estacion]

  deEstacion.push({ dibujo: '💧', texto: `Riego: ${textoRiego(riego)}, más o menos. Mira antes la tierra con el dedo.` })

  // Frío
  if (fuera && (estacion === 'invierno' || (estacion === 'otono' && mes >= 11))) {
    if (ficha.minima >= 0) {
      deEstacion.push({
        dibujo: '❄️',
        aviso: true,
        texto: `No aguanta las heladas (por debajo de ${ficha.minima} °C). Si va a hacer más frío, métela dentro o tápala con una manta térmica.`,
      })
    } else {
      deEstacion.push({ dibujo: '❄️', texto: `Aguanta el frío (hasta unos ${ficha.minima} °C). Riega solo si no ha llovido y nunca con helada.` })
    }
  }
  if (fuera && estacion === 'otono' && mes <= 10 && ficha.minima >= 5) {
    deEstacion.push({ dibujo: '🏠', texto: `Antes de que lleguen las noches frías (menos de ${ficha.minima} °C), piensa dónde meterla en invierno.` })
  }
  // Calor
  if (fuera && estacion === 'verano') {
    deEstacion.push({ dibujo: '🌅', texto: 'Riega a primera hora o al atardecer, nunca a pleno sol.' })
    if (ficha.luz !== 'sol') deEstacion.push({ dibujo: '⛱️', texto: 'Protégela del sol de mediodía: le quema las hojas.', aviso: true })
  }
  if (!fuera && estacion === 'invierno') {
    deEstacion.push({ dibujo: '🔥', texto: 'Lejos de radiadores y corrientes de aire.' })
    if (ficha.humedad === 'alta') deEstacion.push({ dibujo: '💦', texto: 'La calefacción reseca el aire: pulveriza sus hojas o pon un plato con piedras y agua debajo.' })
    if (ficha.luz === 'sol' || ficha.luz === 'mucha') deEstacion.push({ dibujo: '🪟', texto: 'Hay menos horas de luz: acércala a la ventana más luminosa.' })
  }
  if (!fuera && estacion === 'verano') {
    deEstacion.push({ dibujo: '🌡️', texto: 'Con calor la tierra se seca antes: mírala más a menudo.' })
    if (ficha.humedad === 'alta') deEstacion.push({ dibujo: '💦', texto: 'Pulverízala más a menudo (mejor por la mañana).' })
  }
  if (estacion === 'otono' && ficha.riego.otono > ficha.riego.verano) {
    deEstacion.push({ dibujo: '🍂', texto: 'Crece más despacio: ve regando menos que en verano.' })
  }
  if (estacion === 'primavera') {
    if (ficha.trasplante && /primavera/i.test(ficha.trasplante)) deEstacion.push({ dibujo: '🪴', texto: `Buen momento para trasplantar, si le toca. ${ficha.trasplante}` })
    else deEstacion.push({ dibujo: '🌱', texto: 'Empieza a crecer: es su mejor momento.' })
  }
  // Abono
  if (ficha.abono) {
    if (enLosMeses(mes, ficha.abono.desde, ficha.abono.hasta)) {
      deEstacion.push({ dibujo: '🌱', texto: `Toca abonar ${textoRiego(ficha.abono.cada)}, hasta ${nombreDelMes(ficha.abono.hasta)}.` })
    } else {
      deEstacion.push({ dibujo: '😴', texto: `Ahora no necesita abono: descansa hasta ${nombreDelMes(ficha.abono.desde)}.` })
    }
  }
  // Flor
  if (ficha.flor) {
    const [desde, hasta] = ficha.flor
    if (enLosMeses(mes, desde, hasta)) deEstacion.push({ dibujo: '🌸', texto: 'Está en su época de flor.' })
    else if (enLosMeses((mes % 12) + 1, desde, hasta)) deEstacion.push({ dibujo: '🌸', texto: 'Pronto empieza su época de flor.' })
  }
  // Lo que viene
  const proxima = siguienteEstacion(hoy)
  if (proxima.dias <= 30 && ficha.riego[proxima.estacion] !== riego) {
    const info = infoEstacion(proxima.estacion)
    deEstacion.push({
      dibujo: info.dibujo,
      texto: `En ${proxima.dias === 1 ? '1 día' : `${proxima.dias} días`} empieza el ${info.texto.toLowerCase()}: entonces, riego ${textoRiego(ficha.riego[proxima.estacion])}.`,
    })
  }

  // El sitio
  if (sitio === 'fuera' && ficha.donde === 'interior') {
    delSitio.push({
      dibujo: '🏠',
      aviso: true,
      texto: `Es una planta de interior: fuera, solo con buen tiempo (por encima de ${ficha.minima} °C) y sin sol fuerte.`,
    })
  }
  if (sitio !== 'fuera' && sitio !== 'no_se' && ficha.donde === 'exterior') {
    delSitio.push({ dibujo: '🌞', aviso: true, texto: 'Es de exterior: dentro de casa le suele faltar luz. Si no puede estar fuera, junto a la ventana más soleada.' })
  }
  if (sitio === 'bano') {
    if (ficha.humedad === 'alta') delSitio.push({ dibujo: '🛁', texto: 'El baño le sienta genial: le encanta la humedad (si tiene algo de luz).' })
    else if (ficha.humedad === 'baja') delSitio.push({ dibujo: '🛁', texto: 'En el baño hay demasiada humedad para ella: mejor en un sitio seco y luminoso.', aviso: true })
    else delSitio.push({ dibujo: '🛁', texto: 'En el baño le va bien si entra luz natural.' })
  }
  if (sitio === 'cocina') delSitio.push({ dibujo: '🍳', texto: 'Lejos de los fuegos y del horno: el calor y la grasa le sientan mal.' })
  if (sitio === 'oscuro') {
    if (ficha.luz === 'poca') delSitio.push({ dibujo: '💡', texto: 'Aguanta bien un sitio con poca luz como ese.' })
    else delSitio.push({ dibujo: '💡', aviso: true, texto: `Ahí le puede faltar luz. Necesita: ${TEXTO_LUZ[ficha.luz].toLowerCase()}` })
  }
  if (sitio === 'ventana') {
    if (ficha.luz === 'media' || ficha.luz === 'poca') delSitio.push({ dibujo: '🪟', texto: 'Junto a la ventana, que no le dé el sol directo (una cortina fina va bien).' })
    else delSitio.push({ dibujo: '🪟', texto: 'Junto a la ventana está en su sitio: le encanta la luz.' })
  }
  if (sitio === 'fuera' && ficha.luz === 'media') delSitio.push({ dibujo: '🌳', texto: 'Fuera, mejor en semisombra.' })

  return { estacion: deEstacion, sitio: delSitio }
}

// Si el riego apuntado está lejos de lo que necesita en esta estación, los
// días que le irían mejor (o null si está bien).
export function riegoSugerido(ficha: Ficha, hoy: string, frecuenciaActual: number): number | null {
  const ideal = ficha.riego[estacionDe(hoy)]
  const diferencia = Math.abs(frecuenciaActual - ideal)
  if (diferencia < 2 || diferencia / ideal < 0.3) return null
  return ideal
}

// ---------------------------------------------------------------------
// La ficha guardada en la planta (la de la IA): se comprueba al leerla
// ---------------------------------------------------------------------

const LUCES: Luz[] = ['sol', 'mucha', 'media', 'poca']
const HUMEDADES: Humedad[] = ['baja', 'media', 'alta']
const MASCOTAS: Mascotas[] = ['segura', 'toxica', 'muy_toxica', 'no_se']
const DONDES: Donde[] = ['interior', 'exterior', 'ambos']

const texto = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined
const entero = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null
const mes = (v: unknown) => entero(v, 1, 12)

export function leerFichaGuardada(valor: unknown): FichaDeLaIA | null {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null
  const f = valor as Record<string, unknown>
  const riego = (f.riego ?? {}) as Record<string, unknown>
  const dias = (['primavera', 'verano', 'otono', 'invierno'] as const).map((e) => entero(riego[e], 1, 60))
  const comun = texto(f.comun, 60)
  const consejo = texto(f.consejo, 400)
  if (!comun || !consejo || dias.some((d) => d === null)) return null
  if (!LUCES.includes(f.luz as Luz) || !HUMEDADES.includes(f.humedad as Humedad) || !DONDES.includes(f.donde as Donde)) return null
  const abono = f.abono && typeof f.abono === 'object' ? (f.abono as Record<string, unknown>) : null
  const desdeAbono = abono && mes(abono.desde)
  const hastaAbono = abono && mes(abono.hasta)
  const cadaAbono = abono && entero(abono.cada, 7, 120)
  const flor = Array.isArray(f.flor) ? f.flor.map(mes) : []
  return {
    de: 'ia',
    para: texto(f.para, 80) ?? comun,
    creada: texto(f.creada, 10) ?? '',
    comun,
    cientifico: texto(f.cientifico, 80) ?? '',
    familia: texto(f.familia, 40),
    origen: texto(f.origen, 80),
    donde: f.donde as Donde,
    luz: f.luz as Luz,
    riego: { primavera: dias[0]!, verano: dias[1]!, otono: dias[2]!, invierno: dias[3]! },
    comoRegar: texto(f.comoRegar, 250),
    abono: desdeAbono && hastaAbono && cadaAbono ? { desde: desdeAbono, hasta: hastaAbono, cada: cadaAbono } : null,
    minima: entero(f.minima, -30, 30) ?? 10,
    humedad: f.humedad as Humedad,
    mascotas: MASCOTAS.includes(f.mascotas as Mascotas) ? (f.mascotas as Mascotas) : 'no_se',
    notaMascotas: texto(f.notaMascotas, 250),
    trasplante: texto(f.trasplante, 200),
    poda: texto(f.poda, 200),
    flor: flor.length === 2 && flor[0] && flor[1] ? [flor[0], flor[1]] : undefined,
    consejo,
  }
}

// Lo que se sabe de una planta: el libro, o lo que buscó la IA (si era para
// el mismo tipo de planta que tiene ahora).
export type Conocimiento = { ficha: Ficha; especie: Especie | null; deLaIA: boolean } | null

export function conocerPlanta(planta: { nombre: string; tipo: string | null; ficha?: unknown }): Conocimiento {
  const especie = buscarEnElLibro(planta.tipo, planta.nombre)
  if (especie) return { ficha: especie, especie, deLaIA: false }
  const guardada = leerFichaGuardada(planta.ficha)
  if (guardada && normalizar(guardada.para) === normalizar(planta.tipo || planta.nombre)) {
    return { ficha: guardada, especie: null, deLaIA: true }
  }
  return null
}
