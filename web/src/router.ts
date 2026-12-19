import { createRouter, createWebHashHistory } from 'vue-router'
import Play from './pages/Play.vue'
import Result from './pages/Result.vue'
import { questionCount, results } from './results'

// GitHub Pages は存在しないパスを 404 にするので、ハッシュでページを切り替える。
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Play },
    {
      path: '/result',
      component: Result,
      // 直接開いたときや再読み込みのあとは合否が残っていないので、最初から始める。
      beforeEnter: () => results.length === questionCount || '/',
    },
    { path: '/:path(.*)*', redirect: '/' },
  ],
})
