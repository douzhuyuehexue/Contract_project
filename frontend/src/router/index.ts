import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/views/Login.vue'),
      meta: { title: '登录', noAuth: true },
    },
    {
      path: '/register',
      name: 'Register',
      component: () => import('@/views/Register.vue'),
      meta: { title: '注册', noAuth: true },
    },
    {
      path: '/',
      component: () => import('@/layout/MainLayout.vue'),
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'Dashboard',
          component: () => import('@/views/Dashboard.vue'),
          meta: { title: '工作台', icon: 'Monitor' },
        },
        {
          path: 'contracts',
          name: 'ContractList',
          component: () => import('@/views/ContractList.vue'),
          meta: { title: '合同管理', icon: 'Document' },
        },
        {
          path: 'stations',
          name: 'StationList',
          component: () => import('@/views/StationList.vue'),
          meta: { title: '基站清单', icon: 'Location' },
        },
        {
          path: 'rooms',
          name: 'RoomList',
          component: () => import('@/views/RoomList.vue'),
          meta: { title: '机房清单', icon: 'OfficeBuilding' },
        },
        {
          path: 'tasks/pending',
          name: 'PendingTasks',
          component: () => import('@/views/PendingTasks.vue'),
          meta: { title: '未办清单' },
        },
        {
          path: 'tasks/done',
          name: 'DoneTasks',
          component: () => import('@/views/DoneTasks.vue'),
          meta: { title: '已办清单' },
        },
      ],
    },
  ],
})

// 路由守卫：未登录跳转登录页
router.beforeEach((to, _from, next) => {
  const token = localStorage.getItem('token')
  if (!to.meta.noAuth && !token) {
    next('/login')
  } else if (to.path === '/login' && token) {
    next('/dashboard')
  } else {
    next()
  }
})

export default router
