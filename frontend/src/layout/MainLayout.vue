<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useTaskbar } from '@/stores/taskbar'
import {
  Monitor, Document, Location, OfficeBuilding, List,
  UserFilled, SwitchButton, Fold, Expand, Menu, Close
} from '@element-plus/icons-vue'
import { ElMessageBox, ElMessage } from 'element-plus'
import { clearTasks } from '@/api/admin'
import TaskDataPanel from '@/components/TaskDataPanel.vue'
import AllTaskImportBtn from '@/components/AllTaskImportBtn.vue'
import DoneTaskList from '@/components/DoneTaskList.vue'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const taskbar = useTaskbar()

const isCollapse = ref(false)
const isMobile = ref(false)
const mobileMenuVisible = ref(false)

function checkScreen() {
  isMobile.value = window.innerWidth < 768
  if (isMobile.value) { isCollapse.value = true; mobileMenuVisible.value = false }
}
onMounted(() => { checkScreen(); window.addEventListener('resize', checkScreen) })
onUnmounted(() => { window.removeEventListener('resize', checkScreen) })

const activeMenu = computed(() => {
  // 面板打开时高亮对应侧边栏
  for (const w of taskbar.windows) {
    if (w.visible && w.content === 'pending') return '/tasks/pending'
    if (w.visible && w.content === 'done') return '/tasks/done'
    if (w.visible && ['elec-overdue','elec-renew','rent-overdue','rent-renew'].includes(w.content)) return '/tasks/pending'
  }
  return route.path
})
const panelLeft = computed(() => (isMobile.value ? '0' : isCollapse.value ? '64px' : '220px'))

// 路由切换时关闭所有面板（任务相关路由除外）
watch(() => route.path, (path) => {
  if (path.startsWith('/tasks')) return
  taskbar.windows.forEach(w => { w.visible = false })
})

function handleMenuClick(path: string) {
  if (path === '/tasks/pending') {
    taskbar.open('pending', '未办清单', 'pending')
    router.push('/tasks/pending').catch(() => {})
  } else if (path === '/tasks/done') {
    taskbar.open('done', '已办清单', 'done')
    router.push('/tasks/done').catch(() => {})
  } else {
    // 非任务页：关闭所有面板
    taskbar.windows.forEach(w => { w.visible = false })
    router.push(path)
  }
  if (isMobile.value) mobileMenuVisible.value = false
}
function handleLogout() { authStore.logout(); router.push('/login') }

async function clearTaskData() {
  try {
    await ElMessageBox.confirm('确定清空所有任务数据？', '确认', { type: 'warning' })
    await clearTasks()
    ElMessage.success('任务数据已清空')
  } catch { /* cancelled */ }
}

function openTask(id: string, title: string, content: string, routePath: string) {
  taskbar.open(id, title, content)
  if (route.path !== routePath) {
    router.push(routePath).catch(() => {})
  }
}
</script>

