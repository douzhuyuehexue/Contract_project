<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import request from '@/api/request'
import { doneRefreshKey } from '@/stores/eventBus'
import TaskProcess from '@/components/TaskProcess.vue'

const list = ref<any[]>([])
const loading = ref(false)

async function fetchList() {
  loading.value = true
  try {
    const res = await request.get('/tasks/done')
    list.value = (res as any).data || []
  } catch { /* handled */ } finally { loading.value = false }
}

const typeMap: Record<string, string> = {
  'rent-overdue': '租费逾期', 'rent-renew': '租费续签',
  'elec-overdue': '电费逾期', 'elec-renew': '电费续签',
}

const detailVisible = ref(false)
const detailRow = ref<any>(null)
const detailFields = ref<[string, string][]>([])

function handleDetail(row: any) {
  detailRow.value = row
  const skip = ['id', 'created_at', 'updated_at', 'name', 'target_type', 'done_at', 'last_opinion']
  detailFields.value = Object.entries(row).filter(([k]) => !skip.includes(k)).map(([k, v]) => {
    const labelMap: Record<string, string> = {
      site_name: '站点名称', site_attr: '站点属性', account_no: '报账点编码', account_name: '报账点名称',
      related_room: '关联综资机房', related_zongzi_room: '关联综资机房',
      pay_period: '支付周期', pay_end_date: '缴费期终', due_pay_date: '到期付款日',
      overdue_days: '逾期天数', overdue_amount: '逾期未付款', progress: '进度',
      contract_no: '合同编码', annual_rent: '年租金', contract_end_date: '合同到期',
      is_owner_cause: '业主原因', planned_pay_date: '计划付款时间', pay_plan_date: '何时付款',
      station_name: '站点名称', address: '地址', station_type: '基站类型',
      remove_date: '拆站时间', process_track: '流程追踪', overdue_reason: '逾期原因',
      renew_plan: '何时续签', handler: '当前处理人', receiver: '接收人',
      opinion: '处理意见', receive_time: '接收时间',
    }
    return [labelMap[k] || k, v == null ? '-' : String(v)]
  })
  detailVisible.value = true
}

onMounted(fetchList)
watch(doneRefreshKey, fetchList)
</script>

<template>
  <div>
    <h3 style="margin:0 0 12px;">已办清单 ({{ list.length }})</h3>
    <el-table v-if="list.length" :data="list" size="small" border max-height="60vh" @row-click="handleDetail" style="cursor:pointer;">
      <el-table-column prop="name" label="名称" min-width="180" show-overflow-tooltip />
      <el-table-column label="类型" width="100">
        <template #default="{ row }">{{ typeMap[row.target_type] || row.target_type }}</template>
      </el-table-column>
      <el-table-column prop="last_opinion" label="处理意见" width="150" show-overflow-tooltip />
      <el-table-column label="完成时间" width="120">
        <template #default="{ row }">{{ row.done_at?.slice(0,10) }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-else description="暂无已办任务" />

    <el-dialog v-model="detailVisible" title="已完成详情" width="1050px" top="3vh">
      <template v-if="detailRow">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item v-for="[k, v] in detailFields" :key="k" :label="k" :span="(v||'').length > 30 ? 2 : 1">
            {{ v }}
          </el-descriptions-item>
        </el-descriptions>
        <TaskProcess
          v-if="detailRow"
          :key="detailRow.target_type + '-' + detailRow.id"
          :target-type="detailRow.target_type"
          :target-id="detailRow.id"
          :task-progress="detailRow.process_track || detailRow.progress"
          :task-created-at="detailRow.created_at"
          :readonly="true"
        />
      </template>
      <template #footer><el-button @click="detailVisible = false">关闭</el-button></template>
    </el-dialog>
  </div>
</template>
