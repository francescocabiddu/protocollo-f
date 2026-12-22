import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { custom, identity } from "./cloud";
import {
  generateKeyPair,
  exportJWK,
  exportPKCS8,
  SignJWT,
  jwtVerify,
} from "jose";
const env = {
  FIREBASE_PROJECT_ID: "demo-fers",
  FIREBASE_API_KEY: "demo",
  FIREBASE_CLIENT_EMAIL: "service@demo-fers.iam.gserviceaccount.com",
  ADMIN_FIREBASE_UID: "admin",
  FIREBASE_PRIVATE_KEY: "",
};
const real = fetch;
const now = Math.floor(Date.now() / 1000);
let pair: Awaited<ReturnType<typeof generateKeyPair>>;
let validSince = now - 300;
beforeAll(async () => {
  pair = await generateKeyPair("RS256", { extractable: true });
  env.FIREBASE_PRIVATE_KEY = await exportPKCS8(pair.privateKey);
  const publicKey = await exportJWK(pair.publicKey);
  vi.stubGlobal("fetch", async (url: any) =>
    String(url).includes("accounts:lookup")
      ? Response.json({ users: [{ localId: "admin", validSince }] })
      : Response.json({ keys: [{ ...publicKey, kid: "demo", alg: "RS256" }] }),
  );
});
afterAll(() => vi.unstubAllGlobals());
const sign = (provider: string, age = 20, uid = "admin") =>
  new SignJWT({
    auth_time: now - age,
    firebase: { sign_in_provider: provider },
  })
    .setProtectedHeader({ alg: "RS256", kid: "demo" })
    .setSubject(uid)
    .setAudience(env.FIREBASE_PROJECT_ID)
    .setIssuedAt()
    .setExpirationTime("1h")
    .setIssuer("https://securetoken.google.com/demo-fers")
    .sign(pair.privateKey);
it("firma custom con versione", async () => {
  const jwt = await custom(env, "OP-demo", 3);
  const { payload } = await jwtVerify(jwt, pair.publicKey);
  expect(payload.claims).toEqual({ version: 3 });
});
it("UID e provider obbligatori", async () => {
  await expect(
    identity(env, await sign("custom"), true, false),
  ).rejects.toThrow("403");
  await expect(
    identity(env, await sign("google.com", 10, "other"), true, false),
  ).rejects.toThrow("403");
  expect((await identity(env, await sign("google.com"), true, true)).uid).toBe(
    "admin",
  );
});
it("auth_time, sessione recente e revoca", async () => {
  await expect(
    identity(env, await sign("google.com", 360), true, true),
  ).rejects.toThrow("401");
  await expect(
    identity(env, await sign("custom", 7776001, "OP-test"), false, false),
  ).rejects.toThrow("401");
  validSince = now;
  await expect(
    identity(env, await sign("google.com"), true, false),
  ).rejects.toThrow("401");
});
it.runIf(process.env.AUTH_EMULATOR)(
  "Firebase Auth scambio custom token",
  async () => {
    const token = await custom(env, "OP-demo", 4);
    const r = await real(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, returnSecureToken: true }),
      },
    );
    const response = await r.json();
    expect(r.ok).toBe(true);
    expect(
      JSON.parse(
        Buffer.from(response.idToken.split(".")[1], "base64url").toString(),
      ).version,
    ).toBe(4);
  },
);
