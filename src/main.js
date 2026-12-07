import '@/assets/css/main.css'

import { createApp, defineAsyncComponent } from 'vue'
import App from '@/App.vue'
import { router } from '@/router'
import store from '@/store'
import VueMatomo from 'vue-matomo'

import useLayout from '@/composables/use-layout'

window.global = window

const app = createApp(App).provide('variable-layout', useLayout())
  .component('PageBreak', defineAsyncComponent(() =>
    import('@/components/PageBreak.vue')
  ))
  .use(router)
  .use(store)

// Matomo tracking, only when both its URL and site ID are set
const matomoUrl = import.meta.env.VITE_APP_MATOMO_URL
const matomoSiteId = import.meta.env.VITE_APP_MATOMO_SITE_ID
if (matomoUrl && matomoSiteId) {
  app.use(VueMatomo, {
    host: matomoUrl,
    siteId: parseInt(matomoSiteId, 10),
    router,
    enableLinkTracking: true,
    disableCookies: true
  })
}

app.mount('#app')
