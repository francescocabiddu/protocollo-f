import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  LockKeyhole,
  ShieldCheck,
  Power,
  RefreshCw,
  Smartphone,
  Crosshair,
  Volume2,
  VolumeX,
  History,
  RadioTower,
} from "lucide-react";
import { DateTime } from "luxon";
import { state, steps } from "../../packages/model";
import { simulation } from "./demo";
import "@fontsource/inter/latin-400.css";
import "@fontsource/rajdhani/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { registerSW } from "virtual:pwa-register";
const Admin = lazy(() => import("./Admin"));
const real = () => import("./client");
const configured = !!import.meta.env.VITE_API_BASE_URL;
export const date = (n: number, time = false) =>
  DateTime.fromMillis(n, { zone: "Europe/Rome" }).toFormat(
    time ? "dd.MM.yyyy HH:mm" : "dd.MM.yyyy",
  );
export const words: Record<string, string> = {
  requested: "Mobilitazione richiesta",
  acknowledged: "Presa in carico",
  in_progress: "Operazione in corso",
  completed: "Missione compiuta",
  cancelled: "Annullata",
  pending: "In attesa di invio",
  sending: "Trasmissione",
  sent: "Accettata da Telegram",
  failed: "Invio fallito",
  standard: "Standard",
  high: "Alta",
  maximum: "Massima",
  issue: "Voucher emesso",
  renew: "Rinnovo",
  reset: "Ripristino",
  message: "Comunicazione",
  revoke: "Revoca",
  "rotate-pin": "Nuovo PIN",
  operators: "Operatore modificato",
  vouchers: "Voucher modificato",
};
let audio: AudioContext | undefined;
function tone(on: boolean, hz = 620, delay = 0, duration = 0.14) {
  if (!on) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.connect(g);
    g.connect(audio.destination);
    g.gain.value = 0.045;
    o.frequency.value = hz;
    const start = audio.currentTime + delay;
    g.gain.setValueAtTime(0.045, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + duration);
    o.start(start);
    o.stop(start + duration);
    if (!delay) navigator.vibrate?.(60);
  } catch {}
}
function Gate({ enter, fail, busy }: any) {
  const [pin, set] = useState(""),
    [remember, keep] = useState(false),
    [challenge, token] = useState("");
  const [installer, install] = useState<any>();
  useEffect(() => {
    const offer = (e: Event) => {
      e.preventDefault();
      install(e);
    };
    window.addEventListener("beforeinstallprompt", offer);
    return () => window.removeEventListener("beforeinstallprompt", offer);
  }, []);
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!configured) return;
    const w = window as any;
    function mount() {
      if (target.current)
        w.turnstile.render(target.current, {
          sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
          callback: token,
          "expired-callback": () => token(""),
          theme: "dark",
          size: "flexible",
        });
    }
    if (w.turnstile) mount();
    else {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = mount;
      document.head.append(script);
    }
  }, []);
  return (
    <section className="gate">
      <img src="./seal.svg" width="94" alt="Emblema FERS" />
      <h1>
        PROTOCOLLO <em>F</em>
      </h1>
      <small>Francesco Emergency Response System</small>
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (configured && !challenge)
            return fail("Completa la verifica di sicurezza");
          set("");
          await enter("operator", remember, pin, challenge);
          (window as any).turnstile?.reset();
          token("");
        }}
      >
        <label htmlFor="pin">
          <LockKeyhole size={15} /> PIN PERSONALE
        </label>
        <div className="digits">
          {Array.from({ length: 8 }, (_, i) => (
            <span className={i === pin.length ? "cursor" : ""} key={i}>
              {pin[i] ? "●" : "–"}
            </span>
          ))}
          <input
            id="pin"
            value={pin}
            onChange={(ev) =>
              set(ev.target.value.replace(/\D/g, "").slice(0, 8))
            }
            type="password"
            autoComplete="off"
            inputMode="numeric"
            pattern="[0-9]{8}"
            required
            title="Inserisci 8 cifre"
          />
        </div>
        <label className="remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => keep(e.target.checked)}
          />
          Ricorda questo dispositivo
        </label>
        <div ref={target} />
        <button className="primary" disabled={busy}>
          Accedi al sistema <ArrowRight />
        </button>
      </form>
      <button className="outline" onClick={() => enter("demo")} disabled={busy}>
        <Crosshair /> Modalità esercitazione
      </button>
      {installer && (
        <button
          onClick={() => {
            installer.prompt();
            install(null);
          }}
        >
          Installa applicazione
        </button>
      )}
      <details>
        <summary>
          <Smartphone /> Come installare l’app
        </summary>
        <p>
          Android · Apri in Chrome, seleziona ⋮ e “Aggiungi a schermata Home” o
          “Installa app”.
        </p>
        <p>
          iPhone · In Safari apri Condividi, poi “Aggiungi alla schermata Home”.
          Puoi anche usare il browser. Aggiorna la pagina se manca il comando.
        </p>
      </details>
      <button
        className="quiet"
        disabled={busy}
        onClick={() => enter("admin", remember)}
      >
        <ShieldCheck size={16} /> Accesso amministratore
      </button>
    </section>
  );
}
function Hold({ send, disabled, sound }: any) {
  const [open, arm] = useState(false),
    [confirm, ask] = useState(false),
    [pct, set] = useState(0);
  const frame = useRef(0);
  function cancel() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    set(0);
  }
  useEffect(() => {
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, []);
  function begin() {
    if (frame.current || disabled || !open) return;
    let last = -1;
    const start = performance.now();
    function tick() {
      const t = performance.now() - start;
      if (t >= 3000) {
        cancel();
        send();
      } else {
        const step = Math.floor(t / 1000);
        if (step !== last) {
          tone(sound, 390 + step * 110);
          last = step;
        }
        set(t / 30);
        frame.current = requestAnimationFrame(tick);
      }
    }
    tick();
  }
  return (
    <>
      <button
        onClick={() => {
          arm(!open);
          ask(false);
          tone(sound, 280);
        }}
        disabled={disabled}
      >
        {open ? "Reinserisci sicura" : "Solleva la sicura"}
      </button>
      <div
        className={"housing " + (open ? "open" : "closed")}
        style={{
          background: "conic-gradient(#e3b341 " + pct + "%, #354043 0)",
        }}
      >
        <button
          className="red"
          disabled={!open || disabled}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button === 0) {
              e.currentTarget.setPointerCapture(e.pointerId);
              begin();
            }
          }}
          onPointerUp={cancel}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={(e) => {
            if ([" ", "Enter"].includes(e.key) && !e.repeat) begin();
          }}
          onKeyUp={cancel}
          onBlur={cancel}
        >
          {pct ? Math.ceil(3 - pct * 0.03) : "Tieni premuto 3 s"}
        </button>
      </div>
      {open && (
        <button
          disabled={disabled}
          onClick={() => (confirm ? send() : ask(true))}
        >
          {confirm
            ? "Confermo il consumo e invio"
            : "Attiva senza pressione prolungata"}
        </button>
      )}
    </>
  );
}
function App() {
  const route = useLocation(),
    nav = useNavigate();
  const [role, setRole] = useState(""),
    [info, setInfo] = useState<any>(),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [online, connect] = useState(navigator.onLine),
    [sound, toggle] = useState(() => {
      try {
        return localStorage.getItem("pf-sound") === "on";
      } catch {
        return false;
      }
    }),
    [refresh, update] = useState(false);
  const [draft, edit] = useState<any>({ priority: "standard" }),
    [uncertain, verify] = useState(false);
  const applying = useRef(false);
  const demo = role === "demo",
    admin = role === "admin",
    sim = useRef(simulation()),
    seq = useRef(0),
    lock = useRef(false);
  const page = route.pathname.slice(1),
    d = info?.data,
    v = d?.v,
    m = d?.missions?.find((x: any) => x.id === v?.mission);
  const active = m && steps.slice(0, 3).includes(m.status);
  const previous = useRef<string>("");
  useEffect(() => {
    if (previous.current && m?.status !== previous.current && sound) {
      if (m?.status === "acknowledged") {
        tone(true, 680);
        tone(true, 880, 0.22);
      }
      if (m?.status === "completed") {
        [392, 523, 659, 784, 1046].forEach((hz, i) =>
          tone(true, hz, 0.29 * i, 0.65),
        );
        navigator.vibrate?.([60, 80, 60]);
      }
    }
    previous.current = m?.status || "";
  }, [m?.status, sound]);
  const action = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (x: any) {
      fail(
        x.message?.startsWith("Firebase")
          ? "Accesso non riuscito. Riprova."
          : x.message || "Collegamento non disponibile",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  };
  async function load(r = role) {
    const id = ++seq.current;
    const res =
      r === "demo"
        ? await sim.current("center")
        : await (
            await real()
          ).call(r === "admin" ? "admin/dashboard" : "center");
    if (seq.current === id) {
      setInfo(res);
      verify(false);
      fail("");
    }
    return res;
  }
  async function enter(
    r: string,
    remember = false,
    pin?: string,
    challenge?: string,
    restore = false,
  ) {
    await action(async () => {
      if (r === "demo") sim.current = simulation();
      else {
        if (!configured)
          throw Error(
            "Servizi reali non configurati. È disponibile l’esercitazione.",
          );
        if (!restore) await (await real()).login(remember, pin, challenge);
      }
      const result = await load(r);
      setRole(r);
      if (!restore) {
        tone(sound, 600);
        tone(sound, 810, 0.15);
      }
      edit({ priority: "standard" });
      nav(
        r === "admin"
          ? page.startsWith("admin/")
            ? route.pathname
            : "/admin"
          : result.data.v.mission
            ? "/mission"
            : "/center",
        { replace: true },
      );
    });
  }
  useEffect(() => {
    navigator.serviceWorker?.addEventListener("controllerchange", () => {
      if (applying.current) location.reload();
    });
    registerSW({ onNeedRefresh: () => update(true) });
    const change = () => connect(navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    if (configured)
      real()
        .then((x) => x.resume())
        .then((r) => {
          if (r && !lock.current && seq.current === 0)
            enter(r, false, undefined, undefined, true);
        })
        .catch(() => fail("Sessione non disponibile"));
  }, []);
  useEffect(() => {
    if (!role || !online) return;
    if (!demo && navigator.onLine && uncertain)
      load().catch(() => fail("Verifica connessione"));
    let current = true;
    const run = () => {
      if (!document.hidden && !lock.current)
        (async () => {
          if (!demo && d?.revision) {
            const rev = await (
              await real()
            ).call(admin ? "admin/revision" : "revision");
            if (rev.data.value === d.revision || lock.current || !current)
              return;
          }
          await load();
        })().catch(() =>
          fail("Aggiornamento non riuscito. Verifica la connessione."),
        );
    };
    const t =
      admin || active
        ? setInterval(run, demo ? 800 : admin ? 30000 : 15000)
        : undefined;
    document.addEventListener("visibilitychange", run);
    window.addEventListener("online", run);
    return () => {
      current = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("online", run);
    };
  }, [role, online, active, d?.revision]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  function leave() {
    action(async () => {
      seq.current++;
      if (!demo) await (await real()).logout();
      edit({ priority: "standard" });
      setInfo(null);
      setRole("");
      nav("/");
    });
  }
  function send() {
    if (!online || uncertain || busy || d.maintenance) return;
    action(async () => {
      tone(sound, 330);
      const { when, ...body } = draft;
      if (when)
        body.requestedFor = DateTime.fromISO(when, { zone: "Europe/Rome" })
          .toUTC()
          .toISO();
      try {
        if (demo) await sim.current("voucher/redeem", body);
        else
          await (
            await real()
          ).call("voucher/redeem", body, "POST", body.requestId);
      } catch {
        verify(true);
      }
      const result = await load();
      if (!result.data.v.mission)
        throw Error("Missione non registrata. Controlla i dati e riprova.");
      edit({ priority: "standard" });
      if (sound) {
        [580, 870, 580, 870, 580, 870].forEach((hz, i) =>
          tone(true, hz, 0.35 * i, 0.4),
        );
        navigator.vibrate?.([80, 70, 80, 70, 80]);
      }
      nav("/mission", { replace: true });
    });
  }
  const status = v && state(v, info.now);
  const ok = status === "Operativo" && online && !busy && !d.maintenance;
  return (
    <>
      <header>
        <span>
          <RadioTower /> FERS <i>/</i> TERMINALE 01
        </span>
        <span className={online ? "green" : "warn"}>
          ● {online ? "ONLINE" : "OFFLINE"}
        </span>
      </header>
      <main className={role ? "inside" : ""}>
        {!online && (
          <aside>
            Offline · Mobilitazione disabilitata. Nessun invio in coda.
          </aside>
        )}
        {demo && (
          <aside>
            MODALITÀ ESERCITAZIONE
            <br />
            Nessun voucher reale verrà consumato
          </aside>
        )}
        {refresh && !busy && !draft.requestId && (
          <button
            onClick={async () => {
              applying.current = true;
              (
                await navigator.serviceWorker.getRegistration()
              )?.waiting?.postMessage({ type: "SKIP_WAITING" });
            }}
          >
            Aggiornamento disponibile · Ricarica
          </button>
        )}
        {err && <aside role="alert">{err}</aside>}
        {busy && (
          <aside role="status">
            {page === "confirm"
              ? "Trasmissione in corso…"
              : "Collegamento in corso…"}
          </aside>
        )}
        {!role ? (
          <Gate enter={enter} fail={fail} busy={busy} />
        ) : (
          <>
            <nav>
              <strong>
                PROTOCOLLO <em>F</em>
              </strong>
              <button
                title="Audio e vibrazione"
                aria-pressed={sound}
                onClick={() => {
                  toggle(!sound);
                  try {
                    localStorage.setItem("pf-sound", sound ? "off" : "on");
                  } catch {}
                  if (sound) audio?.suspend();
                  tone(!sound);
                }}
              >
                {sound ? <Volume2 /> : <VolumeX />}
              </button>
              <button title="Aggiorna" onClick={() => action(() => load())}>
                <RefreshCw />
              </button>
              <button title="Esci" onClick={leave}>
                <Power />
              </button>
            </nav>
            {admin ? (
              <Suspense fallback="Caricamento…">
                <Admin {...{ d, now: info.now, action, load, busy, page }} />
              </Suspense>
            ) : (
              <section>
                {d.maintenance && (
                  <aside>
                    Manutenzione in corso · Nuove mobilitazioni sospese
                  </aside>
                )}
                <small>
                  {d.id} • {d.name}
                </small>
                {page === "history" ? (
                  <>
                    <h2>Storico</h2>
                    {d.events.length === 0 && <p>Nessun evento.</p>}
                    <Timeline rows={d.events} />
                    {d.missions.map((x: any) => (
                      <article key={x.id}>
                        {x.id} · {words[x.status]}
                        <p>{x.description}</p>
                      </article>
                    ))}
                  </>
                ) : m ? (
                  <div className="mission" aria-live="polite">
                    {m.status === "completed" ? (
                      <>
                        <img
                          src="./medal.svg"
                          width="146"
                          alt="Medaglia al merito FERS"
                        />
                        <p>
                          Onorificenza conferita a {d.name} ·{" "}
                          {date(m.updated, true)}
                        </p>
                      </>
                    ) : (
                      <RadioTower size={50} />
                    )}
                    <h2>{words[m.status]}</h2>
                    <small>{m.id}</small>
                    <p>
                      Voucher {status.toLowerCase()} · {words[d.notification]}
                    </p>
                    <Brief b={m} />
                    {m.message && <article>Francesco · {m.message}</article>}
                    <p>
                      L’invio a Telegram non conferma la lettura di Francesco.
                    </p>
                    <Timeline
                      rows={d.events.filter((x: any) => x.mission === m.id)}
                    />
                  </div>
                ) : page === "brief" && status === "Operativo" ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      edit({
                        ...draft,
                        voucherId: v.id,
                        voucherGeneration: v.generation,
                        requestId: crypto.randomUUID(),
                      });
                      nav("/confirm");
                    }}
                  >
                    <h2>Briefing operativo</h2>
                    <label>
                      Descrizione della missione
                      <textarea
                        required
                        maxLength={500}
                        value={draft.description || ""}
                        onChange={(e) =>
                          edit({ ...draft, description: e.target.value })
                        }
                      />
                    </label>
                    <small>{draft.description?.length || 0} / 500</small>
                    <label>
                      Priorità
                      <select
                        value={draft.priority}
                        onChange={(e) =>
                          edit({ ...draft, priority: e.target.value })
                        }
                      >
                        <option value="standard">
                          Standard · Quando possibile
                        </option>
                        <option value="high">Alta · Appena possibile</option>
                        <option value="maximum">Massima · Subito</option>
                      </select>
                    </label>
                    <p>La priorità non garantisce il tempo di intervento.</p>
                    <label>
                      Luogo facoltativo
                      <input
                        maxLength={100}
                        value={draft.location || ""}
                        onChange={(e) =>
                          edit({ ...draft, location: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Quando · ora italiana, facoltativo
                      <input
                        type="datetime-local"
                        value={draft.when || ""}
                        onChange={(e) =>
                          edit({ ...draft, when: e.target.value })
                        }
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={!ok || !draft.description?.trim()}
                    >
                      Rivedi missione <ArrowRight />
                    </button>
                  </form>
                ) : page === "confirm" &&
                  draft.requestId &&
                  status === "Operativo" ? (
                  <>
                    <h2>Autorizza mobilitazione</h2>
                    <Brief b={draft} />
                    <aside>
                      Con l’invio consumi definitivamente l’unica mobilitazione.
                      Non potrai annullarla.
                    </aside>
                    {uncertain ? (
                      <button onClick={() => action(() => load())}>
                        Verifica esito prima di riprovare
                      </button>
                    ) : (
                      <Hold send={send} disabled={!ok} sound={sound} />
                    )}
                    <button
                      disabled={busy || uncertain}
                      onClick={() => nav("/brief")}
                    >
                      Modifica briefing
                    </button>
                  </>
                ) : (
                  <>
                    <h2>Centro di comando</h2>
                    <article>
                      Voucher · {status}
                      <br />
                      Mobilitazioni disponibili ·{" "}
                      {status === "Operativo" ? "01" : "00"}
                      <p>
                        {date(v.from)} — {date(v.until - 1)}
                        <br />
                        {Math.max(
                          0,
                          Math.ceil((v.until - info.now) / 86400000),
                        )}{" "}
                        giorni residui
                      </p>
                      {v.dedication}
                    </article>
                    <div className="housing">
                      <button
                        className="red"
                        disabled={!ok}
                        onClick={() => {
                          tone(sound);
                          nav("/brief");
                        }}
                      >
                        {status === "Operativo"
                          ? "Mobilita Francesco"
                          : "Risorsa non disponibile"}
                      </button>
                    </div>
                    <p>
                      Il pulsante apre il briefing. Il voucher sarà consumato
                      solo dopo la conferma.
                    </p>
                  </>
                )}
                {page !== "center" && (
                  <button disabled={busy} onClick={() => nav("/center")}>
                    Centro di comando
                  </button>
                )}
                {page !== "history" && (
                  <button onClick={() => nav("/history")}>
                    <History /> Storico
                  </button>
                )}
                {demo && (
                  <>
                    <button onClick={() => enter("demo")}>
                      Ripeti simulazione
                    </button>
                    <button onClick={leave}>Esci dall’esercitazione</button>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>
      <footer>
        <span>PF–01 &nbsp; / &nbsp; V.1.0</span>
        <span>USO RISERVATO</span>
      </footer>
    </>
  );
}
export function Timeline({ rows }: any) {
  return [...rows]
    .sort((a, b) => a.at - b.at)
    .map((x, i) => (
      <article key={i}>
        <small>{date(x.at, true)}</small>
        <br />
        {words[x.action] || x.action} {x.message || x.reason}
      </article>
    ));
}
export function Brief({ b }: any) {
  return (
    <article>
      <strong>{words[b.priority]}</strong>
      <p>{b.description}</p>
      {b.location}{" "}
      {b.when?.replace("T", " ") ||
        (b.requestedFor && date(Date.parse(b.requestedFor), true))}
    </article>
  );
}
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
