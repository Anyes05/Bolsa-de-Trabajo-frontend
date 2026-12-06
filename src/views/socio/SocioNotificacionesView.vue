<script setup lang="ts">
import { Megaphone } from 'lucide-vue-next'
import { onMounted } from 'vue'
import AppAlert from '../../components/AppAlert.vue'
import AppButton from '../../components/AppButton.vue'
import SocioShell from '../../components/socio/SocioShell.vue'
import { useSocioNotificationsStore, type SocioNotificationItem } from '../../stores/socioNotifications'

const notifications = useSocioNotificationsStore()

onMounted(() => {
  void notifications.load()
})

function openNotice(item: SocioNotificationItem) {
  notifications.openDetail(item)
}
</script>

<template>
  <SocioShell
    active-nav="notificaciones"
    title="Notificaciones"
    subtitle="Novedades y alertas del CCISJ"
  >
    <template #header-actions>
      <AppButton variant="secondary" type="button" :disabled="!notifications.unreadCount" @click="notifications.markAllRead()">
        Marcar todo como leído
      </AppButton>
    </template>

    <AppAlert v-if="notifications.error">{{ notifications.error }}</AppAlert>
    <p v-if="notifications.loading" class="loading-indicator socio-notifications-empty" role="status">Cargando notificaciones...</p>
    <p v-else-if="!notifications.items.length" class="socio-notifications-empty">No tenés notificaciones por ahora.</p>

    <section v-else class="socio-notifications" aria-label="Listado de notificaciones">
      <article
        v-for="item in notifications.items"
        :key="item.id"
        class="socio-notification-card"
        :class="{ 'socio-notification-card--unread': item.unread }"
        role="button"
        tabindex="0"
        @click="openNotice(item)"
        @keydown.enter.prevent="openNotice(item)"
        @keydown.space.prevent="openNotice(item)"
      >
        <span class="socio-notification-card__icon" aria-hidden="true">
          <Megaphone :size="16" />
        </span>
        <div class="socio-notification-card__body">
          <header class="socio-notification-card__header">
            <h2 class="socio-notification-card__header-heading">{{ item.title }}</h2>
          </header>
          <p class="socio-notification-card__body-text">{{ item.body }}</p>
          <div class="socio-notification-card__meta">
            <time class="socio-notification-card__body-time">{{ item.date }}</time>
            <span class="socio-notification-card__read">Ver completo</span>
          </div>
        </div>
        <span v-if="item.unread" class="socio-notification-card__dot" aria-label="No leída"></span>
      </article>
    </section>
  </SocioShell>
</template>

<style scoped>
@layer blocks {
  .socio-notifications-empty {
    margin: 12px 0;
    color: var(--t-fg-68737c);
    font-size: 0.95rem;
  }
}
</style>
