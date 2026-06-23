<script setup lang="ts">
import { ref, onMounted, reactive } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh, Plus, Upload, Delete } from '@element-plus/icons-vue'
import { getContractList, deleteContract, deleteContractFile, importContracts, createContract, updateContract } from '@/api/contract'
import { clearContracts } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import request from '@/api/request'

const authStore = useAuthStore()
const loading = ref(false)
const list = ref<any[]>([])
const total = ref(0)
const keyword = ref('')
const page = ref(1)
const pageSize = ref(20)

const detailVisible = ref(false)
const detailRow = ref<any>(null)
const detailFile = ref<File | null>(null)
const detailSaving = ref(false)
const linkQuery = ref('')
const linkTarget = ref<any>(null)
const linkDone = ref(false)
const linkedItems = ref<any[]>([])

async function searchLinks(q: string, cb: Function) {
  if (!q) { cb([]); return }
  try {
    const res = await request.get('/contracts/links/search', { params: { q } })
    const labelMap: any = { station: '基站', room: '机房' }
    cb(((res as any).data || []).map((u: any) => ({ value: `${labelMap[u.link_type]}:${u.name}`, ...u })))
  } catch { cb([]) }
}

function handleLinkSelect(item: any) { linkTarget.value = item; linkQuery.value = `${item.link_type === 'station' ? '基站' : '机房'}：${item.name}` }
async function handleAddLink() {
  if (!linkTarget.value || !detailRow.value) return
  try {
    await request.post('/contracts/links', { contract_id: detailRow.value.id, link_type: linkTarget.value.link_type, link_id: linkTarget.value.id })
    ElMessage.success('已关联')
    linkDone.value = true
    await fetchLinks()
  } catch { /* handled */ }
}
function handleRemoveLinkTarget() {
  if (linkTarget.value) {
    // 找到对应的 linkedItem
    const item = linkedItems.value.find((l: any) => l.link_id === linkTarget.value.link_id && l.link_type === linkTarget.value.link_type)
    if (item) {
      handleRemoveLink(item.id)
    }
    linkTarget.value = null
    linkDone.value = false
  }
}

async function handleRemoveLink(linkId: number) {
  try {
    await request.delete(`/contracts/links/${linkId}`)
    ElMessage.success('已取消关联')
    await fetchLinks()
  } catch { /* handled */ }
}

const linkDetailVisible = ref(false)
const linkDetailData = ref<any>(null)

async function openLinkedDetail() {
  if (!linkTarget.value) return
  try {
    let res: any
    if (linkTarget.value.link_type === 'station') {
      res = await request.get(`/stations/${linkTarget.value.link_id}`)
    } else {
      res = await request.get(`/rooms/${linkTarget.value.link_id}`)
    }
    linkDetailData.value = (res as any).data
    linkDetailVisible.value = true
  } catch { /* handled */ }
}

async function fetchLinks() {
  if (!detailRow.value) return
  try {
    const res = await request.get('/contracts/links', { params: { contract_id: detailRow.value.id } })
    linkedItems.value = (res as any).data || []
    if (linkedItems.value.length && !linkDone.value) {
      const l = linkedItems.value[0]
      linkTarget.value = { link_type: l.link_type, name: l.name, link_id: l.link_id, id: l.link_id }
      linkDone.value = true
    }
  } catch { linkedItems.value = [] }
}

async function handleDetailUpload() {
  if (!detailFile.value || !detailRow.value) return
  const fd = new FormData()
  fd.append('contractFile', detailFile.value)
  try {
    await updateContract(detailRow.value.id, fd)
    ElMessage.success('上传成功')
    detailRow.value._uploading = false
    detailRow.value.contract_file = true
    fetchList()
  } catch { /* handled */ } finally { detailSaving.value = false }
}

const formVisible = ref(false)
const editing = ref<any>(null)
const formLoading = ref(false)
const fileList = ref<any[]>([])
const deletingContract = ref(false)
const form = reactive({
  contractName: '', contractNo: '', type: '', siteAttribution: '', siteType: '', siteName: '',
  accountNo: '', address: '', price: null as any, supplier: '', contactPerson: '', contactPhone: '',
  contractStart: '', contractEnd: '', region: '', newOwner: '', contractStatus: '',
  siteSurvey: '', siteSituation: '', payStart: '', payEnd: '', payPeriod: '', isOverdue: '',
  payStatus: '',
})

