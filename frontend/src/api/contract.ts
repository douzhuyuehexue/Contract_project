import request from './request'

export interface ContractQuery {
  page?: number
  pageSize?: number
  keyword?: string
  type?: string
  contractStatus?: string
}

export function getContractList(params: ContractQuery) {
  return request.get('/contracts', { params })
}

export function getContractById(id: number) {
  return request.get(`/contracts/${id}`)
}

export function createContract(formData: FormData) {
  return request.post('/contracts', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export function updateContract(id: number, formData: FormData) {
  return request.put(`/contracts/${id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
}

export function deleteContract(id: number) {
  return request.delete(`/contracts/${id}`)
}

export function deleteContractFile(id: number) {
  return request.delete(`/contracts/${id}/contract`)
}

export function importContracts(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  return request.post('/contracts/import', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 })
}

export function getContractStats() {
  return request.get('/contracts/stats')
}
