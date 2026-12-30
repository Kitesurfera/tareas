// 🇦🇷 Al construir la app, cada frase del código con «tú» o «vosotras» se
// cambia por sus dos versiones: la de siempre y la de Argentina. La versión
// argentina la escribe src/lib/voseo.ts.
//
//   'Elige una fecha'  →  (enArgentina() ? 'Elegí una fecha' : 'Elige una fecha')
//
// Así el código se escribe una sola vez y en España no cambia nada. Solo toca
// las frases del código, nunca lo que escribe la gente.
//
// En las listas fijas de un archivo (`{ texto: 'Elige…' }`), la frase pasa a
// ser un `get texto()`, para que mire el país al enseñarla y no al abrir la app.

import { parseAst, type Plugin } from 'vite'
import { aVos, quedaVosotras } from '../src/lib/voseo.ts'

type Nodo = { type: string; start: number; end: number; [clave: string]: unknown }
type Cambio = { start: number; end: number; texto: string }
type Donde = { padre: Nodo | null; clave: string; funcion: boolean }

// Archivos con palabras que se comparan o que ya tienen sus dos versiones.
const SIN_TOCAR = /\/lib\/(?:voseo|pais|errores|entender|tipos-supabase)\.ts$/
// Lo que no es una frase: clases, rutas, columnas de la base de datos…
const ATRIBUTOS_SIN_TOCAR = /^(?:className|id|key|name|type|htmlFor|d|href|src|role|rel|target|viewBox|autoComplete|inputMode)$/
const LLAMADAS_SIN_TOCAR = /^(?:select|from|rpc|eq|neq|in|is|or|not|order|match|includes|startsWith|endsWith|test|replace|replaceAll|split|indexOf|matchMedia|getItem|setItem|removeItem|addEventListener|removeEventListener|querySelector|closest|segunPais|RegExp|Set|Map)$/
const NO_ES_FRASE = /_\p{L}|^\s*\(\?|\(prefers-/u

const esNodo = (x: unknown): x is Nodo => typeof x === 'object' && x !== null && typeof (x as Nodo).type === 'string'
// Una palabra suelta sin tildes ('coche', 'caduca') es un dato, no una frase.
const ES_UN_DATO = /^[a-z0-9-]+$/
const cambia = (frase: string) => !NO_ES_FRASE.test(frase) && aVos(frase) !== frase

// Cómo junta React los espacios de un texto escrito en varias líneas.
function textoJsx(crudo: string): string {
  const lineas = crudo.split(/\r\n|\n|\r/)
  return lineas
    .map((l, i) => {
      let t = l.replace(/\t/g, ' ')
      if (i > 0) t = t.replace(/^ +/, '')
      if (i < lineas.length - 1) t = t.replace(/ +$/, '')
      return t
    })
    .filter(Boolean)
    .join(' ')
}

export function pasarAVos(codigo: string, avisar: (mensaje: string) => void = () => {}): { codigo: string; frases: [string, string][] } {
  const ast = parseAst(codigo, { lang: 'tsx' }) as unknown as Nodo
  const frases: [string, string][] = []

  const nueva = (frase: string) => {
    const argentina = aVos(frase)
    if (quedaVosotras(argentina)) avisar(`Queda algún «vosotras» en Argentina: «${argentina.trim()}» (añade la palabra en src/lib/voseo.ts)`)
    frases.push([frase, argentina])
    return argentina
  }
  const dos = (argentina: string, espana: string) => `(enArgentina() ? ${argentina} : ${espana})`

  // El código de un trozo, con sus frases ya cambiadas.
  const escribir = (desde: number, hasta: number, cambios: Cambio[]) => {
    let salida = ''
    let i = desde
    for (const c of cambios.sort((a, b) => a.start - b.start)) {
      salida += codigo.slice(i, c.start) + c.texto
      i = c.end
    }
    return salida + codigo.slice(i, hasta)
  }

  function mirar(nodo: Nodo, donde: Donde): Cambio[] {
    const { padre, clave } = donde
    switch (nodo.type) {
      case 'ImportDeclaration':
      case 'ExportAllDeclaration':
      case 'TSTypeAliasDeclaration':
      case 'TSInterfaceDeclaration':
      case 'TSTypeAnnotation':
      case 'TSTypeParameterInstantiation':
        return []
      case 'JSXAttribute':
        if (ATRIBUTOS_SIN_TOCAR.test(String((nodo.name as Nodo).name))) return []
        break
      case 'JSXText': {
        const texto = textoJsx(String(nodo.value))
        return texto && cambia(texto) ? [{ start: nodo.start, end: nodo.end, texto: `{${dos(JSON.stringify(nueva(texto)), JSON.stringify(texto))}}` }] : []
      }
      case 'BinaryExpression':
        if (/^[!=]==?$/.test(String(nodo.operator))) return []
        break
      case 'TaggedTemplateExpression':
        return []
      case 'CallExpression':
      case 'NewExpression': {
        const quien = nodo.callee as Nodo
        const nombre = quien.type === 'Identifier' ? quien.name : esNodo(quien.property) ? quien.property.name : ''
        if (LLAMADAS_SIN_TOCAR.test(String(nombre))) return mirar(quien, { padre: nodo, clave: 'callee', funcion: donde.funcion })
        break
      }
      case 'Literal': {
        if (typeof nodo.value !== 'string' || ES_UN_DATO.test(nodo.value) || !cambia(nodo.value)) return []
        if (padre && (clave === 'key' || padre.type === 'TSLiteralType' || padre.type === 'SwitchCase')) return []
        const valor = dos(JSON.stringify(nueva(nodo.value)), JSON.stringify(nodo.value))
        if (!donde.funcion) avisar(`Esta frase se queda como al abrir la app (ponla en una función): «${nodo.value}»`)
        return [{ start: nodo.start, end: nodo.end, texto: padre?.type === 'JSXAttribute' ? `{${valor}}` : valor }]
      }
      case 'TemplateLiteral': {
        // `Hola, ${nombre}, elige…`: se mira la frase entera, con un hueco por dato.
        const trozos = (nodo.quasis as Nodo[]).map((q) => (q.value as { cooked: string }).cooked)
        const datos = (nodo.expressions as Nodo[]).map((e) => escribir(e.start, e.end, mirar(e, { padre: nodo, clave: 'expressions', funcion: donde.funcion })))
        const frase = trozos.map((t, i) => t + (i < datos.length ? String.fromCharCode(0xe100 + i) : '')).join('')
        const enPlantilla = (t: string) =>
          '`' + t.replace(/[\\`]|\$(?=\{)/g, '\\$&').replace(/[\ue100-\ue1ff]/g, (h) => '${' + datos[h.charCodeAt(0) - 0xe100] + '}') + '`'
        if (!cambia(frase)) return (nodo.expressions as Nodo[]).flatMap((e) => mirar(e, { padre: nodo, clave: 'expressions', funcion: donde.funcion }))
        if (!donde.funcion) avisar(`Esta frase se queda como al abrir la app (ponla en una función): «${frase}»`)
        return [{ start: nodo.start, end: nodo.end, texto: dos(enPlantilla(nueva(frase)), enPlantilla(frase)) }]
      }
      case 'Property': {
        const valor = nodo.value as Nodo
        // `{ texto: 'Elige…' }` en una lista fija → `{ get texto() { … } }`.
        if (!donde.funcion && nodo.kind === 'init' && !nodo.method && !nodo.computed && valor.type === 'Literal' && typeof valor.value === 'string' && !ES_UN_DATO.test(valor.value) && cambia(valor.value)) {
          const llave = codigo.slice((nodo.key as Nodo).start, (nodo.key as Nodo).end)
          return [{ start: nodo.start, end: nodo.end, texto: `get ${llave}() { return ${dos(JSON.stringify(nueva(valor.value)), JSON.stringify(valor.value))} }` }]
        }
        break
      }
    }
    const funcion = donde.funcion || /Function/.test(nodo.type)
    return Object.entries(nodo).flatMap(([k, v]) =>
      Array.isArray(v) ? v.filter(esNodo).flatMap((h) => mirar(h, { padre: nodo, clave: k, funcion })) : esNodo(v) ? mirar(v, { padre: nodo, clave: k, funcion }) : [],
    )
  }

  const cambios = mirar(ast, { padre: null, clave: '', funcion: false })
  return { codigo: cambios.length ? escribir(0, codigo.length, cambios) : codigo, frases }
}

export function vosYUstedes(): Plugin {
  return {
    name: 'vos-y-ustedes',
    enforce: 'pre',
    transform(codigo, id) {
      const archivo = id.split('?')[0]
      if (!/\/src\/.*\.tsx?$/.test(archivo) || SIN_TOCAR.test(archivo)) return null
      const { codigo: salida, frases } = pasarAVos(codigo, (m) => this.warn(`${archivo.split('/src/')[1]}: ${m}`))
      if (!frases.length) return null
      return { code: `import { enArgentina } from '/src/lib/pais.ts'\n${salida}`, map: null }
    },
  }
}