const importVisible = ref(false)
const importFile = ref<File | null>(null)
const importLoading = ref(false)
const importResult = ref<any>(null)
const monthsArr = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月']
const clearing = ref(false)
const selectedIds = ref<any[]>([])

const tableRef = ref()
function handleSelectionChange(rows: any[]) { selectedIds.value = rows }
function handleRowClick(row: any) { tableRef.value?.toggleRowSelection(row) }
function rowClassName({ row }: any) { return selectedIds.value.includes(row) ? 'selected-row' : '' }

async function handleEditSelected() {
  if (selectedIds.value.length === 1) { handleEdit(selectedIds.value[0]); return }
  ElMessage.warning('请选择一条合同进行编辑')
}

async function handleDeleteSelected() {
  if (!selectedIds.value.length) { ElMessage.warning('请先选择合同'); return }
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedIds.value.length} 条合同？`, '确认删除', { type: 'warning' })
    for (const row of selectedIds.value) { await deleteContract(row.id) }
    ElMessage.success(`已删除 ${selectedIds.value.length} 条`)
    selectedIds.value = []
    fetchList()
  } catch { /* cancelled */ }
}
const payMonths = reactive(monthsArr.reduce((o, m) => ({ ...o, [m]: false }), {} as Record<string, boolean>))
const payDialogVisible = ref(false)

function openPayDialog() {
  for (const m of monthsArr)payMonths[m] = false
  if (form.payStatus) {
    const obj = typeof form.payStatus === 'string' ? JSON.parse(form.payStatus) : form.payStatus
    for (const m of monthsArr){ if (obj[m]) payMonths[m] = true }
  }
  payDialogVisible.value = true
}

function confirmPayMonths() {
  const obj: Record<string, string> = {}
  for (const m of monthsArr){ if (payMonths[m]) obj[m] = '已完成' }
  ;(form as any).payStatus = JSON.stringify(obj)
  payDialogVisible.value = false
}

async function fetchList() {
  loading.value = true
  try {
    const res = await getContractList({ keyword: keyword.value || undefined, page: page.value, pageSize: pageSize.value })
    list.value = (res as any).data.list
    total.value = (res as any).data.total
  } catch { /* handled */ } finally { loading.value = false }
}
function handleSearch() { page.value = 1; fetchList() }
function handleReset() { keyword.value = ''; page.value = 1; fetchList() }
function handlePageChange(p: number) { page.value = p; fetchList() }
function handlePageSizeChange(s: number) { pageSize.value = s; page.value = 1; fetchList() }
function openPdf(path: string) { window.open(path, '_blank') }
function handleDetail(row: any) { detailRow.value = row; detailVisible.value = true; linkQuery.value = ''; linkTarget.value = null; linkDone.value = false; fetchLinks() }

function handleCreate() {
  editing.value = null; fileList.value = []
  Object.assign(form, { contractName:'',contractNo:'',type:'',siteAttribution:'',siteType:'',siteName:'',accountNo:'',address:'',price:null,supplier:'',contactPerson:'',contactPhone:'',contractStart:'',contractEnd:'',region:'',newOwner:'',contractStatus:'',siteSurvey:'',siteSituation:'',payStart:'',payEnd:'',payPeriod:'',isOverdue:'',payStatus:'' })
  formVisible.value = true
}

function handleEdit(row: any) {
  editing.value = row
  fileList.value = row.contract_file ? [{ name: row.contract_file_name || '合同.pdf', url: row.contract_file }] : []
  Object.assign(form, {
    contractName: row.contract_name||'', contractNo: row.contract_no||'', type: row.type||'',
    siteAttribution: row.site_attribution||'', siteType: row.site_type||'', siteName: row.site_name||'',
    accountNo: row.account_no||'', address: row.address||'', price: row.price,
    supplier: row.supplier||'', contactPerson: row.contact_person||'', contactPhone: row.contact_phone||'',
    contractStart: row.contract_start||'', contractEnd: row.contract_end||'',
    region: row.region||'', newOwner: row.new_owner||'', contractStatus: row.contract_status||'',
    siteSurvey: row.site_survey||'', siteSituation: row.site_situation||'',
    payStart: row.pay_start||'', payEnd: row.pay_end||'', payPeriod: row.pay_period||'', isOverdue: row.is_overdue||'',
    payStatus: row.pay_status||'',
  })
  formVisible.value = true
}

async function handleFormSubmit() {
  formLoading.value = true
  try {
    const fd = new FormData()
    const fields: [string, any][] = [
      ['contractName', form.contractName], ['contractNo', form.contractNo], ['type', form.type],
      ['siteAttribution', form.siteAttribution], ['siteType', form.siteType], ['siteName', form.siteName],
      ['accountNo', form.accountNo], ['address', form.address], ['price', form.price],
      ['supplier', form.supplier], ['contactPerson', form.contactPerson], ['contactPhone', form.contactPhone],
      ['contractStart', form.contractStart], ['contractEnd', form.contractEnd],
      ['region', form.region], ['newOwner', form.newOwner], ['contractStatus', form.contractStatus],
      ['siteSurvey', form.siteSurvey], ['siteSituation', form.siteSituation],
      ['payStart', form.payStart], ['payEnd', form.payEnd], ['payPeriod', form.payPeriod], ['isOverdue', form.isOverdue],
      ['payStatus', form.payStatus],
    ]
    for (const [k, v] of fields) { fd.append(k, v != null ? String(v) : '') }
    if (fileList.value.length > 0) fd.append('contractFile', fileList.value[0].raw)
    if (editing.value) {
      await updateContract(editing.value.id, fd)
      ElMessage.success('更新成功')
    } else {
      await createContract(fd)
      ElMessage.success('创建成功')
    }
    formVisible.value = false
    fetchList()
  } catch { /* handled */ } finally { formLoading.value = false }
}

async function handleDelete(row: any) {
  try {
    await ElMessageBox.confirm(`确定删除「${row.contract_name || row.contract_no}」？`, '确认删除', { type: 'warning' })
    await deleteContract(row.id)
    ElMessage.success('已删除')
    fetchList()
  } catch { /* cancelled */ }
}

async function handleDeleteContract(row: any) {
  try {
    await ElMessageBox.confirm('确定删除合同文件？', '确认删除', { type: 'warning' })
    await deleteContractFile(row.id)
    ElMessage.success('合同文件已删除')
    if (detailRow.value) detailRow.value = { ...detailRow.value, contract_file: null, contract_file_name: null }
    if (editing.value) { editing.value.contract_file = null; editing.value.contract_file_name = null; fileList.value = [] }
    fetchList()
  } catch { /* cancelled */ }
}

function handleImportOpen() { importFile.value = null; importResult.value = null; importVisible.value = true }
function handleFileChange(file: any) { importFile.value = file.raw || file }
async function handleImportSubmit() {
  if (!importFile.value) { ElMessage.warning('请选择文件'); return }
  importLoading.value = true
  try {
    const res = await importContracts(importFile.value)
    importResult.value = res.data
    ElMessage.success((res as any).message)
    fetchList()
  } catch { /* handled */ } finally { importLoading.value = false }
}

async function handleClearAll() {
  try {
    await ElMessageBox.confirm('确定清空所有合同数据？此操作不可恢复。', '⚠️ 危险操作', { type: 'warning' })
    clearing.value = true
    await clearContracts()
    ElMessage.success('合同数据已清空')
    fetchList()
  } catch { /* cancelled */ } finally { clearing.value = false }
}

onMounted(fetchList)


function fmtJson(obj: any) {
  if (!obj) return '-'
  if (typeof obj === 'string') obj = JSON.parse(obj)
  return monthsArr.filter(m => obj[m]).map(m => `${m}:${obj[m]}`).join('，') || '-'
}

// 支付情况：只显示最晚已完成月份
function fmtPayStatus(obj: any) {
  if (!obj) return '-'
  if (typeof obj === 'string') obj = JSON.parse(obj)
  let last = ''
  for (const m of monthsArr){
    if (obj[m]) last = m
  }
  return last ? `${last}已支付` : '-'
}
</script>

<template>
  <div class="contract-page">
    <el-card class="search-card">
      <div class="search-controls">
        <el-input v-model="keyword" placeholder="搜索合同名称/编号/站点" clearable class="search-input" @keyup.enter="handleSearch">
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <div class="search-btns">
          <el-button @click="handleSearch"><el-icon><Search /></el-icon><span class="btn-text">搜索</span></el-button>
          <el-button @click="handleReset"><el-icon><Refresh /></el-icon><span class="btn-text">重置</span></el-button>
        </div>
      </div>
    </el-card>

    <el-card class="table-card">
      <div class="toolbar">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="toolbar-title">合同清单（{{ total }} 条）</span>
          <el-button v-if="selectedIds.length === 1" size="small" @click="handleEditSelected">编辑</el-button>
          <el-button v-if="selectedIds.length" size="small" class="hover-red" @click="handleDeleteSelected">删除选中({{ selectedIds.length }})</el-button>
        </div>
        <div class="toolbar-actions">
          <el-button v-if="authStore.isAdmin()" :icon="Upload" size="small" @click="handleImportOpen"><span class="btn-text">导入 xlsx</span></el-button>
          <el-button v-if="authStore.isAdmin()" type="danger" :icon="Delete" size="small" :loading="clearing" @click="handleClearAll"><span class="btn-text">清空合同</span></el-button>
          <el-button :icon="Plus" size="small" @click="handleCreate"><span class="btn-text">新增合同</span></el-button>
        </div>
      </div>

      <div class="table-body">
        <el-table :data="list" v-loading="loading" border ref="tableRef"
          @row-click="handleRowClick" @row-dblclick="handleDetail"
          @selection-change="handleSelectionChange" :row-class-name="rowClassName"
          highlight-current-row>
          <el-table-column type="selection" width="40" />
          <el-table-column resizable prop="contract_no" label="合同编号" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="contract_name" label="合同名称" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="type" label="类型" width="80" show-overflow-tooltip />
          <el-table-column resizable prop="site_name" label="站点名称" min-width="150" max-width="250" show-overflow-tooltip />
          <el-table-column resizable prop="contract_end" label="合同期终" width="110" show-overflow-tooltip />
          <el-table-column resizable prop="contract_status" label="合同状态" width="90" show-overflow-tooltip />
        </el-table>
      </div>

      <div class="pagination-wrapper">
        <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total"
          :page-sizes="[10,20,50,100,500]" layout="total,sizes,prev,pager,next" small
          @current-change="handlePageChange" @size-change="handlePageSizeChange" />
      </div>
    </el-card>

    <!-- 详情弹窗 -->
    <el-dialog v-model="detailVisible" title="合同详细信息" width="800px">
      <template v-if="detailRow">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="合同名称" :span="2">{{ detailRow.contract_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同编号">{{ detailRow.contract_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{ detailRow.type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点归属">{{ detailRow.site_attribution || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点类型">{{ detailRow.site_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点名称">{{ detailRow.site_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="报账点编号">{{ detailRow.account_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="地址" :span="3">{{ detailRow.address || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同期始">{{ detailRow.contract_start || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同期终">{{ detailRow.contract_end || '-' }}</el-descriptions-item>
          <el-descriptions-item label="价格">{{ detailRow.price ? '¥' + Number(detailRow.price).toLocaleString() : '-' }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ detailRow.supplier || '-' }}</el-descriptions-item>
          <el-descriptions-item label="联系人">{{ detailRow.contact_person || '-' }}</el-descriptions-item>
          <el-descriptions-item label="联系方式">{{ detailRow.contact_phone || '-' }}</el-descriptions-item>
          <el-descriptions-item label="区域">{{ detailRow.region || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同状态">{{ detailRow.contract_status || '-' }}</el-descriptions-item>
          <el-descriptions-item label="负责人">{{ detailRow.new_owner || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点摸底" :span="3">{{ detailRow.site_survey || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点情况" :span="3">{{ detailRow.site_situation || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同签订情况" :span="3">{{ fmtJson(detailRow.sign_status) }}</el-descriptions-item>
          <el-descriptions-item label="缴费期始">{{ detailRow.pay_start || '-' }}</el-descriptions-item>
          <el-descriptions-item label="缴费期终">{{ detailRow.pay_end || '-' }}</el-descriptions-item>
          <el-descriptions-item label="缴费周期">{{ detailRow.pay_period || '-' }}</el-descriptions-item>
          <el-descriptions-item label="是否逾期支付">{{ detailRow.is_overdue || '-' }}</el-descriptions-item>
          <el-descriptions-item label="支付情况" :span="2">{{ fmtPayStatus(detailRow.pay_status) }}</el-descriptions-item>
          <el-descriptions-item label="合同文件" :span="3">
            <template v-if="detailRow.contract_file">
              <el-button type="primary" link @click="openPdf(detailRow.contract_file)">📄 {{ detailRow.contract_file_name || '查看' }}</el-button>
              <el-button plain size="small" class="hover-red" @click="handleDeleteContract(detailRow)">删除</el-button>
            </template>
            <span v-else style="color:#ccc;">未上传</span>
            <el-upload
              :auto-upload="false" :limit="1" accept=".pdf" drag
              :on-change="(f:any)=>{ detailFile = f.raw; handleDetailUpload(); }"
              :show-file-list="false"
              style="margin-top:8px;"
            >
              <el-icon><Plus /></el-icon>
              <div class="el-upload__text">拖拽或点击上传 PDF</div>
            </el-upload>
          </el-descriptions-item>
        </el-descriptions>

        <el-divider />
        <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
          <span style="font-weight:600;">关联基站/机房：</span>
          <template v-if="!linkDone">
            <el-autocomplete
              v-model="linkQuery" :fetch-suggestions="searchLinks" placeholder="搜索站名或资产名称"
              style="width:300px;" size="small" :debounce="300" @select="handleLinkSelect"
              popper-append-to-body :popper-options="{ placement: 'bottom-start' }"
            />
            <el-button size="small" :disabled="!linkTarget" @click="handleAddLink">关联</el-button>
          </template>
          <template v-else>
            <el-button type="primary" link @click="openLinkedDetail">
              {{ linkTarget.link_type === 'station' ? '基站' : '机房' }}：{{ linkTarget.name }}
            </el-button>
            <el-button size="small" class="hover-red" @click="handleRemoveLinkTarget">取消关联</el-button>
          </template>
        </div>
      </template>
      <template #footer><el-button @click="detailVisible = false">关闭</el-button></template>
    </el-dialog>

    <!-- 编辑弹窗 -->
    <el-dialog v-model="formVisible" :title="editing ? '编辑合同' : '新增合同'" width="750px" :close-on-click-modal="false">
      <el-form :model="form" label-width="90px" size="default">
        <el-row :gutter="12">
          <el-col :xs="24" :sm="12"><el-form-item label="合同名称"><el-input v-model="form.contractName" /></el-form-item></el-col>
          <el-col :xs="24" :sm="12"><el-form-item label="合同编号"><el-input v-model="form.contractNo" /></el-form-item></el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="8"><el-form-item label="类型"><el-input v-model="form.type" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="站点归属"><el-input v-model="form.siteAttribution" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="站点类型"><el-input v-model="form.siteType" /></el-form-item></el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="12"><el-form-item label="站点名称"><el-input v-model="form.siteName" /></el-form-item></el-col>
          <el-col :xs="24" :sm="12"><el-form-item label="报账点编号"><el-input v-model="form.accountNo" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="地址"><el-input v-model="form.address" /></el-form-item>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="8"><el-form-item label="价格"><el-input-number v-model="form.price" :controls="false" :precision="2" style="width:100%;" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="供应商"><el-input v-model="form.supplier" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="合同状态"><el-input v-model="form.contractStatus" /></el-form-item></el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="8"><el-form-item label="联系人"><el-input v-model="form.contactPerson" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="联系方式"><el-input v-model="form.contactPhone" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="区域"><el-input v-model="form.region" /></el-form-item></el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="8"><el-form-item label="合同期始"><el-date-picker v-model="form.contractStart" type="date" value-format="YYYY-MM-DD" style="width:100%;" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="合同期终"><el-date-picker v-model="form.contractEnd" type="date" value-format="YYYY-MM-DD" style="width:100%;" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="负责人"><el-input v-model="form.newOwner" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="站点摸底"><el-input v-model="form.siteSurvey" type="textarea" :rows="2" /></el-form-item>
        <el-form-item label="站点情况"><el-input v-model="form.siteSituation" type="textarea" :rows="2" /></el-form-item>
        <el-row :gutter="12">
          <el-col :xs="24" :sm="8"><el-form-item label="缴费期始"><el-date-picker v-model="form.payStart" type="date" value-format="YYYY-MM-DD" style="width:100%;" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="缴费期终"><el-date-picker v-model="form.payEnd" type="date" value-format="YYYY-MM-DD" style="width:100%;" /></el-form-item></el-col>
          <el-col :xs="24" :sm="8"><el-form-item label="缴费周期"><el-input v-model="form.payPeriod" /></el-form-item></el-col>
        </el-row>
        <el-form-item label="逾期支付"><el-input v-model="form.isOverdue" /></el-form-item>
        <el-form-item label="支付情况">
          <el-button @click="openPayDialog">{{ fmtPayStatus(form.payStatus) === '-' ? '选择已完成月份' : fmtPayStatus(form.payStatus) }}</el-button>
        </el-form-item>
        <el-form-item label="合同文件">
          <div class="contract-row">
            <el-upload v-model:file-list="fileList" :limit="1" accept=".pdf" :auto-upload="false" drag style="flex:1;">
              <el-icon><Plus /></el-icon><div class="el-upload__text">上传 PDF</div>
            </el-upload>
            <el-button
              v-if="editing?.contract_file"
              plain size="small"
              class="hover-red contract-delete"
              @click="handleDeleteContract(editing)"
            >
              删除合同
            </el-button>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" :loading="formLoading" @click="handleFormSubmit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 支付月份弹窗 -->
    <el-dialog v-model="payDialogVisible" title="选择已完成支付月份" width="500px">
      <div style="display:flex;flex-wrap:wrap;gap:12px;">
        <el-checkbox v-for="m in monthsArr" :key="m" v-model="payMonths[m]">{{ m }}</el-checkbox>
      </div>
      <template #footer>
        <el-button @click="payDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmPayMonths">确认</el-button>
      </template>
    </el-dialog>

    <!-- 关联详情弹窗 -->
    <el-dialog v-model="linkDetailVisible" :title="linkDetailData?.station_name ? '基站详情' : '机房详情'" width="750px">
      <template v-if="linkDetailData">
        <el-descriptions :column="2" border size="small" v-if="linkDetailData.station_name">
          <el-descriptions-item label="站名" :span="2"><strong>{{ linkDetailData.station_name }}</strong></el-descriptions-item>
          <el-descriptions-item label="经度">{{ linkDetailData.longitude ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="纬度">{{ linkDetailData.latitude ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="属性">{{ linkDetailData.attribute || '-' }}</el-descriptions-item>
          <el-descriptions-item label="基站类型">{{ linkDetailData.station_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="站点地址" :span="2">{{ linkDetailData.address || '-' }}</el-descriptions-item>
          <el-descriptions-item label="杆体类型">{{ linkDetailData.pole_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="供电类型">{{ linkDetailData.power_supply_type || '-' }}</el-descriptions-item>
          <el-descriptions-item label="用电单价">{{ linkDetailData.electricity_price ? '¥' + linkDetailData.electricity_price : '-' }}</el-descriptions-item>
          <el-descriptions-item label="第三方费用">¥{{ Number(linkDetailData.third_party_fee || 0).toLocaleString() }} /年</el-descriptions-item>
          <el-descriptions-item label="场地费">¥{{ Number(linkDetailData.site_fee || 0).toLocaleString() }} /年</el-descriptions-item>
          <el-descriptions-item label="铁塔服务费">¥{{ Number(linkDetailData.tower_fee || 0).toLocaleString() }} /年</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ linkDetailData.creator_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ linkDetailData.updated_at || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同文件" :span="2">
            <template v-if="linkDetailData.contract_file">
              <el-button type="primary" link @click="openPdf(linkDetailData.contract_file)">📄 {{ linkDetailData.contract_file_name || '查看合同 PDF' }}</el-button>
            </template>
            <span v-else>未上传</span>
          </el-descriptions-item>
        </el-descriptions>
        <el-descriptions :column="2" border size="small" v-else>
          <el-descriptions-item label="资产名称" :span="2"><strong>{{ linkDetailData.asset_name }}</strong></el-descriptions-item>
          <el-descriptions-item label="区域">{{ linkDetailData.region || '-' }}</el-descriptions-item>
          <el-descriptions-item label="类项目节名">{{ linkDetailData.project_node || '-' }}</el-descriptions-item>
          <el-descriptions-item label="资产编号">{{ linkDetailData.asset_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁资产标签号">{{ linkDetailData.lease_tag_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁开始日">{{ linkDetailData.lease_start_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁到期日">{{ linkDetailData.lease_end_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="实物自盘结果">{{ linkDetailData.self_check_result || '-' }}</el-descriptions-item>
          <el-descriptions-item label="资产状态">{{ linkDetailData.asset_status || '-' }}</el-descriptions-item>
          <el-descriptions-item label="复盘结果">{{ linkDetailData.review_result || '-' }}</el-descriptions-item>
          <el-descriptions-item label="部门代码">{{ linkDetailData.dept_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="部门名称">{{ linkDetailData.dept_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="责任人">{{ linkDetailData.responsible_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="责任人工号">{{ linkDetailData.responsible_code || '-' }}</el-descriptions-item>
          <el-descriptions-item label="租赁合同号">{{ linkDetailData.lease_contract_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="备注">{{ linkDetailData.remark || '-' }}</el-descriptions-item>
          <el-descriptions-item label="合同文件" :span="2">
            <template v-if="linkDetailData.contract_file">
              <el-button type="primary" link @click="openPdf(linkDetailData.contract_file)">📄 {{ linkDetailData.contract_file_name || '查看合同 PDF' }}</el-button>
            </template>
            <span v-else>未上传</span>
          </el-descriptions-item>
        </el-descriptions>
      </template>
      <template #footer><el-button @click="linkDetailVisible = false">关闭</el-button></template>
    </el-dialog>

    <!-- 导入弹窗 -->
    <el-dialog v-model="importVisible" title="导入合同 (xlsx)" width="500px">
      <el-upload :auto-upload="false" :limit="1" accept=".xlsx,.xls" drag :on-change="handleFileChange">
        <el-icon><Upload /></el-icon><div class="el-upload__text">拖拽或点击上传</div>
      </el-upload>
      <div v-if="importResult" style="margin-top:16px;">
        <el-alert :title="'成功 '+importResult.successCount+' 条，跳过 '+importResult.skipCount+' 条'" :type="importResult.skipCount > 0 ? 'warning' : 'success'" :closable="false" show-icon />
        <div v-if="importResult.skipped?.length" style="margin-top:8px;max-height:200px;overflow:auto;">
          <p style="font-size:12px;color:#999;margin-bottom:4px;">跳过的合同：</p>
          <p v-for="(n,i) in importResult.skipped" :key="i" style="font-size:12px;color:#e6a23c;margin:2px 0;">{{ n }}</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="importVisible = false">关闭</el-button>
        <el-button type="primary" :loading="importLoading" @click="handleImportSubmit">开始导入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.contract-page { display:flex; flex-direction:column; height:100%; min-height:0; }
.search-card { flex-shrink:0; margin-bottom:12px; }
.search-controls { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
.search-input { flex:1 1 200px; min-width:180px; max-width:400px; }
.search-btns { display:flex; gap:8px; flex-shrink:0; }
.table-card { flex:1; display:flex; flex-direction:column; min-height:0; overflow:hidden; }
.table-card>:deep(.el-card__body) { flex:1; display:flex; flex-direction:column; min-height:0; overflow:hidden; }
.toolbar { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-shrink:0; }
.toolbar-title { font-size:15px; font-weight:600; color:#333; }
.toolbar-actions { display:flex; gap:8px; }
.table-body { flex:1; min-height:0; overflow:auto; }
.pagination-wrapper { margin-top:12px; display:flex; justify-content:flex-end; flex-shrink:0; }
.btn-text { display:inline; }
.contract-row { display:flex; align-items:center; gap:12px; }
.contract-delete { flex-shrink:0; margin-left:auto; }
:deep(.el-checkbox__input.is-checked .el-checkbox__inner) { background-color: #d0d0d0 !important; border-color: #999 !important; }
:deep(.el-checkbox__input.is-checked .el-checkbox__inner::after) { border-color: #333 !important; }
:deep(.selected-row) { background-color: #e8e8e8 !important; }
.hover-red:hover { color: #f56c6c !important; border-color: #f56c6c !important; }
@media (max-width:767px) {
  .search-controls { flex-direction:column; align-items:stretch; }
  .search-input { max-width:100%; }
  .search-btns { width:100%; }
  .search-btns .el-button { flex:1; }
}
</style>
