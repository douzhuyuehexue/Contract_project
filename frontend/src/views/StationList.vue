<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh, Plus, Upload } from '@element-plus/icons-vue'
import { getStationList, deleteStation, importStations } from '@/api/station'
import StationFormDialog from '@/components/StationFormDialog.vue'
import PhotoAlbum from '@/components/PhotoAlbum.vue'

const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const keyword = ref('')
const stationType = ref('')
const page = ref(1)
const pageSize = ref(20)

const formDialogVisible = ref(false)
const editingStation = ref<any>(null)
const detailVisible = ref(false)
const detailStation = ref<any>(null)

async function fetchList() {
  loading.value = true
  try {
    const res = await getStationList({
      keyword: keyword.value || undefined,
      stationType: stationType.value || undefined,
      page: page.value,
      pageSize: pageSize.value,
    })
    list.value = res.data.list
    total.value = res.data.total
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchList()
}

function handleReset() {
  keyword.value = ''
  stationType.value = ''
  page.value = 1
  fetchList()
}

function handlePageChange(p: number) {
  page.value = p
  fetchList()
}

function handlePageSizeChange(s: number) {
  pageSize.value = s
  page.value = 1
  fetchList()
}

function handleCreate() {
  editingStation.value = null
  formDialogVisible.value = true
}

function handleEdit(row: any) {
  editingStation.value = { ...row }
  formDialogVisible.value = true
}

function handleDetail(row: any) {
  detailStation.value = row
  detailVisible.value = true
}

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(
      `确定要删除基站「${row.station_name}」吗？`,
      '删除确认',
      { type: 'warning' }
    )
    await deleteStation(row.id)
    ElMessage.success('删除成功')
    fetchList()
  } catch {
    // cancelled
  }
}

function handleFormSuccess() {
  formDialogVisible.value = false
  fetchList()
}

// ---------- 导入 ----------
const importVisible = ref(false)
const importFile = ref<File | null>(null)
const importLoading = ref(false)
const importResult = ref<any>(null)

function handleImportOpen() {
  importFile.value = null
  importResult.value = null
  importVisible.value = true
}

function handleFileChange(file: any) {
  importFile.value = file.raw || file
}

async function handleImportSubmit() {
  if (!importFile.value) {
    ElMessage.warning('请选择 xlsx 文件')
    return
  }
  importLoading.value = true
  try {
    const res = await importStations(importFile.value)
    importResult.value = res.data
    ElMessage.success((res as any).message)
    fetchList()
  } catch {
    // handled by interceptor
  } finally {
    importLoading.value = false
  }
}

function openPdf(path: string) {
  window.open(path, '_blank')
}

onMounted(fetchList)

</script>

