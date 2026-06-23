<script setup lang="ts">
import { ref, onMounted, reactive, watch } from 'vue'
import { getContractStats } from '@/api/contract'
import { clearAllData } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import { ElMessage, ElMessageBox } from 'element-plus'
import { DocumentCopy, Location, OfficeBuilding, Delete } from '@element-plus/icons-vue'
import request from '@/api/request'
import { doneRefreshKey } from '@/stores/eventBus'
import TaskProcess from '@/components/TaskProcess.vue'

const authStore = useAuthStore()

const stats = reactive({ totalCount: 0, stationCount: 0, roomCount: 0 })
const loading = ref(false)

async function fetchStats() {
  loading.value = true
  try {
    const res = await getContractStats()
    Object.assign(stats, res.data)
  } catch { /* handled */ } finally { loading.value = false }
}

const clearing = ref(false)
async function handleClearData() {
  try {
    await ElMessageBox.confirm('此操作将清空所有数据，用户表不受影响。确定继续？', '危险操作', { confirmButtonText: '下一步', type: 'warning' })
    await ElMessageBox.prompt('请输入 "确认清空" 以继续', '再次确认', { confirmButtonText: '确认清空', inputPattern: /^确认清空$/, inputErrorMessage: '请准确输入' })
    clearing.value = true
    await clearAllData()
    ElMessage.success('已清空')
    fetchStats()
    fetchExpiring()
    fetchTodo()
  } catch { /* cancelled */ } finally { clearing.value = false }
}

// 合同到期清单
const expiringContracts = ref<any[]>([])
async function fetchExpiring() {
  try {
    const res = await request.get('/contracts/expiring')
    expiringContracts.value = (res as any).data || []
  } catch { /* ignored */ }
}

// 待办清单
const todoList = ref<any[]>([])
async function fetchTodo() {
  try {
    const res = await request.get('/contracts/todo')
    todoList.value = (res as any).data || []
  } catch { /* ignored */ }
}

const expiringDetailVisible = ref(false)
const expiringDetailRow = ref<any>(null)
async function showExpiringDetail(row: any) {
  try {
    const res = await request.get(`/contracts/${row.id}`)
    expiringDetailRow.value = (res as any).data
  } catch { expiringDetailRow.value = row }
  expiringDetailVisible.value = true
}

const todoDetailVisible = ref(false)
const todoDetailRow = ref<any>(null)
function showTodoDetail(row: any) { todoDetailRow.value = row; todoDetailVisible.value = true }

onMounted(() => { fetchStats(); fetchExpiring(); fetchTodo() })
watch(doneRefreshKey, () => { fetchStats(); fetchExpiring(); fetchTodo() })
</script>

