import { getStore } from '@netlify/blobs'
import { handler,credentials } from '../../server/core.mjs'

export default async function api(req,context) {
  const db=getStore({name:'accord-sample-v1',consistency:'strong'})
  const mail={key:process.env.RESEND_API_KEY,from:process.env.NOTIFY_FROM,to:process.env.ADMIN_NOTIFY_EMAIL}
  return handler(req,db,credentials(),{ip:context?.ip,mail})
}
