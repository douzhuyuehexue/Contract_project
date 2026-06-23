<script setup lang="ts">
import { ref, reactive, watch, onMounted, onUnmounted, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createStation, updateStation, deleteStationContract } from '@/api/station'
import PhotoAlbum from '@/components/PhotoAlbum.vue'

const props = defineProps<{
  visible: boolean
  station: any | null
}>()

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'success': []
}>()

const formRef = ref()
const loading = ref(false)
const isEdit = ref(false)
const deletingContract = ref(false)
const fileList = ref<any[]>([])

const screenWidth = ref(window.innerWidth)
function onResize() { screenWidth.value = window.innerWidth }
onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))

const isFullscreen = computed(() => screenWidth.value < 600)
const dialogWidth = computed(() => screenWidth.value < 600 ? '100%' : '680px')

const form = reactive({
  stationName: '',
  longitude: null as number | null,
  latitude: null as number | null,
  attribute: '',
  address: '',
  poleType: '',
  roomType: '' as '' | 'RRU拉远' | '一体化机柜' | '简易机房' | '土建机房',
  thirdPartyFee: 0,
  siteFee: 0,
  towerFee: 0,
  electricityPrice: null as number | null,
  powerSupplyType: '' as '' | '转供电' | '直供电',
  stationType: '',
})

const rules = {
  stationName: [{ required: true, message: '请输入站名', trigger: 'blur' }],
}

watch(() => props.visible, (val) => {
  if (val) {
    if (props.station) {
      isEdit.value = true
      Object.assign(form, {
        stationName: props.station.station_name,
        longitude: props.station.longitude,
        latitude: props.station.latitude,
        attribute: props.station.attribute || '',
        address: props.station.address || '',
        poleType: props.station.pole_type || '',
        roomType: props.station.room_type || '',
        thirdPartyFee: props.station.third_party_fee || 0,
        siteFee: props.station.site_fee || 0,
        towerFee: props.station.tower_fee || 0,
        electricityPrice: props.station.electricity_price,
        powerSupplyType: props.station.power_supply_type || '',
        stationType: props.station.station_type || '',
      })
    } else {
      isEdit.value = false
      fileList.value = []
      Object.assign(form, {
        stationName: '', longitude: null, latitude: null,
        attribute: '', address: '', poleType: '',
        roomType: '', thirdPartyFee: 0, siteFee: 0, towerFee: 0,
        electricityPrice: null, powerSupplyType: '', stationType: '',
      })
    }
  }
})

const beforeUpload = (file: File) => {
  if (file.type !== 'application/pdf') {
    ElMessage.error('仅支持上传 PDF 文件')
    return false
  }
  return true
}

async function handleSubmit() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const fd = new FormData()
    fd.append('stationName', form.stationName)
    if (form.longitude != null) fd.append('longitude', String(form.longitude))
    if (form.latitude != null) fd.append('latitude', String(form.latitude))
    if (form.attribute) fd.append('attribute', form.attribute)
    if (form.address) fd.append('address', form.address)
    if (form.poleType) fd.append('poleType', form.poleType)
    if (form.roomType) fd.append('roomType', form.roomType)
    fd.append('thirdPartyFee', String(form.thirdPartyFee || 0))
    fd.append('siteFee', String(form.siteFee || 0))
    fd.append('towerFee', String(form.towerFee || 0))
    if (form.electricityPrice != null) fd.append('electricityPrice', String(form.electricityPrice))
    if (form.powerSupplyType) fd.append('powerSupplyType', form.powerSupplyType)
    if (form.stationType) fd.append('stationType', form.stationType)

    if (fileList.value.length > 0) {
      fd.append('contractFile', fileList.value[0].raw)
    }

    if (isEdit.value && props.station) {
      await updateStation(props.station.id, fd)
      ElMessage.success('基站更新成功')
    } else {
      await createStation(fd)
      ElMessage.success('基站创建成功')
    }
    emit('success')
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false
  }
}

async function handleDeleteContract() {
  if (!props.station?.id) return
  try {
    await ElMessageBox.confirm('确定要删除该合同文件吗？此操作不可恢复。', '确认删除', { type: 'warning' })
    await deleteStationContract(props.station.id)
    ElMessage.success('合同已删除')
    fileList.value = []
    emit('success')
  } catch { /* cancelled */ }
}

function openContractFile() {
  if (props.station?.contract_file) window.open(props.station.contract_file, '_blank')
}

function handleClose() {
  emit('update:visible', false)
}
</script>

<template>
  <el-dialog
    :model-value="visible"
    :title="isEdit ? '编辑基站' : '新增基站'"
    :width="dialogWidth"
    :close-on-click-modal="false"
    :fullscreen="isFullscreen"
    @update:model-value="handleClose"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="110px" size="default">
      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="站名" prop="stationName">
            <el-input v-model="form.stationName" placeholder="基站名称" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="基站类型">
            <el-input v-model="form.stationType" placeholder="如：宏站/室分/微站" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="8">
          <el-form-item label="经度">
            <el-input-number :controls="false" v-model="form.longitude" :precision="8" style="width: 100%;" placeholder="经度" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="纬度">
            <el-input-number :controls="false" v-model="form.latitude" :precision="8" style="width: 100%;" placeholder="纬度" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="属性">
            <el-input v-model="form.attribute" placeholder="属性" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="站点地址">
        <el-input v-model="form.address" placeholder="详细地址" />
      </el-form-item>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="杆体类型">
            <el-input v-model="form.poleType" placeholder="如：单管杆/景观杆" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="12">
          <el-form-item label="供电类型">
            <el-radio-group v-model="form.powerSupplyType">
              <el-radio value="转供电">转供电</el-radio>
              <el-radio value="直供电">直供电</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="12">
          <el-form-item label="用电单价">
            <el-input-number :controls="false" v-model="form.electricityPrice" :precision="4" :step="0.1" style="width: 100%;" placeholder="元/度" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :xs="24" :sm="8">
          <el-form-item label="第三方费用">
            <el-input-number :controls="false" v-model="form.thirdPartyFee" :min="0" :precision="2" style="width: 100%;" placeholder="元/年" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="场地费">
            <el-input-number :controls="false" v-model="form.siteFee" :min="0" :precision="2" style="width: 100%;" placeholder="元/年" />
          </el-form-item>
        </el-col>
        <el-col :xs="24" :sm="8">
          <el-form-item label="铁塔服务费">
            <el-input-number :controls="false" v-model="form.towerFee" :min="0" :precision="2" style="width: 100%;" placeholder="元/年" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="合同文件 (PDF)">
        <div class="contract-row">
          <el-upload
            v-model:file-list="fileList"
            :before-upload="beforeUpload"
            :limit="1"
            accept=".pdf"
            :auto-upload="false"
            drag
          >
            <el-icon class="el-icon--upload"><Plus /></el-icon>
            <div class="el-upload__text">拖拽或 <em>点击上传</em> PDF 合同</div>
          </el-upload>
          <el-button
            v-if="isEdit && props.station?.contract_file"
            type="primary" link
            @click="openContractFile"
            class="contract-name"
          >
            📄 {{ props.station.contract_file_name || '查看合同' }}
          </el-button>
          <el-button
            v-if="isEdit && props.station?.contract_file"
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
    <PhotoAlbum target-type="station" :target-id="props.station?.id ?? null" />

    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="loading" @click="handleSubmit">
        {{ isEdit ? '保存修改' : '创建基站' }}
      </el-button>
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