<template>
  <div class="dashboard">
    <div class="dashboard-header">
      <h2>工作台</h2>
      <el-button v-if="authStore.isAdmin()" type="danger" :icon="Delete" :loading="clearing" size="small" @click="handleClearData">一键清空数据</el-button>
    </div>

    <div class="stats-row">
      <el-card shadow="hover" class="stat-card">
        <div class="stat-content">
          <div class="stat-icon" style="background:#e6f7ff;"><el-icon :size="26" color="#1890ff"><DocumentCopy /></el-icon></div>
          <div class="stat-info"><div class="stat-label">合同总数</div><div class="stat-value">{{ stats.totalCount }}</div></div>
        </div>
      </el-card>
      <el-card shadow="hover" class="stat-card">
        <div class="stat-content">
          <div class="stat-icon" style="background:#e6f7ff;"><el-icon :size="26" color="#409EFF"><Location /></el-icon></div>
          <div class="stat-info"><div class="stat-label">基站数</div><div class="stat-value">{{ stats.stationCount }}</div></div>
        </div>
      </el-card>
      <el-card shadow="hover" class="stat-card">
        <div class="stat-content">
          <div class="stat-icon" style="background:#f0f9eb;"><el-icon :size="26" color="#67C23A"><OfficeBuilding /></el-icon></div>
          <div class="stat-info"><div class="stat-label">机房数</div><div class="stat-value">{{ stats.roomCount }}</div></div>
        </div>
      </el-card>
    </div>

    <el-row :gutter="20" style="margin-top:16px;flex:1;min-height:0;">
      <!-- 合同到期清单 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="hover" style="height:100%;">
          <template #header>合同到期清单 ({{ expiringContracts.length }})</template>
          <div style="max-height:300px;overflow:auto;">
            <table v-if="expiringContracts.length" style="width:100%;font-size:13px;border-collapse:collapse;">
              <tr v-for="c in expiringContracts" :key="c.id" style="cursor:pointer;border-bottom:1px solid #eee;" @click="showExpiringDetail(c)">
                <td style="padding:6px;">{{ c.contract_name }}</td>
                <td style="padding:6px;text-align:right;color:#999;white-space:nowrap;">{{ c.contract_end?.slice(0,10) }}</td>
              </tr>
            </table>
            <el-empty v-else description="暂无即将到期合同" :image-size="60" />
          </div>
        </el-card>
      </el-col>
      <!-- 待办清单 -->
      <el-col :xs="24" :md="12">
        <el-card shadow="hover" style="height:100%;">
          <template #header>待办清单 ({{ todoList.length }})</template>
          <div style="max-height:300px;overflow:auto;">
            <table v-if="todoList.length" style="width:100%;font-size:13px;border-collapse:collapse;">
              <tr v-for="t in todoList" :key="t.target_type+t.target_id" style="cursor:pointer;border-bottom:1px solid #eee;" @click="showTodoDetail(t)">
                <td style="padding:6px;">{{ t.display_name }}</td>
                <td style="padding:6px;text-align:right;color:#f56c6c;white-space:nowrap;">{{ t.progress_status }}</td>
              </tr>
            </table>
            <el-empty v-else description="暂无待办" :image-size="60" />
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 到期合同详情 -->
    <el-dialog v-model="expiringDetailVisible" title="合同详情" width="800px">
      <template v-if="expiringDetailRow">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="合同名称" :span="2">{{ expiringDetailRow.contract_name }}</el-descriptions-item>
          <el-descriptions-item label="合同编号">{{ expiringDetailRow.contract_no }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{ expiringDetailRow.type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点归属">{{ expiringDetailRow.site_attribution || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点类型">{{ expiringDetailRow.site_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点名称">{{ expiringDetailRow.site_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="报账点编号">{{ expiringDetailRow.account_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="地址" :span="3">{{ expiringDetailRow.address || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同期始">{{ expiringDetailRow.contract_start?.slice(0,10) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同期终">{{ expiringDetailRow.contract_end?.slice(0,10) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="价格">{{ expiringDetailRow.price ? '¥' + Number(expiringDetailRow.price).toLocaleString() : '-' }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ expiringDetailRow.supplier || '-' }}</el-descriptions-item>
          <el-descriptions-item label="联系人">{{ expiringDetailRow.contact_person || '-' }}</el-descriptions-item>
          <el-descriptions-item label="联系方式">{{ expiringDetailRow.contact_phone || '-' }}</el-descriptions-item>
          <el-descriptions-item label="区域">{{ expiringDetailRow.region || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同状态">{{ expiringDetailRow.contract_status || '-' }}</el-descriptions-item>
          <el-descriptions-item label="负责人">{{ expiringDetailRow.new_owner || '-' }}</el-descriptions-item>
          <el-descriptions-item label="缴费期始">{{ expiringDetailRow.pay_start?.slice(0,10) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="缴费期终">{{ expiringDetailRow.pay_end?.slice(0,10) || '-' }}</el-descriptions-item>
          <el-descriptions-item label="缴费周期">{{ expiringDetailRow.pay_period || '-' }}</el-descriptions-item>
          <el-descriptions-item label="支付情况">{{ expiringDetailRow.is_overdue || '-' }}</el-descriptions-item>
        </el-descriptions>
      </template>
      <template #footer><el-button @click="expiringDetailVisible = false">关闭</el-button></template>
    </el-dialog>

    <!-- 待办详情 -->
    <el-dialog v-model="todoDetailVisible" title="待办详情" width="900px" top="3vh">
      <template v-if="todoDetailRow">
        <TaskProcess
          :key="todoDetailRow.target_type + '-' + todoDetailRow.target_id"
          :target-type="todoDetailRow.target_type"
          :target-id="todoDetailRow.target_id"
          :task-progress="todoDetailRow.progress_status"
          :task-created-at="todoDetailRow.created_at || ''"
        />
      </template>
      <template #footer><el-button @click="todoDetailVisible = false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.dashboard { display: flex; flex-direction: column; height: 100%; }
.dashboard-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.dashboard h2 { margin: 0; color: #333; font-size: 20px; }
.stats-row { display: flex; gap: 16px; }
.stat-card { flex: 1 1 0; min-width: 0; cursor: pointer; }
.stat-content { display: flex; align-items: center; gap: 14px; }
.stat-icon { width: 50px; height: 50px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.stat-label { font-size: 13px; color: #999; margin-bottom: 2px; }
.stat-value { font-size: 22px; font-weight: bold; color: #333; }
</style>
