<script setup lang="ts">
import { ref, reactive, watch, onMounted, onUnmounted, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { createRoom, updateRoom, deleteRoomContract } from '@/api/room'
import PhotoAlbum from '@/components/PhotoAlbum.vue'

const props = defineProps<{ visible: boolean; room: any | null }>()
const emit = defineEmits<{ 'update:visible': [v: boolean]; 'success': [] }>()

const formRef = ref()
const loading = ref(false)
const isEdit = ref(false)
const deletingContract = ref(false)
const fileList = ref<any[]>([])

const sw = ref(window.innerWidth)
onMounted(() => window.addEventListener('resize', () => sw.value = window.innerWidth))
onUnmounted(() => window.removeEventListener('resize', () => {}))

const isFullscreen = computed(() => sw.value < 600)
const dialogWidth = computed(() => sw.value < 600 ? '100%' : '700px')

const form = reactive({
  assetName: '', region: '', projectNode: '', assetCode: '', leaseTagNo: '',
  leaseStartDate: '', leaseEndDate: '', selfCheckResult: '' as '' | '相符' | '不相符',
  assetStatus: '', reviewResult: '' as '' | '相符' | '不相符',
  deptCode: '', deptName: '', responsibleName: '', responsibleCode: '',
  leaseContractNo: '', remark: '',
})

const rules = {
  assetName: [{ required: true, message: '请输入资产名称', trigger: 'blur' }],
}

watch(() => props.visible, (val) => {
  if (val) {
    if (props.room) {
      isEdit.value = true
      const r = props.room
      Object.assign(form, {
        assetName: r.asset_name || '', region: r.region || '', projectNode: r.project_node || '',
        assetCode: r.asset_code || '', leaseTagNo: r.lease_tag_no || '',
        leaseStartDate: fmtDate(r.lease_start_date), leaseEndDate: fmtDate(r.lease_end_date),
        selfCheckResult: r.self_check_result || '', assetStatus: r.asset_status || '',
        reviewResult: r.review_result || '', deptCode: r.dept_code || '', deptName: r.dept_name || '',
        responsibleName: r.responsible_name || '', responsibleCode: r.responsible_code || '',
        leaseContractNo: r.lease_contract_no || '', remark: r.remark || '',
      })
    } else {
      isEdit.value = false
      fileList.value = []
      Object.assign(form, {
        assetName: '', region: '', projectNode: '', assetCode: '', leaseTagNo: '',
        leaseStartDate: '', leaseEndDate: '', selfCheckResult: '', assetStatus: '',
        reviewResult: '', deptCode: '', deptName: '', responsibleName: '', responsibleCode: '',
        leaseContractNo: '', remark: '',
      })
    }
  }
})

// 确保日期为 YYYY-MM-DD 字符串
function fmtDate(v: any): string {
  if (!v) return ''
  if (typeof v === 'string') return v.slice(0, 10)
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v).slice(0, 10)
}

const beforeUpload = (f: File) => {
  if (f.type !== 'application/pdf') { ElMessage.error('仅支持上传 PDF 文件'); return false }
  return true
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    const fd = new FormData()
    const fields: [string, any][] = [
      ['assetName', form.assetName], ['region', form.region], ['projectNode', form.projectNode],
      ['assetCode', form.assetCode], ['leaseTagNo', form.leaseTagNo],
      ['leaseStartDate', form.leaseStartDate], ['leaseEndDate', form.leaseEndDate],
      ['selfCheckResult', form.selfCheckResult], ['assetStatus', form.assetStatus],
      ['reviewResult', form.reviewResult], ['deptCode', form.deptCode],
      ['deptName', form.deptName], ['responsibleName', form.responsibleName],
      ['responsibleCode', form.responsibleCode], ['leaseContractNo', form.leaseContractNo],
      ['remark', form.remark],
    ]
    for (const [k, v] of fields) { fd.append(k, v != null ? String(v) : '') }
    if (fileList.value.length > 0) fd.append('contractFile', fileList.value[0].raw)

    if (isEdit.value && props.room) {
      await updateRoom(props.room.id, fd)
      ElMessage.success('机房更新成功')
    } else {
      await createRoom(fd)
      ElMessage.success('机房创建成功')
    }
    emit('success')
  } catch { /* handled */ }
  finally { loading.value = false }
}

