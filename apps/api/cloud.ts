import { SignJWT, importPKCS8, createRemoteJWKSet, jwtVerify } from "jose";
export type Env = Record<string, string>;
export function check(value: unknown, status = 400): asserts value {
  if (!value) throw new Error(String(status));
}
export async function post(url: string, data: any, token?: string) {
  const r = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(6000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  if (r.status === 409) throw Error("409");
  check(r.ok, 503);
  return r.json() as Promise<any>;
}
const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
export async function identity(
  e: Env,
  token: string,
  admin: boolean,
  write: boolean,
) {
  const project = e.FIREBASE_PROJECT_ID;
  const { payload: p } = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + project,
    audience: project,
    requiredClaims: ["exp", "iat", "auth_time", "sub"],
  }).catch(() => {
    throw Error("401");
  });
  const age = Date.now() / 1000 - Number(p.auth_time);
  check(
    p.sub &&
      /^[\w-]{1,128}$/.test(p.sub) &&
      age >= 0 &&
      age < (admin ? (write ? 300 : 604800) : 7776000),
    401,
  );
  const provider = (p.firebase as any)?.sign_in_provider;
  check(
    admin
      ? p.sub === e.ADMIN_FIREBASE_UID && provider === "google.com"
      : provider === "custom" && p.sub !== e.ADMIN_FIREBASE_UID,
    403,
  );
  const { users } = await post(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      e.FIREBASE_API_KEY,
    { idToken: token },
  );
  const u = users?.[0];
  check(
    u &&
      u.localId === p.sub &&
      !u.disabled &&
      Number(u.validSince) <= Number(p.auth_time),
    401,
  );
  return { uid: p.sub, version: p.version };
}
async function sign(e: Env, claims: any, aud: string) {
  const key = await importPKCS8(
    e.FIREBASE_PRIVATE_KEY.replaceAll("\\n", "\n"),
    "RS256",
  );
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setIssuer(e.FIREBASE_CLIENT_EMAIL)
    .setAudience(aud)
    .setExpirationTime("5m")
    .sign(key);
}
export const custom = (e: Env, uid: string, version: number) =>
  sign(
    e,
    { uid, claims: { version }, sub: e.FIREBASE_CLIENT_EMAIL },
    "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
  );
let cached: any;
async function oauth(e: Env) {
  if (cached?.until > Date.now() && cached.email === e.FIREBASE_CLIENT_EMAIL)
    return cached.token;
  const url = "https://oauth2.googleapis.com/token";
  const assertion = await sign(
    e,
    { scope: "https://www.googleapis.com/auth/datastore" },
    url,
  );
  const r: any = await (
    await fetch(url, {
      method: "POST",
      body: new URLSearchParams({
        assertion,
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      }),
      signal: AbortSignal.timeout(5000),
    })
  ).json();
  check(r.access_token, 503);
  cached = {
    email: e.FIREBASE_CLIENT_EMAIL,
    token: r.access_token,
    until: Date.now() + 1000 * (r.expires_in - 60),
  };
  return r.access_token;
}
export interface DB {
  get: (path: string) => Promise<any>;
  list: (collection: string, owner?: string, due?: number) => Promise<any[]>;
  put: (path: string, value: any) => void;
}
export async function transact(e: Env, fn: (db: DB) => Promise<any>) {
  const base =
    "projects/" + e.FIREBASE_PROJECT_ID + "/databases/(default)/documents";
  const token = await oauth(e);
  const call = (op: string, data: any) =>
    post("https://firestore.googleapis.com/v1/" + base + ":" + op, data, token);
  for (let i = 0; ; i++) {
    const { transaction } = await call("beginTransaction", {});
    const writes = new Map();
    try {
      const result = await fn({
        async get(path) {
          if (writes.has(path)) return writes.get(path);
          const [row] = await call("batchGet", {
            documents: [base + "/" + path],
            transaction,
          });
          return row.found
            ? JSON.parse(row.found.fields.data.stringValue)
            : null;
        },
        async list(collection, owner, due) {
          const where = owner
            ? {
                fieldFilter: {
                  field: { fieldPath: "owner" },
                  op: "EQUAL",
                  value: { stringValue: owner },
                },
              }
            : due
              ? {
                  fieldFilter: {
                    field: { fieldPath: "due" },
                    op: "LESS_THAN_OR_EQUAL",
                    value: { doubleValue: due },
                  },
                }
              : undefined;
          const rows = await call("runQuery", {
            transaction,
            structuredQuery: {
              from: [{ collectionId: collection }],
              where,
              limit: due ? 3 : undefined,
            },
          });
          return rows
            .filter((x: any) => x.document)
            .map((x: any) => JSON.parse(x.document.fields.data.stringValue));
        },
        put: (path, value) => writes.set(path, value),
      });
      if (
        [...writes.keys()].some((path) =>
          /^(notifications|missions|operators|vouchers|settings)\//.test(path),
        )
      )
        writes.set("settings/revision", { value: crypto.randomUUID() });
      await call("commit", {
        transaction,
        writes: Array.from(writes, ([path, v]) => {
          const name = base + "/" + path;
          return v
            ? {
                update: {
                  name,
                  fields: {
                    data: { stringValue: JSON.stringify(v) },
                    ...(v.owner ? { owner: { stringValue: v.owner } } : {}),
                    ...(v.due ? { due: { doubleValue: v.due } } : {}),
                  },
                },
              }
            : { delete: name };
        }),
      });
      return result;
    } catch (err: any) {
      await call("rollback", { transaction }).catch(() => {});
      if (err.message !== "409" || i >= 2) throw err;
    }
  }
}
export async function digest(e: Env, input: string) {
  const encode = new TextEncoder();
  const k = await crypto.subtle.importKey(
    "raw",
    encode.encode(e.PIN_PEPPER),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", k, encode.encode(input))),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
