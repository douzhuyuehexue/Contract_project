import request from './request'

export interface StationForm {
  stationName: string
  longitude?: number
  latitude?: number
  attribute?: string
  address?: string
  poleType?: string
  roomType?: string
  thirdPartyFee?: number
  siteFee?: number
  towerFee?: number
  electricityPrice?: number
  powerSupplyType?: string
  stationType?: string
}

export interface StationQuery {
  keyword?: string
  stationType?: string
  page?: number
  pageSize?: number
}

export function getStationList(params?: StationQuery) {
  return request.get('/stations', { params })
}

export function getStationById(id: number) {
  return request.get(`/stations/${id}`)
}

export function createStation(formData: FormData) {
  return request.post('/stations', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export function updateStation(id: number, formData: FormData) {
  return request.put(`/stations/${id}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

export function deleteStation(id: number) {
  return request.delete(`/stations/${id}`)
}

export function deleteStationContract(id: number) {
  return request.delete(`/stations/${id}/contract`)
}

export function importStations(file: File) {
  const fd = new FormData()
  fd.append('file', file)
  return request.post('/stations/import', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
}
