import { ref } from 'vue'

// 简单的全局事件：已完成数量变化时触发
export const doneRefreshKey = ref(0)

export function triggerDoneRefresh() {
  doneRefreshKey.value++
}