async function handleDeleteContract() {
  if (!props.room?.id) return
  try {
    await ElMessageBox.confirm('确定要删除该合同文件吗？此操作不可恢复。', '确认删除', { type: 'warning' })
    await deleteRoomContract(props.room.id)
    ElMessage.success('合同已删除')
    fileList.value = []
    emit('success')
  } catch { /* cancelled */ }
}

function openContractFile() {
  if (props.room?.contract_file) window.open(props.room.contract_file, '_blank')
}

function handleClose() { emit('update:visible', false) }
</script>

<template>
  <el-dialog :model-value="visible" :title="isEdit ? '编辑机房' : '新增机房'" :width="dialogWidth" :close-on-click-modal="false" :fullscreen="isFullscreen" @update:model-value="handleClose">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" size="default">
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="资产名称" prop="assetName">
            <el-input v-model="form.assetName" placeholder="资产名称" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="区域">
            <el-input v-model="form.region" placeholder="区域" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="类项目节名">
        <el-input v-model="form.projectNode" placeholder="类项目节名" />
      </el-form-item>
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="资产编号">
            <el-input v-model="form.assetCode" placeholder="资产编号" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="租赁资产标签号">
            <el-input v-model="form.leaseTagNo" placeholder="租赁资产标签号" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="租赁开始日">
            <el-date-picker v-model="form.leaseStartDate" type="date" placeholder="选择日期" style="width:100%;" value-format="YYYY-MM-DD" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="租赁到期日">
            <el-date-picker v-model="form.leaseEndDate" type="date" placeholder="选择日期" style="width:100%;" value-format="YYYY-MM-DD" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :xs="24" :sm="8">
          <el-form-item label="自盘结果">
            <el-select v-model="form.selfCheckResult" placeholder="选择" style="width:100%;" clearable>
              <el-option label="相符" value="相符" /><el-option label="不相符" value="不相符" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="资产状态">
            <el-input v-model="form.assetStatus" placeholder="在用/非在用" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="复盘结果">
            <el-select v-model="form.reviewResult" placeholder="选择" style="width:100%;" clearable>
              <el-option label="相符" value="相符" /><el-option label="不相符" value="不相符" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :xs="24" :sm="8">
          <el-form-item label="部门代码"><el-input v-model="form.deptCode" placeholder="部门代码" /></el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="部门名称"><el-input v-model="form.deptName" placeholder="部门名称" /></el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="责任人工号"><el-input v-model="form.responsibleCode" placeholder="责任人工号" /></el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="责任人姓名"><el-input v-model="form.responsibleName" placeholder="责任人姓名" /></el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="租赁合同号"><el-input v-model="form.leaseContractNo" placeholder="租赁合同号" /></el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="备注">
        <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注" />
      </el-form-item>
      <el-form-item label="合同文件 (PDF)">
        <div class="contract-row">
          <el-upload v-model:file-list="fileList" :before-upload="beforeUpload" :limit="1" accept=".pdf" :auto-upload="false" drag>
            <el-icon><Plus /></el-icon>
            <div class="el-upload__text">拖拽或 <em>点击上传</em> PDF 合同</div>
          </el-upload>
          <el-button
            v-if="isEdit && props.room?.contract_file"
            type="primary" link
            @click="openContractFile"
            class="contract-name"
          >
            📄 {{ props.room.contract_file_name || '查看合同' }}
          </el-button>
          <el-button
            v-if="isEdit && props.room?.contract_file"
            type="danger" plain size="small"
            :loading="deletingContract"
            @click="handleDeleteContract"
            class="contract-delete"
          >
            删除合同
          </el-button>
        </div>
      </el-form-item>
    </el-form>

    <!-- 相册 -->
    <el-divider />
    <PhotoAlbum target-type="room" :target-id="props.room?.id ?? null" />

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="loading" @click="handleSubmit">{{ isEdit ? '保存修改' : '创建机房' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.contract-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.contract-name {
  flex-shrink: 0;
}
.contract-delete {
  flex-shrink: 0;
  margin-left: auto;
}
</style>
