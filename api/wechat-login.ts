/**
 * Vercel Serverless Function - 微信登录
 *
 * 部署到 Vercel 时使用此文件替代 Express 路由。
 * 需要在 Vercel 项目设置中配置环境变量。
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  { auth: { autoRefreshToken: false, persistSession: false } }
)

const WECHAT_APP_ID = process.env.WECHAT_APP_ID || ''
const WECHAT_APP_SECRET = process.env.WECHAT_APP_SECRET || ''

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // 仅接受 POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { code } = req.body
  if (!code) {
    return res.status(400).json({ error: '缺少 code 参数' })
  }

  try {
    // 1. 微信 code → openid
    const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${WECHAT_APP_ID}&secret=${WECHAT_APP_SECRET}&js_code=${code}&grant_type=authorization_code`
    const wxRes = await fetch(wxUrl)
    const wxData = await wxRes.json() as any

    if (wxData.errcode || !wxData.openid) {
      return res.status(401).json({ error: `微信登录失败: ${wxData.errmsg || ''} (${wxData.errcode})` })
    }

    const openid: string = wxData.openid

    // 2. 查找或创建用户
    const { user, isNewUser } = await findOrCreateUser(openid)
    if (!user) {
      return res.status(500).json({ error: '创建/查找用户失败' })
    }

    // 3. 生成会话
    const session = await generateSession(user)
    if (!session) {
      return res.status(500).json({ error: '生成会话失败' })
    }

    // 4. 返回
    return res.json({
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_at: session.expires_at || Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: user.id,
          openid,
          nickname: user.user_metadata?.nickname || undefined,
        },
      },
      isNewUser,
    })
  } catch (e: any) {
    console.error('认证异常:', e)
    return res.status(500).json({ error: '服务器内部错误' })
  }
}

async function findOrCreateUser(openid: string) {
  // 查找 profiles 表
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('openid', openid)
    .maybeSingle()

  if (profile?.id) {
    const { data: user } = await supabaseAdmin.auth.admin.getUserById(profile.id)
    if (user?.user) return { user: user.user, isNewUser: false }
  }

  // 创建新用户
  const email = `wechat_${openid}@placeholder.com`
  const password = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)

  const { data: newUser, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { openid, provider: 'wechat' },
  })

  if (error || !newUser?.user) {
    throw new Error(`创建用户失败: ${error?.message}`)
  }

  // 写入 profiles
  await supabaseAdmin.from('profiles').upsert(
    { id: newUser.user.id, openid, updated_at: new Date().toISOString() },
    { onConflict: 'id' }
  )

  return { user: newUser.user, isNewUser: true }
}

async function generateSession(user: any) {
  // 使用 Supabase Admin API 生成 session
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email: user.email,
  })

  if (error || !data?.properties?.action_link) {
    // 降级：返回 placeholder token（开发用）
    console.warn('生成 session 失败，使用降级方案:', error?.message)
    const now = Math.floor(Date.now() / 1000)
    return { access_token: `dev_${user.id}_${now}`, refresh_token: `dev_r_${user.id}_${now}`, expires_at: now + 3600 }
  }

  const token = new URL(data.properties.action_link).searchParams.get('token')
  if (token) {
    return { access_token: token, refresh_token: token, expires_at: Math.floor(Date.now() / 1000) + 3600 }
  }

  return null
}
