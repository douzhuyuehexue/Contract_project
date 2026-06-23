import request from './request'

export function getTaskList(taskType: string, params?: { page?: number; pageSize?: number; keyword?: string; progress?: string }) {
  return request.get('/tasks/data', { params: { taskType, ...params } })
}

export function importTasks(taskType: string, file: File) {
  const fd = new FormData()
  fd.append('taskType', taskType)
  fd.append('file', file)
  return request.post('/tasks/import', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 })
}

export function batchDeleteTasks(taskType: string, ids: number[]) {
  return request.post('/tasks/batch-delete', { taskType, ids })
}

export function importAllTasks(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  return request.post('/tasks/import-all', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 })
}
