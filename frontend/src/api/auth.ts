import request from './request'

export interface LoginParams {
  username: string
  password: string
}

export interface UserInfo {
  id: number
  username: string
  realName: string
  email: string
  role: string
}

export function login(params: LoginParams) {
  return request.post('/login', params)
}

export function getUserInfo() {
  return request.get('/user/info')
}

export interface RegisterParams {
  username: string
  password: string
  realName: string
  email?: string
  phone?: string
}

export function register(params: RegisterParams) {
  return request.post('/register', params)
}

export function changePassword(data: { oldPassword: string; newPassword: string }) {
  return request.put('/user/password', data)
}
