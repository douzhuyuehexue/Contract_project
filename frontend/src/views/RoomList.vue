<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh, Plus, Upload, Delete } from '@element-plus/icons-vue'
import { getRoomList, deleteRoom, importRooms } from '@/api/room'
import { clearRooms } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import RoomFormDialog from '@/components/RoomFormDialog.vue'
import PhotoAlbum from '@/components/PhotoAlbum.vue'

const loading = ref(false)
const list = ref<any[]>([])
const authStore = useAuthStore()
const total = ref(0)
const keyword = ref('')
const leaseStartFrom = ref('')
const leaseStartTo = ref('')
const leaseEndFrom = ref('')
const leaseEndTo = ref('')
const page = ref(1)
const pageSize = ref(20)

const formDialogVisible = ref(false)
const editingRoom = ref<any>(null)
const detailVisible = ref(false)
const detailRoom = ref<any>(null)

async function fetchList() {
  loading.value = true
  try {
    const res = await getRoomList({
      keyword: keyword.value || undefined,
      leaseStartFrom: leaseStartFrom.value || undefined,
      leaseStartTo: leaseStartTo.value || undefined,
      leaseEndFrom: leaseEndFrom.value || undefined,
      leaseEndTo: leaseEndTo.value || undefined,
      page: page.value, pageSize: pageSize.value,
    })
    list.value = res.data.list
    total.value = res.data.total
  } catch { /* handled */ }
  finally { loading.value = false }
}

function handleSearch() { page.value = 1; fetchList() }

// 日期筛选：必须起止都选或都清空才触发搜索
let dateTimer: ReturnType<typeof setTimeout> | null = null
function handleDateChange() {
  if (dateTimer) clearTimeout(dateTimer)
  dateTimer = setTimeout(() => {
    const startPair = (leaseStartFrom.value && leaseStartTo.value) || (!leaseStartFrom.value && !leaseStartTo.value)
    const endPair = (leaseEndFrom.value && leaseEndTo.value) || (!leaseEndFrom.value && !leaseEndTo.value)
    if (startPair && endPair) handleSearch()
  }, 300)
}
function handleReset() { keyword.value = ''; leaseStartFrom.value = ''; leaseStartTo.value = ''; leaseEndFrom.value = ''; leaseEndTo.value = ''; page.value = 1; fetchList() }
function handlePageChange(p: number) { page.value = p; fetchList() }
function handlePageSizeChange(s: number) { pageSize.value = s; page.value = 1; fetchList() }

function handleCreate() { editingRoom.value = null; formDialogVisible.value = true }
function handleEdit(row: any) { editingRoom.value = { ...row }; formDialogVisible.value = true }
function handleDetail(row: any) { detailRoom.value = row; detailVisible.value = true }

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`确定要删除「${row.asset_name}」吗？`, '删除确认', { type: 'warning' })
    await deleteRoom(row.id)
    ElMessage.success('删除成功')
    fetchList()
  } catch { /* cancelled */ }
}

function handleFormSuccess() { formDialogVisible.value = false; fetchList() }

async function handleClearAll() {
  try {
    await ElMessageBox.confirm('确定清空所有机房数据？此操作不可恢复。', '警告', { type: 'warning' })
    await clearRooms()
    ElMessage.success('机房数据已清空')
    fetchList()
  } catch { /* cancelled */ }
}

// ---------- 导入 ----------
const importVisible = ref(false)
const importFile = ref<File | null>(null)
const importLoading = ref(false)
const importResult = ref<any>(null)

function handleImportOpen() { importFile.value = null; importResult.value = null; importVisible.value = true }
function handleFileChange(file: any) { importFile.value = file.raw || file }

async function handleImportSubmit() {
  if (!importFile.value) { ElMessage.warning('请选择 xlsx 文件'); return }
  importLoading.value = true
  try {
    const res = await importRooms(importFile.value)
    importResult.value = res.data
    ElMessage.success((res as any).message)
    fetchList()
  } catch { /* handled */ }
  finally { importLoading.value = false }
}

function openPdf(path: string) {
  window.open(path, '_blank')
}

