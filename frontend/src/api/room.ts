import request from './request'

export interface RoomQuery {
  keyword?: string
  region?: string
  leaseStartFrom?: string
  leaseStartTo?: string
  leaseEndFrom?: string
  leaseEndTo?: string
  page?: number
  pageSize?: number
}

export function getRoomList(params?: RoomQuery) {
  return request.get('/rooms', { params })
}

export function getRoomById(id: number) {
  return request.get(`/rooms/${id}`)
}

export function createRoom(formData: FormData) {
  return request.post('/rooms', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export function updateRoom(id: number, formData: FormData) {
  return request.put(`/rooms/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export function deleteRoom(id: number) {
  return request.delete(`/rooms/${id}`)
}

export function deleteRoomContract(id: number) {
  return request.delete(`/rooms/${id}/contract`)
}

export function importRooms(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  return request.post('/rooms/import', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}
