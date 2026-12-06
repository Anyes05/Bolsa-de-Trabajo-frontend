// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import GlobalLoadingBar from './GlobalLoadingBar.vue'
import { isGlobalLoading, pendingLoads, resetLoading, startLoading, trackLoading } from '../services/loadingTracker'

describe('contador de carga global', () => {
  beforeEach(resetLoading)

  it('cuenta trabajos concurrentes y cada fin es idempotente', () => {
    const a = startLoading()
    const b = startLoading()
    expect(pendingLoads.value).toBe(2)
    a()
    a()
    expect(pendingLoads.value).toBe(1)
    expect(isGlobalLoading.value).toBe(true)
    b()
    expect(isGlobalLoading.value).toBe(false)
  })

  it('libera la carga aunque el trabajo falle', async () => {
    await expect(trackLoading(async () => { throw new Error('falló') })).rejects.toThrow('falló')
    expect(pendingLoads.value).toBe(0)
    await expect(trackLoading(async () => 7)).resolves.toBe(7)
    expect(pendingLoads.value).toBe(0)
  })
})

describe('barra de carga global', () => {
  beforeEach(() => {
    resetLoading()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetLoading()
  })

  it('aparece tras una breve espera y se oculta al terminar', async () => {
    const wrapper = mount(GlobalLoadingBar, { props: { delayMs: 150 } })
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)

    const stop = startLoading()
    await nextTick()
    vi.advanceTimersByTime(100)
    await nextTick()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)

    vi.advanceTimersByTime(60)
    await nextTick()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(true)
    expect(wrapper.find('[role="status"]').text()).toBe('Cargando…')

    stop()
    await nextTick()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
    expect(wrapper.find('[role="status"]').text()).toBe('')
  })

  it('no parpadea con cargas más cortas que la espera', async () => {
    const wrapper = mount(GlobalLoadingBar, { props: { delayMs: 150 } })
    const stop = startLoading()
    await nextTick()
    vi.advanceTimersByTime(50)
    stop()
    await nextTick()
    vi.advanceTimersByTime(500)
    await nextTick()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
  })

  it('se muestra de inmediato sin espera', async () => {
    const wrapper = mount(GlobalLoadingBar, { props: { delayMs: 0 } })
    startLoading()
    await nextTick()
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(true)
  })
})