onMounted(fetchList)
</script>

<template>
  <div class="room-page">
    <!-- 搜索栏 -->
    <el-card class="search-card">
      <div class="search-controls">
        <el-input v-model="keyword" placeholder="搜索资产编号/标签号" clearable class="search-input" @keyup.enter="handleSearch">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <span class="filter-label">租赁开始</span>
        <el-date-picker v-model="leaseStartFrom" type="date" placeholder="起" value-format="YYYY-MM-DD" style="width:130px;" @change="handleDateChange" />
        <span style="color:#999;">-</span>
        <el-date-picker v-model="leaseStartTo" type="date" placeholder="止" value-format="YYYY-MM-DD" style="width:130px;" @change="handleDateChange" />
        <span class="filter-label">租赁到期</span>
        <el-date-picker v-model="leaseEndFrom" type="date" placeholder="起" value-format="YYYY-MM-DD" style="width:130px;" @change="handleDateChange" />
        <span style="color:#999;">-</span>
        <el-date-picker v-model="leaseEndTo" type="date" placeholder="止" value-format="YYYY-MM-DD" style="width:130px;" @change="handleDateChange" />
        <div class="search-btns">
          <el-button type="primary" @click="handleSearch"><el-icon><Search /></el-icon><span class="btn-text">搜索</span></el-button>
          <el-button @click="handleReset"><el-icon><Refresh /></el-icon><span class="btn-text">重置</span></el-button>
        </div>
      </div>
    </el-card>

    <!-- 列表 -->
    <el-card class="table-card">
      <div class="toolbar">
        <span class="toolbar-title">机房清单（{{ total }} 条）</span>
        <div class="toolbar-actions">
          <el-button :icon="Upload" size="small" @click="handleImportOpen"><span class="btn-text">导入 xlsx</span></el-button>
          <el-button v-if="authStore.isAdmin()" type="danger" :icon="Delete" size="small" @click="handleClearAll">清空机房</el-button>
          <el-button type="primary" :icon="Plus" size="small" @click="handleCreate"><span class="btn-text">新增机房</span></el-button>
        </div>
      </div>

      <div class="table-body">
        <el-table :data="list" v-loading="loading" stripe border @row-click="handleDetail" style="cursor: pointer;">
          <el-table-column resizable prop="asset_name" label="资产名称" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="asset_code" label="资产编号" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="lease_tag_no" label="租赁资产标签号" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable label="租赁到期日" min-width="150" max-width="250" show-overflow-tooltip>
            <template #default="{ row }">{{ row.lease_end_date ? row.lease_end_date.slice(0, 10) : '-' }}</template>
          </el-table-column>
          <el-table-column resizable label="合同文件" min-width="150" max-width="250" show-overflow-tooltip>
            <template #default="{ row }">
              <el-button
                v-if="row.contract_file"
                type="primary" link size="small"
                @click.stop="openPdf(row.contract_file)"
              >
                {{ row.contract_file_name || '📄 查看' }}
              </el-button>
              <span v-else style="color: #ccc;">-</span>
            </template>
          </el-table-column>
          <el-table-column resizable label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link size="small" @click.stop="handleDetail(row)">详情</el-button>
              <el-button type="primary" link size="small" @click.stop="handleEdit(row)">编辑</el-button>
              <el-button type="danger" link size="small" @click.stop="handleDelete(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="page" v-model:page-size="pageSize" :total="total"
          :page-sizes="[10, 20, 50, 100, 500]" layout="total, sizes, prev, pager, next, jumper" small
          @current-change="handlePageChange" @size-change="handlePageSizeChange"
        />
      </div>
    </el-card>

    <!-- 详情弹窗 -->
    <el-dialog v-model="detailVisible" title="机房详细信息" width="720px">
      <template v-if="detailRoom">
        <el-descriptions :column="2" border size="default">
          <el-descriptions-item label="资产名称" :span="2"><strong>{{ detailRoom.asset_name }}</strong></el-descriptions-item>
          <el-descriptions-item label="区域">{{ detailRoom.region || '-' }}</el-descriptions-item>
          <el-descriptions-item label="类项目节名">{{ detailRoom.project_node || '-' }}</el-descriptions-item>
          <el-descriptions-item label="资产编号">{{ detailRoom.asset_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁资产标签号">{{ detailRoom.lease_tag_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁开始日">{{ detailRoom.lease_start_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁到期日">{{ detailRoom.lease_end_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="实物自盘结果">
            <el-tag :type="detailRoom.self_check_result === '相符' ? 'success' : 'danger'" size="small">{{ detailRoom.self_check_result || '-' }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="资产状态">{{ detailRoom.asset_status || '-' }}</el-descriptions-item>
          <el-descriptions-item label="复盘结果">
            <el-tag :type="detailRoom.review_result === '相符' ? 'success' : 'danger'" size="small">{{ detailRoom.review_result || '-' }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="部门代码">{{ detailRoom.dept_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="部门名称">{{ detailRoom.dept_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="责任人">{{ detailRoom.responsible_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="责任人工号">{{ detailRoom.responsible_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁合同号">{{ detailRoom.lease_contract_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="备注">{{ detailRoom.remark || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同文件" :span="2">
            <template v-if="detailRoom.contract_file">
              <el-button type="primary" link @click="openPdf(detailRoom.contract_file)">
                📄 {{ detailRoom.contract_file_name || '查看合同 PDF' }}
              </el-button>
            </template>
            <span v-else>未上传</span>
          </el-descriptions-item>
        </el-descriptions>

        <el-divider />
        <PhotoAlbum target-type="room" :target-id="detailRoom?.id ?? null" />
      </template>
      <template #footer><el-button @click="detailVisible = false">关闭</el-button></template>
    </el-dialog>

    <!-- 导入弹窗 -->
    <el-dialog v-model="importVisible" title="导入机房清单 (xlsx)" width="500px">
      <el-upload :auto-upload="false" :limit="1" accept=".xlsx,.xls" drag :on-change="handleFileChange">
        <el-icon class="el-icon--upload"><Upload /></el-icon>
        <div class="el-upload__text">拖拽或 <em>点击上传</em> xlsx 文件</div>
      </el-upload>
      <div v-if="importResult" style="margin-top:16px;">
        <el-alert
          :title="`成功导入 ${importResult.successCount} 条，跳过 ${importResult.skipCount} 条，失败 ${importResult.errorCount} 条`"
          :type="importResult.errorCount > 0 ? 'warning' : 'success'" :closable="false" show-icon
        />
        <div v-if="importResult.errors?.length" style="margin-top:8px;max-height:200px;overflow:auto;">
          <p v-for="(err,i) in importResult.errors" :key="i" style="font-size:12px;color:#f56c6c;margin:2px 0;">{{ err }}</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="importVisible = false">关闭</el-button>
        <el-button type="primary" :loading="importLoading" @click="handleImportSubmit">开始导入</el-button>
      </template>
    </el-dialog>

    <RoomFormDialog v-model:visible="formDialogVisible" :room="editingRoom" @success="handleFormSuccess" />
  </div>
</template>

<style scoped>
.room-page { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.search-card { flex-shrink: 0; margin-bottom: 12px; }
.search-controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.search-input { flex: 1 1 200px; min-width: 180px; max-width: 400px; }
.filter-label { font-size: 13px; color: #666; white-space: nowrap; }
.search-btns { display: flex; gap: 8px; flex-shrink: 0; }
.table-card { flex: 1; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.table-card > :deep(.el-card__body) { flex: 1; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px; flex-shrink: 0; }
.toolbar-title { font-size: 15px; font-weight: 600; color: #333; }
.toolbar-actions { display: flex; gap: 8px; }
.table-body { flex: 1; min-height: 0; overflow: auto; }
.pagination-wrapper { margin-top: 12px; display: flex; justify-content: flex-end; flex-shrink: 0; }
.btn-text { display: inline; }
@media (max-width: 767px) {
  .search-controls { flex-direction: column; align-items: stretch; }
  .search-input { max-width: 100%; }
  .search-btns { width: 100%; }
  .search-btns .el-button { flex: 1; }
}
</style>
