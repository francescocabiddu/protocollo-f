import { generateKeyPair, exportPKCS8 } from "jose";
import { custom, digest } from "./apps/api/cloud.ts";
const env = {
  FIREBASE_CLIENT_EMAIL: "benchmark@example.org",
  PIN_PEPPER: crypto.randomUUID(),
  FIREBASE_PRIVATE_KEY: await exportPKCS8(
    (await generateKeyPair("RS256", { extractable: true })).privateKey,
  ),
};
const stats = [];
for (let i = 0; i < 101; i++) {
  const start = process.cpuUsage();
  await digest(env, "synthetic-a");
  await digest(env, "synthetic-b");
  await custom(env, "OP-synthetic", 1);
  const usage = process.cpuUsage(start);
  stats.push((usage.user + usage.system) / 1000);
}
const first = stats.shift();
stats.sort((a, b) => a - b);
console.log({ first, median: stats[49], p95: stats[94] });
