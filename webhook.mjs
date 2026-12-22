const {
  TELEGRAM_BOT_TOKEN: bot,
  TELEGRAM_WEBHOOK_SECRET: secret,
  VITE_API_BASE_URL: base,
} = process.env;
try {
  if (
    !bot ||
    !secret ||
    !base ||
    !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(base) ||
    !/^[A-Za-z0-9_-]{32,256}$/.test(secret)
  )
    throw Error();
  const r = await fetch("https://api.telegram.org/bot" + bot + "/setWebhook", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: base + "/api/telegram/webhook",
      secret_token: secret,
      allowed_updates: ["callback_query"],
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok || !(await r.json()).ok) throw Error();
  console.log("Webhook registrato.");
} catch {
  console.error("Verifica URL workers.dev, token bot e segreto webhook.");
  process.exitCode = 1;
}
