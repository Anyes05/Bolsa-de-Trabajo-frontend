// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderFirstPage } from './pdfPreview'

// pdf.js falso: registra con qué se lo llamó, sin dibujar de verdad.
const pdfjs = vi.hoisted(() => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn(),
}))
vi.mock('pdfjs-dist', () => pdfjs)
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '/assets/pdf.worker.min.mjs' }))

function documentoFalso(render = vi.fn(() => ({ promise: Promise.resolve() }))) {
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({ width: 595 * scale, height: 842 * scale })),
    render,
  }
  const pdf = { getPage: vi.fn().mockResolvedValue(page) }
  const tarea = { promise: Promise.resolve(pdf), destroy: vi.fn().mockResolvedValue(undefined) }
  pdfjs.getDocument.mockReturnValue(tarea)
  return { pdf, page, tarea }
}

describe('vista previa de PDF', () => {
  const ratioOriginal = window.devicePixelRatio

  beforeEach(() => {
    pdfjs.getDocument.mockReset()
    pdfjs.GlobalWorkerOptions.workerSrc = ''
  })

  afterEach(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: ratioOriginal, configurable: true })
  })

  it('dibuja la primera página al ancho pedido, nítida en pantallas de alta densidad, y libera el documento', async () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true })
    const { pdf, page, tarea } = documentoFalso()
    const canvas = document.createElement('canvas')
    const datos = new ArrayBuffer(8)

    await renderFirstPage(datos, canvas, 180)

    expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe('/assets/pdf.worker.min.mjs')
    expect(pdfjs.getDocument).toHaveBeenCalledWith({ data: datos })
    expect(pdf.getPage).toHaveBeenCalledWith(1)
    // 180 px de ancho × 2 de densidad = 360 px reales; el alto mantiene la proporción A4.
    expect(canvas.width).toBe(360)
    expect(canvas.height).toBe(Math.floor((842 * 360) / 595))
    expect(page.render).toHaveBeenCalledWith({ canvas, viewport: expect.objectContaining({ width: 360 }) })
    expect(tarea.destroy).toHaveBeenCalled()
  })

  it('sin densidad informada usa 1, y libera el documento aunque falle el dibujo', async () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 0, configurable: true })
    const { tarea } = documentoFalso(vi.fn(() => ({ promise: Promise.reject(new Error('PDF dañado')) })))
    const canvas = document.createElement('canvas')

    await expect(renderFirstPage(new ArrayBuffer(8), canvas, 100)).rejects.toThrow('PDF dañado')
    expect(canvas.width).toBe(100)
    expect(tarea.destroy).toHaveBeenCalled()
  })
})
