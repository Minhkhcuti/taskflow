// Local testing only. Mailpit captures messages; do not run against production.
export async function readCode(email) {
  for (let attempt=0;attempt<30;attempt++) {
    const res=await fetch('http://127.0.0.1:8025/api/v1/messages')
    if(!res.ok) throw Error('Start local Mailpit first.')
    const {messages}=await res.json()
    for (const item of messages) {
      if (!item.To?.some(a=>a.Address.toLowerCase()===email.toLowerCase())) continue
      const message=await fetch('http://127.0.0.1:8025/api/v1/message/'+item.ID)
      const code=(await message.json()).Text?.match(/\b[0-9]{6}\b/)
      if (code) return code[0]
    }
    await new Promise(r=>setTimeout(r,300))
  }
  throw Error('No verification code in local Mailpit.')
}
