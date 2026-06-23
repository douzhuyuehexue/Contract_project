import { reactive } from 'vue'

interface TaskWindow {
  id: string
  title: string
  visible: boolean
  content: string
}

const windows = reactive<TaskWindow[]>([])

export function useTaskbar() {
  function open(id: string, title: string, content: string) {
    // 隐藏其他面板，同一时间仅一个可见
    windows.forEach(w => { w.visible = false })
    const existing = windows.find(w => w.id === id)
    if (existing) {
      existing.visible = true
    } else {
      windows.push({ id, title, visible: true, content })
    }
  }

  function close(id: string) {
    const w = windows.find(w => w.id === id)
    if (w) w.visible = false
  }

  function toggle(id: string) {
    const w = windows.find(w => w.id === id)
    if (!w) return
    if (w.visible) {
      w.visible = false
    } else {
      // 关闭其他，打开这个
      windows.forEach(x => { x.visible = false })
      w.visible = true
    }
  }

  function isOpen(id: string) {
    return windows.find(w => w.id === id)?.visible ?? false
  }

  function remove(id: string) {
    const idx = windows.findIndex(w => w.id === id)
    if (idx >= 0) windows.splice(idx, 1)
  }

  return { windows, open, close, toggle, isOpen, remove }
}
