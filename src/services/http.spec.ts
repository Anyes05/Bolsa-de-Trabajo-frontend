import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, onSessionExpired, request, requestBlob } from './http'
import { pendingLoads, resetLoading } from './loadingTracker'

describe('HTTP client', () => {
  const storage = new Map<string, string>()

  beforeEach(() => {
    storage.clear()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('cuenta cada request como carga global mientras dura, también si falla', async () => {
    resetLoading()
    let responder: (value: Response) => void = () => undefined
    vi.stubGlobal('fetch', vi.fn()
      .mockReturnValueOnce(new Promise<Response>((resolve) => { responder = resolve }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Caído' }), { status: 500 })))

    const pendiente = request<{ ok: boolean }>('/lento')
    expect(pendingLoads.value).toBe(1)
    responder(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    await expect(pendiente).resolves.toEqual({ ok: true })
    expect(pendingLoads.value).toBe(0)

    await expect(request('/roto')).rejects.toBeInstanceOf(ApiRequestError)
    expect(pendingLoads.value).toBe(0)
  })

  it('requestBlob devuelve el cuerpo binario y usa el mismo manejo de errores', async () => {
    storage.set('ccisj-session', JSON.stringify({ token: 'abc123' }))
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'CV no encontrado' }), {
        status: 404, headers: { 'Content-Type': 'application/json' },
      }))
    vi.stubGlobal('fetch', fetchMock)

    const archivo = await requestBlob('/postulante/cvs/5/archivo')
    expect(await archivo.text()).toBe('%PDF-1.7')
    expect((fetchMock.mock.calls[0][1].headers as Record<string, string>).Authorization).toBe('Bearer abc123')

    const error = await requestBlob('/postulante/cvs/6/archivo').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiRequestError)
    expect(error).toMatchObject({ status: 404, message: 'CV no encontrado' })
  })

  it('does not send Authorization when the stored session has no token', async () => {
    storage.set('ccisj-session', JSON.stringify({ email: 'sin-token@x.test' }))
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetchMock)

    await request('/public')

    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>
    expect(headers.Authorization).toBeUndefined()
  })

  it('sends JSON requests with the current bearer token and custom headers', async () => {
    storage.set('ccisj-session', JSON.stringify({ token: 'abc123' }))
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(request<{ ok: boolean }>('/profile', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ana' }),
      headers: { 'X-Trace': 'test' },
    })).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledWith('/api/profile', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ana' }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer abc123',
        'X-Trace': 'test',
      },
    })
  })

  it('does not force JSON content type for file uploads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const body = new FormData()
    body.append('file', new Blob(['cv']), 'cv.txt')

    await expect(request<void>('/cv', { method: 'POST', body })).resolves.toBeUndefined()

    expect(fetchMock).toHaveBeenCalledWith('/api/cv', {
      method: 'POST',
      body,
      headers: {},
    })
  })

  it('un 200 o un 204 sin cuerpo devuelven undefined en vez de fallar al leer JSON', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 })))

    await expect(request<void>('/postulante/notificaciones/marcar-leidas', { method: 'POST' })).resolves.toBeUndefined()
    await expect(request<void>('/auth/permanencia/confirmar', { method: 'POST' })).resolves.toBeUndefined()
  })

  describe('cuando el servidor rechaza la sesión guardada', () => {
    const rechazo = () => new Response(JSON.stringify({ detail: 'No autenticado' }), { status: 401 })

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
    })
    afterEach(() => onSessionExpired(null))

    it('avisa una sola vez: las respuestas siguientes llegan con la sesión ya borrada', async () => {
      storage.set('ccisj-session', JSON.stringify({ token: 'revocado' }))
      const aviso = vi.fn(() => { storage.delete('ccisj-session') })
      onSessionExpired(aviso)
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => rechazo()))

      await expect(request('/postulante/perfiles')).rejects.toMatchObject({ status: 401 })
      await expect(request('/postulante/notificaciones')).rejects.toMatchObject({ status: 401 })

      expect(aviso).toHaveBeenCalledTimes(1)
    })

    it('no avisa si la sesión cambió mientras esperaba la respuesta', async () => {
      storage.set('ccisj-session', JSON.stringify({ token: 'anterior' }))
      const aviso = vi.fn()
      onSessionExpired(aviso)
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => {
        storage.set('ccisj-session', JSON.stringify({ token: 'nuevo' }))
        return rechazo()
      }))

      await expect(request('/postulante/perfiles')).rejects.toMatchObject({ status: 401 })
      expect(aviso).not.toHaveBeenCalled()
    })

    it.each([
      ['sin sesión guardada', null, '/postulante/perfiles', undefined],
      ['en el ingreso con usuario y clave', 'tok', '/auth/login', undefined],
      ['en el ingreso con Google', 'tok', '/auth/google', undefined],
      ['con un token propio del pedido', 'tok', '/postulante/datos-personales', { Authorization: 'Bearer registro' }],
    ])('no lo toma como sesión vencida %s', async (_, token, path, headers) => {
      if (token) storage.set('ccisj-session', JSON.stringify({ token }))
      const aviso = vi.fn()
      onSessionExpired(aviso)
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => rechazo()))

      await expect(request(path, { headers })).rejects.toMatchObject({ status: 401 })
      expect(aviso).not.toHaveBeenCalled()
    })

    it('un 403 no cierra la sesión', async () => {
      storage.set('ccisj-session', JSON.stringify({ token: 'tok' }))
      const aviso = vi.fn()
      onSessionExpired(aviso)
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'Acceso denegado' }), { status: 403 })))

      await expect(request('/admin/socios')).rejects.toMatchObject({ status: 403 })
      expect(aviso).not.toHaveBeenCalled()
    })
  })

  it('ignores malformed sessions instead of blocking public requests', async () => {
    storage.set('ccisj-session', '{invalid')
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ public: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await request('/public')

    expect(fetchMock).toHaveBeenCalledWith('/api/public', {
      headers: { 'Content-Type': 'application/json' },
    })
  })

  it.each([
    [{ detail: 'Detalle específico' }, 'Detalle específico'],
    [{ message: 'Mensaje específico' }, 'Mensaje específico'],
    [{ error: 'Error específico' }, 'Error específico'],
    [{ title: 'Título específico' }, 'Título específico'],
    [{ ignored: true }, 'No fue posible completar la solicitud. Intentá nuevamente en unos momentos.'],
    [null, 'No fue posible completar la solicitud. Intentá nuevamente en unos momentos.'],
  ])('reports structured API errors without replacing their detail', async (payload, expected) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(payload === null ? '' : JSON.stringify(payload), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      }),
    ))

    const error = await request('/validation').catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiRequestError)
    expect(error).toMatchObject({
      message: expected,
      status: 422,
      path: '/validation',
      payload,
    })
  })

  it('handles non-JSON authentication failures and logs diagnostic context', async () => {
    storage.set('ccisj-session', JSON.stringify({ token: 'expired' }))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response('not-json', { status: 401, headers: { 'Content-Type': 'text/plain' } }),
    ))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(request('/private')).rejects.toMatchObject({
      status: 401,
      payload: null,
    })
    expect(consoleError).toHaveBeenCalledWith('[http-request-auth-error]', {
      path: '/private',
      status: 401,
      hasSessionToken: true,
    })
  })
})
