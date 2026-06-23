<script setup lang="ts">
import { ref, watch } from 'vue'
import { getTaskList, batchDeleteTasks } from '@/api/task'
import { ElMessage, ElMessageBox } from 'element-plus'
import TaskProcess from '@/components/TaskProcess.vue'
import { doneRefreshKey } from '@/stores/eventBus'

const props = defineProps<{ taskType: string; title: string }>()

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const keyword = ref('')
const progressFilter = ref<string[]>([])
const progressOptions = ref<string[]>([])
const selectedIds = ref<number[]>([])

function handleSelectAll(val: any) {
  if (val.length > 0) {
    selectedIds.value = list.value.map((item: any) => item.id)
  } else {
    selectedIds.value = []
  }
}

async function handleBatchDelete() {
  if (!selectedIds.value.length) { ElMessage.warning('请先选择数据'); return }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedIds.value.length} 条数据？`, '确认删除', { type: 'warning' })
    await batchDeleteTasks(props.taskType, selectedIds.value)
    ElMessage.success(`已删除 ${selectedIds.value.length} 条`)
    selectedIds.value = []
    fetchList()
  } catch { /* cancelled */ }
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getTaskList(props.taskType, {
      page: page.value, pageSize: pageSize.value,
      keyword: keyword.value || undefined,
      progress: progressFilter.value.length ? progressFilter.value.join(',') : undefined,
    })
    list.value = (res as any).data.list
    total.value = (res as any).data.total
  } catch { /* handled */ } finally { loading.value = false }
}

function handleSearch() { page.value = 1; selectedIds.value = []; fetchList() }
function handlePageChange(p: number) { page.value = p; selectedIds.value = []; fetchList() }
function handlePageSizeChange(s: number) { pageSize.value = s; page.value = 1; selectedIds.value = []; fetchList() }
function handleProgressChange() { page.value = 1; selectedIds.value = []; fetchList() }

// 加载全部进度选项
async function loadProgressOptions() {
  try {
    const res = await getTaskList(props.taskType, { page: 1, pageSize: 500 })
    const all = (res as any).data.list as any[]
    const seen = new Set<string>()
    for (const item of all) { if (item.progress) seen.add(item.progress) }
    progressOptions.value = Array.from(seen).sort()
  } catch { /* ignored */ }
}

watch(() => props.taskType, () => {
  if (props.taskType) { keyword.value = ''; progressFilter.value = []; loadProgressOptions(); fetchList() }
}, { immediate: true })

watch(doneRefreshKey, () => { fetchList() })

function formatOverdue(d: number | null) {
  if (d == null) return '-'
  if (d < 365) return d + '天'
  const years = Math.floor(d / 365)
  const days = d % 365
  return days > 0 ? years + '年零' + days + '天' : years + '年'
}

const detailVisible = ref(false)
const detailRow = ref<any>(null)
const detailLabels = ref<[string, string][]>([])

const labelMap: Record<string, Record<string, string>> = {
  'rent-overdue': {
    site_attr: '站点属性', site_name: '站点名称', account_no: '报账点编码',
    related_room: '关联综资机房', pay_period: '合同规定的支付周期', pay_end_date: '缴费期终',
    overdue_days: '逾期时间(天)', progress: '进度', pay_plan_date: '何时付款',
    is_owner_cause: '是否业主原因', overdue_reason: '逾期未付款具体原因', planned_pay_date: '计划付款时间',
  },
  'rent-renew': {
    site_attr: '站点属性', account_no: '报账点编码', account_name: '报账点名称（三费系统）',
    related_room: '关联机房', contract_no: '合同编码', annual_rent: '年租金',
    related_zongzi_room: '关联综资机房', contract_end_date: '合同到期时间',
    overdue_days: '逾期时间(天)', progress: '截至5月25日进度', process_track: '流程追踪',
    renew_plan: '何时续签',
  },
  'elec-overdue': {
    account_no: '报账点编码', account_name: '报账点名称', related_room: '关联综资机房',
    pay_period: '合同规定的支付周期', pay_end_date: '缴费期终', due_pay_date: '到期付款日',
    overdue_days: '逾期时间(天)', overdue_amount: '逾期未付款', remove_date: '拆站时间',
    progress: '截至5月25日进度', is_owner_cause: '是否业主原因逾期未付款',
    overdue_reason: '逾期未付款具体原因', planned_pay_date: '计划付款时间',
  },
  'elec-renew': {
    account_no: '报账点编码', account_name: '报账点名称（三费系统）', related_room: '关联综资机房',
    pay_end_date: '缴费期终', contract_no: '合同编码', contract_end_date: '合同到期时间',
    overdue_days: '逾期时间(天)', remove_date: '拆站时间', progress: '截至5月25日进度',
    process_track: '流程追踪',
  },
}

function handleRowClick(row: any) {
  detailRow.value = row
  const labels = labelMap[props.taskType] || {}
  detailLabels.value = Object.keys(labels).map(k => [labels[k], row[k] ?? '-'])
  detailVisible.value = true
}
</script>

<template>
  <div>
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;flex-wrap:wrap;">
      <el-input v-model="keyword" placeholder="搜索..." clearable style="width:240px;" size="small" @keyup.enter="handleSearch" @clear="handleSearch" />
      <el-select v-model="progressFilter" placeholder="进度筛选" multiple collapse-tags clearable size="small" style="width:180px;" @change="handleProgressChange">
        <el-option label="(空白)" value="__empty__" />
        <el-option v-for="p in progressOptions" :key="p" :label="p" :value="p" />
      </el-select>
      <el-button type="primary" size="small" @click="handleSearch">搜索</el-button>
      <el-button v-if="selectedIds.length" type="danger" size="small" @click="handleBatchDelete">删除选中({{ selectedIds.length }})</el-button>
      <span style="font-weight:600;margin-left:auto;">共 {{ total }} 条</span>
    </div>

    <el-table :data="list" v-loading="loading" stripe border size="small" max-height="55vh"
      @row-click="handleRowClick" style="cursor:pointer;"
      @selection-change="handleSelectAll" ref="tableRef">
      <el-table-column type="selection" width="40" />
      <template v-if="taskType === 'rent-overdue'">
        <el-table-column prop="account_no" label="报账点编码" width="180" show-overflow-tooltip />
        <el-table-column prop="site_name" label="站点名称" min-width="150" show-overflow-tooltip />
        <el-table-column prop="related_room" label="关联综资机房" min-width="180" show-overflow-tooltip />
        <el-table-column prop="pay_period" label="支付周期" width="80" />
        <el-table-column prop="pay_end_date" label="缴费期终" width="100" />
        <el-table-column label="逾期时间" width="120"><template #default="{ row }">{{ formatOverdue(row.overdue_days) }}</template></el-table-column>
        <el-table-column prop="progress" label="进度" width="120" show-overflow-tooltip />
        <el-table-column prop="is_owner_cause" label="业主原因" width="80" />
        <el-table-column prop="planned_pay_date" label="计划付款时间" width="110" show-overflow-tooltip />
      </template>
      <template v-else-if="taskType === 'rent-renew'">
        <el-table-column prop="account_no" label="报账点编码" width="180" show-overflow-tooltip />
        <el-table-column prop="account_name" label="报账点名称" min-width="150" show-overflow-tooltip />
        <el-table-column prop="contract_no" label="合同编码" width="150" show-overflow-tooltip />
        <el-table-column prop="annual_rent" label="年租金" width="100" />
        <el-table-column prop="contract_end_date" label="合同到期" width="100" />
        <el-table-column label="逾期时间" width="120"><template #default="{ row }">{{ formatOverdue(row.overdue_days) }}</template></el-table-column>
        <el-table-column prop="progress" label="进度" width="120" show-overflow-tooltip />
        <el-table-column prop="process_track" label="流程追踪" min-width="150" show-overflow-tooltip />
      </template>
      <template v-else-if="taskType === 'elec-overdue'">
        <el-table-column prop="account_no" label="报账点编码" width="180" show-overflow-tooltip />
        <el-table-column prop="account_name" label="报账点名称" min-width="150" show-overflow-tooltip />
        <el-table-column prop="related_room" label="关联综资机房" min-width="180" show-overflow-tooltip />
        <el-table-column prop="pay_end_date" label="缴费期终" width="100" />
        <el-table-column prop="due_pay_date" label="到期付款日" width="100" />
        <el-table-column label="逾期时间" width="120"><template #default="{ row }">{{ formatOverdue(row.overdue_days) }}</template></el-table-column>
        <el-table-column prop="progress" label="进度" width="120" show-overflow-tooltip />
        <el-table-column prop="is_owner_cause" label="业主原因" width="80" />
        <el-table-column prop="planned_pay_date" label="计划付款时间" width="110" />
      </template>
      <template v-else-if="taskType === 'elec-renew'">
        <el-table-column prop="account_no" label="报账点编码" width="180" show-overflow-tooltip />
        <el-table-column prop="account_name" label="报账点名称" min-width="150" show-overflow-tooltip />
        <el-table-column prop="related_room" label="关联综资机房" min-width="180" show-overflow-tooltip />
        <el-table-column prop="contract_no" label="合同编码" width="150" show-overflow-tooltip />
        <el-table-column prop="contract_end_date" label="合同到期" width="100" />
        <el-table-column label="逾期时间" width="120"><template #default="{ row }">{{ formatOverdue(row.overdue_days) }}</template></el-table-column>
        <el-table-column prop="progress" label="进度" width="120" show-overflow-tooltip />
        <el-table-column prop="process_track" label="流程追踪" min-width="150" show-overflow-tooltip />
      </template>
    </el-table>

    <div style="margin-top:12px;display:flex;justify-content:flex-end;">
      <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total"
        :page-sizes="[10,20,50,100,500]" layout="total,sizes,prev,pager,next" small
        @current-change="handlePageChange" @size-change="handlePageSizeChange" />
    </div>

    <el-dialog v-model="detailVisible" title="详细信息" width="1050px" top="3vh">
      <el-descriptions v-if="detailRow" :column="2" border size="small">
        <el-descriptions-item v-for="[label, val] in detailLabels" :key="label" :label="label" :span="(val||'').length > 30 ? 2 : 1">
          {{ val }}
        </el-descriptions-item>
      </el-descriptions>
      <TaskProcess
        v-if="detailRow"
        :key="taskType + '-' + detailRow.id"
        :target-type="taskType"
        :target-id="detailRow.id"
        :task-progress="detailRow.process_track || detailRow.progress"
        :task-created-at="detailRow.created_at"
      />
      <template #footer><el-button @click="detailVisible = false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>
