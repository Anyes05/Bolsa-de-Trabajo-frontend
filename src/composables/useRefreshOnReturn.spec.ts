// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useRefreshOnReturn } from './useRefreshOnReturn'

function montar(refresh: () => unknown) {
  return mount(defineComponent({
    setup() {
      useRefreshOnReturn(refresh, 10_000)
      return () => h('div')
    },
  }))
}

function visibilidad(estado: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => estado })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('recargar datos al volver a la ventana', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-05T20:00:00-03:00'))
  })

  afterEach(() => {
    visibilidad('visible')
    vi.useRealTimers()
  })

  it('recarga al volver, pero no más de una vez cada 10 segundos', () => {
    const refresh = vi.fn()
    const wrapper = montar(refresh)

    window.dispatchEvent(new Event('focus'))
    expect(refresh).not.toHaveBeenCalled()

    vi.advanceTimersByTime(10_000)
    window.dispatchEvent(new Event('focus'))
    expect(refresh).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(3_000)
    visibilidad('visible')
    expect(refresh).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(10_000)
    visibilidad('hidden')
    expect(refresh).toHaveBeenCalledTimes(1)
    visibilidad('visible')
    expect(refresh).toHaveBeenCalledTimes(2)

    wrapper.unmount()
    vi.advanceTimersByTime(60_000)
    window.dispatchEvent(new Event('focus'))
    visibilidad('visible')
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
