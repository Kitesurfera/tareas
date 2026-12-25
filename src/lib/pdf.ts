// Convierte las páginas de un PDF en fotos, en el propio móvil (el PDF no se
// manda a ningún sitio). Usa pdf.js, de Mozilla, que pesa bastante: solo se
// descarga cuando alguien elige un PDF.

const MAX_MB = 25
const LADO = 1600
const LADO_MINIATURA = 260

export type PaginaPdf = { archivo: File; miniatura: Blob }

export const esPdf = (a: File) => a.type === 'application/pdf' || /\.pdf$/i.test(a.name)

function comoFoto(lienzo: HTMLCanvasElement, calidad: number): Promise<Blob> {
  return new Promise((resolver, fallar) =>
    lienzo.toBlob((blob) => (blob ? resolver(blob) : fallar(new Error('No se ha podido preparar una página del PDF.'))), 'image/jpeg', calidad),
  )
}

export async function paginasDePdf(
  archivo: File,
  maximo: number,
  alAvanzar: (hechas: number, total: number) => void,
): Promise<{ paginas: PaginaPdf[]; total: number }> {
  if (archivo.size > MAX_MB * 1024 * 1024) throw new Error(`El PDF pesa demasiado: como mucho, ${MAX_MB} MB.`)
  let tarea
  let documento
  try {
    const [pdfjs, trabajador] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = trabajador.default
    tarea = pdfjs.getDocument({
      data: new Uint8Array(await archivo.arrayBuffer()),
      // La web no deja ejecutar WebAssembly (vercel.json): las imágenes poco
      // habituales de algunos escáneres se leen con los archivos de /pdfjs/.
      useWasm: false,
      wasmUrl: '/pdfjs/',
    })
    documento = await tarea.promise
  } catch (e) {
    console.error('PDF: no se pudo abrir', e)
    const nombre = e instanceof Error ? e.name : ''
    if (nombre === 'PasswordException') throw new Error('Este PDF tiene contraseña. Guárdalo sin ella y prueba otra vez.')
    if (nombre === 'InvalidPDFException') throw new Error('Este archivo no parece un PDF, o está dañado.')
    throw new Error('No se ha podido abrir el PDF. Mira que tengas conexión y prueba otra vez.')
  }

  // Página a página y siempre con los mismos lienzos, para no llenar la
  // memoria del móvil.
  const lienzo = document.createElement('canvas')
  const pequeno = document.createElement('canvas')
  try {
    const cuantas = Math.min(documento.numPages, maximo)
    const paginas: PaginaPdf[] = []
    for (let n = 1; n <= cuantas; n++) {
      alAvanzar(n, cuantas)
      const pagina = await documento.getPage(n)
      const original = pagina.getViewport({ scale: 1 })
      const vista = pagina.getViewport({ scale: LADO / Math.max(original.width, original.height) })
      lienzo.width = Math.round(vista.width)
      lienzo.height = Math.round(vista.height)
      await pagina.render({ canvas: lienzo, viewport: vista, background: '#ffffff' }).promise
      const foto = await comoFoto(lienzo, 0.85)
      const escala = LADO_MINIATURA / Math.max(lienzo.width, lienzo.height)
      pequeno.width = Math.round(lienzo.width * escala)
      pequeno.height = Math.round(lienzo.height * escala)
      pequeno.getContext('2d')?.drawImage(lienzo, 0, 0, pequeno.width, pequeno.height)
      paginas.push({ archivo: new File([foto], `pagina-${n}.jpg`, { type: 'image/jpeg' }), miniatura: await comoFoto(pequeno, 0.7) })
      pagina.cleanup()
    }
    return { paginas, total: documento.numPages }
  } finally {
    lienzo.width = pequeno.width = 0
    void tarea.destroy()
  }
}
