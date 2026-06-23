<script setup lang="ts">
import { ref, watch, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/api/request'
import { useAuthStore } from '@/stores/auth'
import { triggerDoneRefresh } from '@/stores/eventBus'

const props = defineProps<{ targetType: string; targetId: number | null; taskProgress: string; taskCreatedAt: string; readonly?: boolean }>()

const authStore = useAuthStore()
const processes = ref<any[]>([])
const loading = ref(false)
const saving = ref(false)
const confirmVisible = ref(false)

// 当前编辑中的接收人和处理意见（独立于processes）
const editReceiver = ref('')
const editOpinion = ref('')

const canEdit = computed(() => {
  if (processes.value.length === 0) return true
  const last = processes.value[processes.value.length - 1]
  const nextHandler = last.receiver || last.handler
  if (!nextHandler) return true
  return authStore.user?.realName === nextHandler
})

async function searchUsers(q: string, cb: Function) {
  if (!q) { cb([]); return }
  try {
    const res = await request.get('/users/search', { params: { q } })
    cb(((res as any).data || []).map((u: any) => ({ value: u.real_name, label: u.real_name })))
  } catch { cb([]) }
}

async function fetchProcesses() {
  if (!props.targetId) { processes.value = []; return }
  loading.value = true
  try {
    const res = await request.get('/tasks/processes', { params: { target_type: props.targetType, target_id: props.targetId } })
    processes.value = (res as any).data || []
  } catch { /* handled */ } finally { loading.value = false }
}

function nowTime() {
  const d = new Date()
  const Y = d.getFullYear(); const M = String(d.getMonth() + 1).padStart(2, '0'); const D = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0'); const m = String(d.getMinutes()).padStart(2, '0')
  return `${Y}/${M}/${D}-${h}:${m}`
}

function defaultReceiveTime() {
  if (!props.taskCreatedAt) return ''
  const d = new Date(props.taskCreatedAt)
  const Y = d.getFullYear(); const M = String(d.getMonth() + 1).padStart(2, '0'); const D = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0'); const m = String(d.getMinutes()).padStart(2, '0')
  return `${Y}/${M}/${D}-${h}:${m}`
}

// 下一行默认值（取最新一条，即数组第一个）
const nextRow = computed(() => {
  const last = processes.value.length ? processes.value[processes.value.length - 1] : null
  return {
    progress_status: last ? (last.opinion || '') : (props.taskProgress || ''),
    handler: last ? (last.receiver || last.handler || '') : '',
    receive_time: last ? nowTime() : defaultReceiveTime(),
  }
})

function resetEdit() {
  editReceiver.value = ''
  editOpinion.value = ''
}

async function init() {
  if (!props.targetId) return
  resetEdit()
  await fetchProcesses()
}

onMounted(init)
watch(() => props.targetId, async (id) => { if (id) await init() })

async function handleSubmitClick() {
  const recv = editReceiver.value.trim()
  if (recv) {
    try {
      const res = await request.get('/users/search', { params: { q: recv } })
      if (!((res as any).data || []).find((u: any) => u.real_name === recv)) {
        ElMessage.warning('接收人姓名不存在'); return
      }
    } catch { ElMessage.warning('校验失败'); return }
  }
  confirmVisible.value = true
}

async function submitProcess() {
  saving.value = true
  try {
    await request.post('/tasks/processes', {
      target_type: props.targetType,
      target_id: props.targetId,
      progress_status: nextRow.value.progress_status,
      handler: nextRow.value.handler,
      receiver: editReceiver.value,
      receive_time: nextRow.value.receive_time,
      opinion: editOpinion.value,
    })
    confirmVisible.value = false
    resetEdit()
    await fetchProcesses()
  } catch { /* handled */ } finally { saving.value = false }
}

async function handleConfirmToNext() {
  const prevReceiver = editReceiver.value
  await submitProcess()
  ElMessage.success('提交成功，请继续填写下一处理人')
}

async function handleConfirmDone() {
  await submitProcess()
  try {
    await request.post('/tasks/done', { target_type: props.targetType, target_id: props.targetId })
    triggerDoneRefresh()
  } catch { /* ignore */ }
  ElMessage.success('已标记为完成')
}
</script>

<template>
  <div style="margin-top:16px;">
    <div style="display:flex;align-items:center;gap:8px;">
      <strong>流程追踪 ({{ processes.length }})</strong>
      <span v-if="!canEdit" style="font-size:12px;color:#f56c6c;">仅当前处理人可操作</span>
    </div>

    <table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:13px;">
      <thead>
        <tr style="background:#f5f5f5;">
          <th style="border:1px solid #ddd;padding:6px;">处理进度</th>
          <th style="border:1px solid #ddd;padding:6px;width:100px;">当前处理人</th>
          <th style="border:1px solid #ddd;padding:6px;">接收时间</th>
          <th style="border:1px solid #ddd;padding:6px;width:300px;">处理意见</th>
          <th style="border:1px solid #ddd;padding:6px;width:100px;">接收人</th>
          <th style="border:1px solid #ddd;padding:6px;width:80px;">操作</th>
        </tr>
      </thead>
      <tbody>
        <!-- 已有数据行（只读） -->
        <tr v-for="p in processes" :key="p.id">
          <td style="border:1px solid #ddd;padding:6px;">{{ p.progress_status }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ p.handler || '-' }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ p.receive_time }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ p.opinion }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ p.receiver }}</td>
          <td style="border:1px solid #ddd;padding:6px;"></td>
        </tr>
        <!-- 下一行编辑（已办清单不显示） -->
        <tr v-if="!readonly" style="background:#fafafa;">
          <td style="border:1px solid #ddd;padding:6px;">{{ nextRow.progress_status }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ nextRow.handler || '-' }}</td>
          <td style="border:1px solid #ddd;padding:6px;">{{ nextRow.receive_time }}</td>
          <td style="border:1px solid #ddd;padding:6px;">
            <el-input v-model="editOpinion" size="small" :disabled="!canEdit" />
          </td>
          <td style="border:1px solid #ddd;padding:6px;">
            <el-autocomplete v-model="editReceiver" :fetch-suggestions="searchUsers" size="small" placeholder="接收人" style="width:100%;" :debounce="300" :disabled="!canEdit" />
          </td>
          <td style="border:1px solid #ddd;padding:6px;text-align:center;">
            <el-button type="primary" size="small" :disabled="!canEdit" @click="handleSubmitClick">提交</el-button>
          </td>
        </tr>
      </tbody>
    </table>

    <el-dialog v-model="confirmVisible" title="请确认提交" width="500px" class="confirm-dialog">
      <div style="display:flex;gap:12px;justify-content:center;align-items:flex-end;height:150px;margin:16px 0 10px;">
        <el-button @click="handleConfirmToNext">提交到下一处理人</el-button>
        <el-button class="done-btn" @click="handleConfirmDone">提交到已完成</el-button>
        <el-button class="cancel-btn" @click="confirmVisible = false">取消</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.confirm-dialog :deep(.el-dialog__header) { padding: 30px 30px 0 30px !important; margin-left: 0 !important; }
.confirm-dialog :deep(.el-dialog__title) { margin-left: 0 !important; }
.cancel-btn:hover { color: #f56c6c !important; border-color: #f56c6c !important; }
.done-btn:hover { color: #67c23a !important; border-color: #67c23a !important; }
</style>
