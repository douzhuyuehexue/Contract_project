<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Delete, ZoomIn } from '@element-plus/icons-vue'
import { getPhotos, uploadPhotos, deletePhoto } from '@/api/photo'

const props = defineProps<{
  targetType: string
  targetId: number | null
}>()

const photos = ref<any[]>([])
const uploading = ref(false)
const previewVisible = ref(false)
const previewSrc = ref('')

async function fetchPhotos() {
  if (!props.targetId) { photos.value = []; return }
  try {
    const res = await getPhotos(props.targetType, props.targetId)
    photos.value = res.data
  } catch { /* handled */ }
}

watch(() => props.targetId, (val) => {
  if (val) fetchPhotos()
}, { immediate: true })

const beforeUpload = (file: File) => {
  if (!file.type.startsWith('image/')) {
    ElMessage.error('仅支持图片文件')
    return false
  }
  return true
}

async function handleUpload(options: { file: File }) {
  if (!props.targetId) {
    ElMessage.warning('请先保存后再上传照片')
    return
  }
  uploading.value = true
  try {
    await uploadPhotos(props.targetType, props.targetId, [options.file])
    ElMessage.success('照片上传成功')
    fetchPhotos()
  } catch { /* handled */ }
  finally { uploading.value = false }
}

async function handleDelete(id: number) {
  try {
    await deletePhoto(id)
    ElMessage.success('已删除')
    fetchPhotos()
  } catch { /* handled */ }
}

function handlePreview(src: string) {
  previewSrc.value = src
  previewVisible.value = true
}
</script>

<template>
  <div class="photo-album">
    <div class="album-header">
      <span class="album-title">相册 ({{ photos.length }})</span>
      <el-upload
        :before-upload="beforeUpload"
        :http-request="handleUpload"
        :show-file-list="false"
        accept="image/*"
        :disabled="uploading || !targetId"
      >
        <el-button type="primary" size="small" :icon="Plus" :loading="uploading" :disabled="!targetId">
          上传照片
        </el-button>
      </el-upload>
    </div>

    <div v-if="!targetId" class="album-tip">请先保存后再上传照片</div>

    <div v-else-if="photos.length === 0" class="album-empty">暂无照片</div>

    <div v-else class="album-grid">
      <div v-for="p in photos" :key="p.id" class="album-item">
        <img :src="p.file_path" :alt="p.file_name" @click="handlePreview(p.file_path)" />
        <div class="album-item-actions">
          <el-button :icon="ZoomIn" circle size="small" @click="handlePreview(p.file_path)" />
          <el-button :icon="Delete" circle size="small" type="danger" @click="handleDelete(p.id)" />
        </div>
      </div>
    </div>

    <!-- 预览弹窗 -->
    <el-dialog v-model="previewVisible" title="照片预览" width="80%" :close-on-click-modal="true">
      <div style="text-align:center;">
        <img :src="previewSrc" style="max-width:100%;max-height:70vh;" />
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.photo-album {
  margin-top: 8px;
}
.album-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.album-title {
  font-weight: 600;
  font-size: 14px;
}
.album-tip, .album-empty {
  color: #999;
  font-size: 13px;
  text-align: center;
  padding: 20px 0;
}
.album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 10px;
}
.album-item {
  position: relative;
  aspect-ratio: 1;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
  border: 1px solid #eee;
}
.album-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.album-item-actions {
  position: absolute;
  bottom: 4px;
  right: 4px;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.2s;
}
.album-item:hover .album-item-actions {
  opacity: 1;
}
</style>
