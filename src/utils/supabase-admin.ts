/**
 * Supabase Admin 客户端
 *
 * 使用 service_role 密钥创建客户端，拥有数据库完整访问权限。
 * 仅在认证桥接服务中使用，绝不能暴露给前端小程序。
 */

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error('缺少 Supabase 环境变量：SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY')
}

/**
 * Admin 客户端 — 拥有所有权限
 * 用于创建用户、管理会话等管理操作
 */
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

/**
 * 获取 Supabase JWT 密钥（用于验证令牌）
 */
export function getJwtSecret(): string {
  return process.env.SUPABASE_JWT_SECRET || ''
}

export default supabaseAdmin
