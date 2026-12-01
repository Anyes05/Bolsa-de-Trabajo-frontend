// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import TerminosView from './TerminosView.vue'

describe('vista de términos y condiciones', () => {
  it('muestra las secciones de los términos y el enlace para volver al ingreso', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', name: 'access', component: defineComponent({ render: () => h('div') }) },
        { path: '/terminos', name: 'terminos', component: TerminosView },
      ],
    })
    await router.push('/terminos')
    await router.isReady()
    const wrapper = mount(TerminosView, { global: { plugins: [router] } })
    expect(wrapper.find('h1').text()).toBe('Términos y condiciones')
    expect(wrapper.findAll('h2').map((titulo) => titulo.text())).toEqual([
      '1. Quién opera el sistema', '2. Cuentas', '3. Datos personales',
      '4. Plazo de conservación de los datos', '5. Derechos del titular de los datos',
      '6. Contenido y archivos', '7. Comunicaciones', '8. Limitación',
    ])
    expect(wrapper.text()).toContain('se borran de inmediato y de forma definitiva')
    expect(wrapper.text()).toContain('Ley N.º 18.331')
    expect(wrapper.find('a').attributes('href')).toBe('/')
    // Canal concreto para ejercer los derechos de la Ley 18.331.
    expect(wrapper.find('a[href="mailto:info@ccisanjose.com.uy"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('4342 2052')
    expect(wrapper.text()).toContain('Artigas 525, San José de Mayo')
    expect(wrapper.find('img.brand-logo').exists()).toBe(true)
  })
})
