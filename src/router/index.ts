import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { startLoading } from '../services/loadingTracker'
import { onSessionExpired } from '../services/http'
import { installStaleChunkRecovery } from './staleChunkRecovery'
import AccessView from '../views/AccessView.vue'
import RegistrationView from '../views/RegistrationView.vue'
import SessionView from '../views/SessionView.vue'

import AdminDashboardView from '../views/admin/AdminDashboardView.vue'
import AdminSociosView from '../views/admin/AdminSociosView.vue'
import AdminApplicantsView from '../views/admin/AdminApplicantsView.vue'
import AdminOffersView from '../views/admin/AdminOffersView.vue'
import AdminSettingsView from '../views/admin/AdminSettingsView.vue'
import AdminCommunicationsView from '../views/admin/AdminCommunicationsView.vue'
import AdminNewCompanyView from '../views/admin/AdminNewCompanyView.vue'
import AdminOfferApplicationsView from '../views/admin/AdminOfferApplicationsView.vue'
import AdminRubrosView from '../views/admin/AdminRubrosView.vue'

function normalizeRole(value: string | null | undefined) {
  return (value ?? '').trim().toUpperCase()
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'access',
      component: AccessView,
      meta: { guestOnly: true },
    },
    {
      path: '/registro',
      name: 'register',
      component: RegistrationView,
      meta: { guestOnly: true },
    },
    {
      path: '/terminos',
      name: 'terminos',
      component: () => import('../views/TerminosView.vue'),
    },
    {
      path: '/sesion',
      name: 'session',
      component: SessionView,
      meta: { requiresAuth: true },
    },
    {
      path: '/socio/bolsa-empleo',
      name: 'socio-bolsa-empleo',
      component: () => import('../views/socio/SocioBolsaEmpleoView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'] },
    },
    {
      path: '/socio/mis-ofertas',
      name: 'socio-mis-ofertas',
      component: () => import('../views/socio/SocioMisOfertasView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'] },
    },
    {
      path: '/socio/mis-ofertas/:offerId/postulaciones',
      name: 'socio-oferta-postulaciones',
      component: () => import('../views/socio/SocioOfertaPostulacionesView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'] },
    },
    {
      path: '/socio/directorio',
      name: 'socio-directorio',
      component: () => import('../views/socio/SocioDirectorioView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'], requiresDirectivo: true },
    },
    {
      path: '/socio/notificaciones',
      name: 'socio-notificaciones',
      component: () => import('../views/socio/SocioNotificacionesView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'] },
    },
    {
      path: '/socio/perfil',
      name: 'socio-perfil',
      component: () => import('../views/socio/SocioPerfilView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'] },
    },
    {
      path: '/socio/cambiar-clave',
      name: 'socio-cambiar-clave',
      component: () => import('../views/socio/SocioCambiarClaveView.vue'),
      meta: { requiresAuth: true, roles: ['SOCIO'], allowPendingPasswordChange: true },
    },
    {
      path: '/admin',
      name: 'admin-dashboard',
      component: AdminDashboardView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/socios',
      name: 'admin-socios',
      component: AdminSociosView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/socios/nueva',
      name: 'admin-new-company',
      component: AdminNewCompanyView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/socios/historial',
      name: 'admin-socios-historial',
      component: () => import('../views/admin/AdminSociosHistoryView.vue'),
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/socios/importacion',
      name: 'admin-socios-importacion',
      component: () => import('../views/admin/AdminImportacionView.vue'),
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/rubros',
      name: 'admin-rubros',
      component: AdminRubrosView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/postulantes',
      name: 'admin-applicants',
      component: AdminApplicantsView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/ofertas',
      name: 'admin-offers',
      component: AdminOffersView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/ofertas/:offerId/postulaciones',
      name: 'admin-offer-applications',
      component: AdminOfferApplicationsView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/configuracion',
      name: 'admin-settings',
      component: AdminSettingsView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/comunicados',
      name: 'admin-communications',
      component: AdminCommunicationsView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/perfil',
      name: 'admin-perfil',
      component: () => import('../views/admin/AdminPerfilView.vue'),
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
        {
      path: '/postulante/ofertas-empleo',
      name: 'postulante-bolsa-empleo',
      component: () => import('../views/postulante/PostulanteOfertasView.vue'),
      meta: { requiresAuth: true, roles: ['POSTULANTE'] },
    },
    {
      path: '/postulante/mis-perfiles',
      name: 'postulante-mis-perfiles',
      component: () => import('../views/postulante/PostulantePerfilesView.vue'),
      meta: { requiresAuth: true, roles: ['POSTULANTE'] },
    },
    {
      path: '/postulante/mi-perfil',
      name: 'postulante-mi-perfil',
      component: () => import('../views/postulante/PostulanteMiPerfilView.vue'),
      meta: { requiresAuth: true, roles: ['POSTULANTE'] },
    },
    {
      path: '/postulante/notificaciones',
      name: 'postulante-notificaciones',
      component: () => import('../views/postulante/PostulanteNotificacionesView.vue'),
      meta: { requiresAuth: true, roles: ['POSTULANTE'] },
    },
    {
      path: '/permanencia',
      name: 'permanencia',
      component: () => import('../views/PermanenciaConfirmView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  const allowedRoles = to.meta.roles as string[] | undefined
  const currentRole = normalizeRole(auth.role)
  const normalizedAllowedRoles = (allowedRoles ?? []).map((role) => role.trim().toUpperCase())

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'access' }
  }
  if (allowedRoles && currentRole && !normalizedAllowedRoles.includes(currentRole)) {
    return { name: auth.homeRoute }
  }
  if (auth.isAuthenticated && auth.debeCambiarPassword && !to.meta.allowPendingPasswordChange) {
    return { name: 'socio-cambiar-clave' }
  }
  if (to.name === 'socio-cambiar-clave' && auth.isAuthenticated && !auth.debeCambiarPassword) {
    return { name: 'socio-bolsa-empleo' }
  }
  if (to.meta.requiresDirectivo && !auth.isDirectivo) {
    return { name: 'socio-bolsa-empleo' }
  }
  if (to.name === 'session' && auth.isAuthenticated) {
    return { name: auth.homeRoute }
  }
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: auth.homeRoute }
  }
  return true
})

// Barra de carga global mientras se resuelve una navegación (p. ej. descargar una vista diferida).
let stopNavigationLoading: (() => void) | null = null
function finishNavigationLoading() {
  stopNavigationLoading?.()
  stopNavigationLoading = null
}
router.beforeEach(() => {
  finishNavigationLoading()
  stopNavigationLoading = startLoading()
})
router.afterEach(finishNavigationLoading)
router.onError(finishNavigationLoading)

// Pestaña con una versión anterior a un deploy: la vista de destino se carga con la página completa.
installStaleChunkRecovery(router)

// Sesión vencida o cerrada en otro equipo (cerrar sesión o cambiar la clave): se borra la sesión
// local y se vuelve al ingreso con un solo aviso, en vez de dejar la pantalla llena de errores.
onSessionExpired(() => {
  useAuthStore().clearSession()
  void router.replace({ name: 'access', query: { sesion: 'vencida' } })
})

export default router
