import { initializeApp } from "firebase/app";
import {
  getAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  signOut,
} from "firebase/auth";
const env = import.meta.env;
const auth = getAuth(
  initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  }),
);
export async function call(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
  key = crypto.randomUUID() as string,
) {
  await auth.authStateReady();
  const login = path === "auth/login";
  if (!login && !auth.currentUser) throw Error("Accedi di nuovo");
  const headers: Record<string, string> = {};
  if (!login)
    headers.Authorization = "Bearer " + (await auth.currentUser!.getIdToken());
  if (body) {
    headers["Content-Type"] = "application/json";
    headers["Idempotency-Key"] = key;
  }
  const r = await fetch(env.VITE_API_BASE_URL + "/api/" + path, {
    method,
    headers,
    cache: "no-store",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.message || "Errore di rete");
  return result;
}
export async function login(
  remember: boolean,
  pin?: string,
  challenge?: string,
) {
  await setPersistence(
    auth,
    remember ? browserLocalPersistence : browserSessionPersistence,
  );
  if (pin)
    await signInWithCustomToken(
      auth,
      (await call("auth/login", { pin, challenge })).token,
    );
  else await signInWithPopup(auth, new GoogleAuthProvider());
}
export async function resume() {
  await auth.authStateReady();
  return auth.currentUser?.providerData.some(
    (p) => p.providerId === "google.com",
  )
    ? "admin"
    : auth.currentUser
      ? "operator"
      : "";
}
export const logout = () => signOut(auth);