<template>
  <el-container class="layout-container">
    <div v-if="isMobile && mobileMenuVisible" class="mobile-overlay" @click="mobileMenuVisible = false" />
    <el-aside :class="['layout-aside', { 'aside-mobile': isMobile, 'aside-mobile-open': mobileMenuVisible }]"
      :style="{ width: isMobile ? '220px' : isCollapse ? '64px' : '220px' }">
      <div class="logo">
        <el-icon :size="24"><Document /></el-icon>
        <span v-show="!isCollapse || isMobile" class="logo-text">合同管理系统</span>
      </div>
      <el-menu :default-active="activeMenu" :collapse="isCollapse && !isMobile" :collapse-transition="false"
        background-color="#304156" text-color="#bfcbd9" active-text-color="#409EFF" @select="handleMenuClick">
        <el-menu-item index="/dashboard"><el-icon><Monitor /></el-icon><template #title>工作台</template></el-menu-item>
        <el-menu-item index="/contracts"><el-icon><Document /></el-icon><template #title>合同管理</template></el-menu-item>
        <el-menu-item index="/stations"><el-icon><Location /></el-icon><template #title>基站清单</template></el-menu-item>
        <el-menu-item index="/rooms"><el-icon><OfficeBuilding /></el-icon><template #title>机房清单</template></el-menu-item>
        <el-sub-menu index="/tasks">
          <template #title><el-icon><List /></el-icon><span>任务清单</span></template>
          <el-menu-item index="/tasks/pending"><template #title>未办清单</template></el-menu-item>
          <el-menu-item index="/tasks/done"><template #title>已办清单</template></el-menu-item>
        </el-sub-menu>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="layout-header">
        <div class="header-left">
          <el-icon v-if="!isMobile" class="collapse-btn" @click="isCollapse = !isCollapse" :size="20">
            <Fold v-if="!isCollapse" /><Expand v-else />
          </el-icon>
          <el-icon v-else class="collapse-btn" @click="mobileMenuVisible = !mobileMenuVisible" :size="22"><Menu /></el-icon>
          <div v-if="taskbar.windows.length" class="header-tabs">
            <div v-for="w in taskbar.windows" :key="w.id" :class="['header-tab', { active: w.visible }]"
              @click="taskbar.toggle(w.id)">
              <span>{{ w.title }}</span>
              <el-icon :size="12" @click.stop="taskbar.remove(w.id)" class="tab-close"><Close /></el-icon>
            </div>
          </div>
        </div>
        <div class="header-right">
          <el-dropdown>
            <span class="user-info">
              <el-icon><UserFilled /></el-icon>
              <span class="user-name">{{ authStore.user?.realName || authStore.user?.username }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled>{{ authStore.user?.role === 'admin' ? '管理员' : authStore.user?.role === 'editor' ? '编辑员' : '查看员' }}</el-dropdown-item>
                <el-dropdown-item divided @click="handleLogout"><el-icon><SwitchButton /></el-icon> 退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="layout-main">
        <router-view />
      </el-main>
    </el-container>
  </el-container>

  <!-- 悬浮面板（与 layout-container 平级） -->
  <template v-for="w in taskbar.windows" :key="w.id">
    <div v-show="w.visible" class="full-panel" :style="{ left: panelLeft }">
      <div class="full-panel-header">
        <span>{{ w.title }}</span>
        <el-icon :size="18" style="cursor:pointer;" @click="taskbar.close(w.id)"><Close /></el-icon>
      </div>
      <div class="full-panel-body">
        <!-- 未办清单 -->
        <template v-if="w.content === 'pending'">
          <div style="margin-bottom:16px;display:flex;align-items:center;gap:12px;">
            <AllTaskImportBtn />
            <el-button v-if="authStore.isAdmin()" type="danger" size="small" @click="clearTaskData">清空任务数据</el-button>
          </div>
          <el-row :gutter="20">
            <el-col :xs="24" :sm="12">
              <el-card header="电费" shadow="hover">
                <div style="display:flex;flex-direction:column;gap:12px;">
                  <el-button size="large" @click="openTask('elec-overdue','电费逾期未付款清单','elec-overdue','/tasks/pending')">电费逾期未付款清单</el-button>
                  <el-button size="large" @click="openTask('elec-renew','电费合同到期续签清单','elec-renew','/tasks/pending')">电费合同到期续签清单</el-button>
                </div>
              </el-card>
            </el-col>
            <el-col :xs="24" :sm="12">
              <el-card header="租费" shadow="hover">
                <div style="display:flex;flex-direction:column;gap:12px;">
                  <el-button size="large" @click="openTask('rent-overdue','租费逾期未付款清单','rent-overdue','/tasks/pending')">租费逾期未付款清单</el-button>
                  <el-button size="large" @click="openTask('rent-renew','租费合同到期续签清单','rent-renew','/tasks/pending')">租费合同到期续签清单</el-button>
                </div>
              </el-card>
            </el-col>
          </el-row>
        </template>
        <!-- 已办清单 -->
        <template v-else-if="w.content === 'done'">
          <DoneTaskList />
        </template>
        <!-- 任务数据面板（四个子任务） -->
        <template v-else>
          <TaskDataPanel :task-type="w.id" :title="w.title" />
        </template>
      </div>
    </div>
  </template>
</template>

<style scoped>
.layout-container { height: 100vh; overflow: hidden; }
.layout-aside { background-color: #304156; overflow: hidden; transition: width 0.3s; flex-shrink: 0; }
.layout-container>.el-container { display: flex; flex-direction: column; flex: 1; overflow: hidden; }
.aside-mobile { position: fixed; left: 0; top: 0; bottom: 0; z-index: 1001; transform: translateX(-100%); transition: transform 0.3s; }
.aside-mobile-open { transform: translateX(0); }
.mobile-overlay { position: fixed; inset: 0; z-index: 1000; background: rgba(0,0,0,0.45); }
.logo { height: 60px; display: flex; align-items: center; justify-content: center; gap: 8px; color: #fff; font-size: 18px; font-weight: bold; border-bottom: 1px solid rgba(255,255,255,0.1); }
.logo-text { white-space: nowrap; }
.layout-header { background: #fff; border-bottom: 1px solid #e6e6e6; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; height: 56px; flex-shrink: 0; }
.header-left { display: flex; align-items: center; gap: 12px; flex: 1; overflow: hidden; }
.collapse-btn { cursor: pointer; color: #666; flex-shrink: 0; }
.collapse-btn:hover { color: #409EFF; }
.header-tabs { display: flex; gap: 4px; overflow: hidden; padding: 5px; }
.header-tab { display: flex; align-items: center; padding: 4px 12px; background: #e8e8e8; font-size: 12px; cursor: pointer; max-width: 160px; white-space: nowrap; overflow: hidden; border-radius: 6px 6px 0 0; transition: background 0.15s; box-shadow: 2px -1px 3px rgb(118, 110, 110);}
.header-tab.active { background: #efefef; font-weight: 600; box-shadow:2px -1px 1px rgb(118, 110, 110);transition: 0.25s;transform: scale(0.98);margin-top: 1px;}
.header-tab:hover { background: #dcdcdc; }
.tab-close { margin-left: 6px; flex-shrink: 0; opacity: 0.5; }
.tab-close:hover { opacity: 1; }
.user-info { display: flex; align-items: center; gap: 6px; cursor: pointer; color: #333; flex-shrink: 0; }
.layout-main { background: #f0f2f5; padding: 16px; flex: 1; overflow: auto; min-height: 0; }

/* 全屏面板 */
.full-panel { position: fixed; top: 56px; right: 0; bottom: 0; background: #fff; z-index: 999; display: flex; flex-direction: column; }
.full-panel-header { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; background: #f5f5f5; border-bottom: 1px solid #e6e6e6; font-size: 14px; font-weight: 600; flex-shrink: 0; }
.full-panel-body { padding: 20px; overflow: auto; flex: 1; }

@media (max-width:767px) {
  .user-name { display: none; }
  .layout-main { padding: 10px; }
  .header-tab { font-size: 11px; padding: 3px 8px; max-width: 100px; }
}
@media (min-width:768px) and (max-width:1023px) { .layout-main { padding: 14px; } }
</style>
