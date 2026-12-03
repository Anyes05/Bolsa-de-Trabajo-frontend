// Vista previa de un PDF: dibuja su primera página en un canvas.
// pdf.js se carga recién cuando hace falta, así no pesa en el resto de la aplicación.

/** Dibuja la primera página del PDF en el canvas, con el ancho indicado (en píxeles CSS). */
export async function renderFirstPage(data: ArrayBuffer, canvas: HTMLCanvasElement, cssWidth: number) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  // pdf.js 6 no usa eval, así que funciona con la política de seguridad (CSP) del sitio.
  const tarea = pdfjs.getDocument({ data })
  try {
    const pdf = await tarea.promise
    const page = await pdf.getPage(1)
    const natural = page.getViewport({ scale: 1 })
    const pixelRatio = window.devicePixelRatio || 1
    const viewport = page.getViewport({ scale: (cssWidth / natural.width) * pixelRatio })
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    await page.render({ canvas, viewport }).promise
  } finally {
    // Libera el documento y su worker aunque el dibujo falle.
    await tarea.destroy()
  }
}
