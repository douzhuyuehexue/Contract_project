import request from './request'

export function clearAllData() {
  return request.delete('/admin/clear-data')
}

export function clearContracts() {
  return request.delete('/admin/clear-contracts')
}

export function clearTasks() {
  return request.delete('/admin/clear-tasks')
}

export function clearRooms() {
  return request.delete('/admin/clear-rooms')
}