<template>
  <div class="station-page">
    <!-- 搜索栏 -->
    <el-card class="search-card">
      <div class="search-controls">
        <el-input
          v-model="keyword"
          placeholder="搜索站名或地址"
          clearable
          class="search-input"
          @keyup.enter="handleSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <span class="filter-label">基站类型</span>
        <el-select v-model="stationType" placeholder="全部" clearable style="width:110px;" @change="handleSearch">
          <el-option label="宏站" value="宏站" />
          <el-option label="室分" value="室分" />
          <el-option label="微站" value="微站" />
        </el-select>
        <div class="search-btns">
          <el-button type="primary" @click="handleSearch">
            <el-icon class="btn-icon"><Search /></el-icon>
            <span class="btn-text">搜索</span>
          </el-button>
          <el-button @click="handleReset">
            <el-icon class="btn-icon"><Refresh /></el-icon>
            <span class="btn-text">重置</span>
          </el-button>
        </div>
      </div>
    </el-card>

    <!-- 基站列表 -->
    <el-card class="table-card">
      <div class="toolbar">
        <span class="toolbar-title">基站清单（{{ list.length }} 个）</span>
        <div class="toolbar-actions">
          <el-button :icon="Upload" size="small" @click="handleImportOpen">
            <span class="btn-text">导入 xlsx</span>
          </el-button>
          <el-button type="primary" :icon="Plus" size="small" @click="handleCreate">
            <span class="btn-text">新增基站</span>
          </el-button>
        </div>
      </div>

      <div class="table-body">
        <el-table :data="list" v-loading="loading" stripe border @row-click="handleDetail" style="cursor: pointer;">
          <el-table-column resizable prop="station_name" label="站名" min-width="150" max-width="250" show-overflow-tooltip>
            <template #default="{ row }">
              <el-button type="primary" link>{{ row.station_name }}</el-button>
            </template>
          </el-table-column>
          <el-table-column resizable prop="address" label="站点地址" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="station_type" label="基站类型" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable label="合同文件" min-width="150" max-width="250" show-overflow-tooltip>
            <template #default="{ row }">
              <el-button
                v-if="row.contract_file"
                type="primary" link size="small"
                @click.stop="openPdf(row.contract_file)"
              >
                {{ row.contract_file_name || '📄 查看' }}
              </el-button>
              <span v-else style="color:#ccc;">-</span>
            </template>
          </el-table-column>
          <el-table-column resizable label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button type="primary" link size="small" @click.stop="handleDetail(row)">
                详情
              </el-button>
              <el-button type="primary" link size="small" @click.stop="handleEdit(row)">
                编辑
              </el-button>
              <el-button type="danger" link size="small" @click.stop="handleDelete(row)">
                删除
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100, 500]"
          layout="total, sizes, prev, pager, next, jumper"
          small
          @current-change="handlePageChange"
          @size-change="handlePageSizeChange"
        />
      </div>
    </el-card>

    <!-- 详情弹窗 -->
    <el-dialog v-model="detailVisible" title="基站详细信息" width="700px" :close-on-click-modal="true">
      <template v-if="detailStation">
        <el-descriptions :column="2" border size="default">
          <el-descriptions-item label="站名" :span="2">
            <strong>{{ detailStation.station_name }}</strong>
          </el-descriptions-item>
          <el-descriptions-item label="经度">{{ detailStation.longitude ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="纬度">{{ detailStation.latitude ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="属性">{{ detailStation.attribute || '-' }}</el-descriptions-item>
          <el-descriptions-item label="基站类型">{{ detailStation.station_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点地址" :span="2">{{ detailStation.address || '-' }}</el-descriptions-item>
          <el-descriptions-item label="杆体类型">{{ detailStation.pole_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="供电类型">{{ detailStation.power_supply_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="用电单价">{{ detailStation.electricity_price ? `¥${detailStation.electricity_price}` : '-' }}</el-descriptions-item>
          <el-descriptions-item label="第三方费用">
            ¥{{ Number(detailStation.third_party_fee || 0).toLocaleString() }} /年
          </el-descriptions-item>
          <el-descriptions-item label="场地费">
            ¥{{ Number(detailStation.site_fee || 0).toLocaleString() }} /年
          </el-descriptions-item>
          <el-descriptions-item label="铁塔服务费">
            ¥{{ Number(detailStation.tower_fee || 0).toLocaleString() }} /年
          </el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detailStation.creator_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ detailStation.updated_at || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同文件" :span="2">
            <template v-if="detailStation.contract_file">
              <el-button
                type="primary" link
                @click="openPdf(detailStation.contract_file)"
              >
                📄 {{ detailStation.contract_file_name || '查看合同 PDF' }}
              </el-button>
            </template>
            <span v-else>未上传</span>
          </el-descriptions-item>
        </el-descriptions>

        <el-divider />
        <PhotoAlbum target-type="station" :target-id="detailStation?.id ?? null" />
      </template>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 导入弹窗 -->
    <el-dialog v-model="importVisible" title="导入基站清单 (xlsx)" width="500px" :close-on-click-modal="false">
      <el-upload
        :before-upload="(f: File) => { handleFileChange({ raw: f }); return false; }"
        :limit="1"
        accept=".xlsx,.xls"
        :auto-upload="false"
        drag
        :on-change="handleFileChange"
      >
        <el-icon class="el-icon--upload"><Upload /></el-icon>
        <div class="el-upload__text">拖拽或 <em>点击上传</em> xlsx 文件</div>
        <template #tip>
          <div class="el-upload__tip">第一行为表头，从第二行开始导入。站名为空的行自动跳过。</div>
        </template>
      </el-upload>

      <div v-if="importResult" class="import-result">
        <el-alert
          :title="`成功导入 ${importResult.successCount} 条，跳过 ${importResult.skipCount} 条，失败 ${importResult.errorCount} 条`"
          :type="importResult.errorCount > 0 ? 'warning' : 'success'"
          :closable="false"
          show-icon
        />
        <div v-if="importResult.errors?.length" style="margin-top: 12px; max-height: 200px; overflow: auto;">
          <p v-for="(err, i) in importResult.errors" :key="i" style="font-size: 12px; color: #f56c6c; margin: 2px 0;">
            {{ err }}
          </p>
        </div>
      </div>

      <template #footer>
        <el-button @click="importVisible = false">关闭</el-button>
        <el-button type="primary" :loading="importLoading" @click="handleImportSubmit">
          开始导入
        </el-button>
      </template>
    </el-dialog>

    <!-- 表单弹窗 -->
    <StationFormDialog
      v-model:visible="formDialogVisible"
      :station="editingStation"
      @success="handleFormSuccess"
    />
  </div>
</template>

<style scoped>
.station-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.search-card {
  flex-shrink: 0;
  margin-bottom: 12px;
}

.search-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.search-input {
  flex: 1 1 200px;
  min-width: 180px;
  max-width: 400px;
}
.filter-label {
  font-size: 13px;
  color: #666;
  white-space: nowrap;
}

.search-btns {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.table-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.table-card > :deep(.el-card__body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.toolbar-actions {
  display: flex;
  gap: 8px;
}

.import-result {
  margin-top: 16px;
}

.toolbar-title {
  font-size: 15px;
  font-weight: 600;
  color: #333;
}

.table-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.btn-text {
  display: inline;
}

/* ========== 移动端 ========== */
@media (max-width: 767px) {
  .search-controls {
    flex-direction: column;
    align-items: stretch;
  }
  .search-input {
    max-width: 100%;
  }
  .search-btns {
    width: 100%;
  }
  .search-btns .el-button {
    flex: 1;
  }
}
</style>
