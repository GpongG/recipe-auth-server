/**
 * 一日食微信小程序 - 认证桥接服务
 *
 * 负责将微信登录凭证(code)转换为 Supabase 认证令牌。
 *
 * 流程：
 * 1. 小程序端调用 wx.login() 获取临时 code
 * 2. 小程序将 code 发送到此服务的 POST /api/auth/wechat-login
 * 3. 本服务调用微信 jscode2session API 换取 openid
 * 4. 在 Supabase Auth 中查找或创建对应用户
 * 5. 返回 Supabase 会话令牌给小程序
 */

import express from 'express'
import cors from 'cors'
import { wechatLoginRouter } from './routes/auth'

const app = express()
const PORT = process.env.PORT || 3000

// 中间件
app.use(cors())
app.use(express.json())

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// 认证路由
app.use('/api/auth', wechatLoginRouter)

// 启动服务
app.listen(PORT, () => {
  console.log(`🍳 一日食 Auth Server 运行在 http://localhost:${PORT}`)
  console.log(`   POST /api/auth/wechat-login`)
  console.log(`   GET  /api/health`)
})
