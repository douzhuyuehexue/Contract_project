import request from './request'

export function getPhotos(target_type: string, target_id: number) {
  return request.get('/photos', { params: { target_type, target_id } })
}

export function uploadPhotos(target_type: string, target_id: number, files: File[]) {
  const fd = new FormData()
  fd.append('target_type', target_type)
  fd.append('target_id', String(target_id))
  files.forEach(f => fd.append('photos', f))
  return request.post('/photos', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}

export function deletePhoto(id: number) {
  return request.delete(`/photos/${id}`)
}

