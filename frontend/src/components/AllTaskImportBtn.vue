<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Upload } from '@element-plus/icons-vue'
import { importAllTasks } from '@/api/task'

const visible = ref(false)
const file = ref<File | null>(null)
const loading = ref(false)
const result = ref<any>(null)

function handleChange(f: any) { file.value = f.raw || f; result.value = null }

async function handleImport() {
  if (!file.value) { ElMessage.warning('请选择文件'); return }
  loading.value = true
  try {
    const res = await importAllTasks(file.value)
    result.value = res.data
    ElMessage.success((res as any).message)
  } catch { /* handled */ } finally { loading.value = false }
}
</script>

<template>
  <el-button type="primary" size="small" :icon="Upload" @click="visible = true; file = null; result = null">导入任务 xlsx</el-button>
  <el-dialog v-model="visible" title="一键导入任务数据" width="450px">
    <el-upload :auto-upload="false" :limit="1" accept=".xlsx,.xls" drag :on-change="handleChange">
      <el-icon><Upload /></el-icon><div class="el-upload__text">选择 4.xlsx 文件</div>
    </el-upload>
    <div v-if="result" style="margin-top:12px;">
      <p style="font-size:13px;">租费逾期: {{ result['rent-overdue'] || 0 }} 条</p>
      <p style="font-size:13px;">租费续签: {{ result['rent-renew'] || 0 }} 条</p>
      <p style="font-size:13px;">电费逾期: {{ result['elec-overdue'] || 0 }} 条</p>
      <p style="font-size:13px;">电费续签: {{ result['elec-renew'] || 0 }} 条</p>
    </div>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="loading" @click="handleImport">开始导入</el-button>
    </template>
  </el-dialog>
</template>
