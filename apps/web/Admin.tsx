import { useState, useEffect } from "react";
import { steps, state } from "../../packages/model";
import { call, login } from "./client";
import { Brief, date, Timeline, words } from "./main";
export default function Admin({ d, now, action, load, busy, page }: any) {
  const [tab, go] = useState(page.includes("/") ? "Missioni" : "Voucher"),
    [q, search] = useState(""),
    [filter, limit] = useState(""),
    [secret, show] = useState<any>(),
    [low, ink] = useState(false);
  const [preview, setPreview] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const op = (v: any) => d.operators.find((o: any) => o.id === v.owner);
  const all = d.vouchers.map((v: any) => ({ ...v, name: op(v).name }));
  const list = all.filter(
    (v: any) =>
      (v.name + v.id + v.owner).toLowerCase().includes(q.toLowerCase()) &&
      (!filter || state(v, now) === filter),
  );
  function mutate(url: string, b: any = {}, method = "POST") {
    action(async () => {
      const { data } = await call("admin/" + url, b, method);
      if (data.pin) show(data);
      await load();
    });
  }
  function pdf(rows: any[], pin?: string, view = false) {
    if (
      pin &&
      !confirm("Creare sul dispositivo un PDF contenente il PIN riservato?")
    )
      return;
    action(async () => {
      const doc = (await import("./pdf")).certificate(
        rows,
        location.origin + import.meta.env.BASE_URL,
        low,
        pin,
      );
      if (view) {
        setPreview(URL.createObjectURL(doc.output("blob")));
        window.scrollTo(0, 0);
      } else doc.save("Protocollo-F.pdf");
    });
  }
  function edit(v: any, renew = false) {
    const start = prompt("Inizio validità AAAA-MM-GG", v.start);
    if (!start) return;
    const dedication = prompt("Dedica (massimo 150 caratteri)", v.dedication);
    if (dedication !== null)
      renew
        ? mutate("vouchers", {
            start,
            dedication,
            name: v.name,
            owner: v.owner,
          })
        : mutate("vouchers/" + v.id, { start, dedication }, "PATCH");
  }
  return (
    <section>
      <h2>Comando FERS</h2>
      {preview && (
        <>
          <iframe
            title="Anteprima certificato"
            width="100%"
            height="450"
            src={preview}
          />
          <button onClick={() => setPreview("")}>Chiudi anteprima</button>
        </>
      )}
      <small>
        {all.length} voucher · {d.missions.length} missioni ·{" "}
        {d.notifications.filter((x: any) => x.status === "failed").length} invii
        falliti
      </small>
      {secret && (
        <aside>
          Accesso riservato · {secret.id}
          <h2>
            {secret.pin.slice(0, 4)} {secret.pin.slice(4)}
          </h2>
          Annota ora il PIN. Non sarà recuperabile.
          <button
            disabled={!all.some((x: any) => x.id === secret.id)}
            onClick={() =>
              pdf(
                all.filter((v: any) => v.id === secret.id),
                secret.pin,
              )
            }
          >
            PDF con tagliando
          </button>
          <button onClick={() => show(null)}>Nascondi definitivamente</button>
        </aside>
      )}
      <button
        onClick={() =>
          action(async () => {
            await login(false);
            await load();
          })
        }
      >
        Riautentica con Google
      </button>
      <label>
        Sezione
        <select value={tab} onChange={(e) => go(e.target.value)}>
          {["Voucher", "Emissione", "Missioni", "Telegram", "Registro"].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      </label>
      <fieldset
        disabled={busy}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        {tab === "Emissione" && (
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              mutate(
                "vouchers",
                Object.fromEntries(new FormData(ev.currentTarget)),
              );
            }}
          >
            <label>
              Nome
              <input name="name" required maxLength={40} />
            </label>
            <label>
              Inizio validità
              <input type="date" name="start" required />
            </label>
            <label>
              Dedica
              <textarea name="dedication" maxLength={150} />
            </label>
            <button className="primary" disabled={!!secret}>
              Emetti voucher e PIN
            </button>
          </form>
        )}
        {tab === "Voucher" && (
          <>
            <label>
              Cerca operatore o codice
              <input value={q} onChange={(e) => search(e.target.value)} />
            </label>
            <label>
              Stato
              <select value={filter} onChange={(e) => limit(e.target.value)}>
                <option value="">Tutti</option>
                {[
                  "Operativo",
                  "In attesa",
                  "Consumato",
                  "Scaduto",
                  "Revocato",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Risparmio inchiostro
              <input type="checkbox" checked={low} onChange={() => ink(!low)} />
            </label>
            <button disabled={!list.length} onClick={() => pdf(list)}>
              PDF selezione senza PIN
            </button>
            {list.map((v: any) => {
              const o = op(v),
                url = "vouchers/" + v.id,
                patch = (b: any) => mutate("operators/" + o.id, b, "PATCH");
              return (
                <details key={v.id}>
                  <summary>
                    {v.name} · {state(v, now)} · {date(v.from)}
                  </summary>
                  <small>
                    {v.id} / {o.id}
                  </small>
                  <p>
                    {date(v.from)} — {date(v.until - 1)} · {v.dedication}
                  </p>
                  <button onClick={() => pdf([v], undefined, true)}>
                    Anteprima PDF
                  </button>
                  <button onClick={() => pdf([v])}>Scarica certificato</button>
                  {o.voucher === v.id && (
                    <>
                      <button onClick={() => edit(v)}>
                        Modifica date e dedica
                      </button>
                      {v.until <= now && (
                        <button onClick={() => edit(v, true)}>
                          Rinnova per un anno
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const name = prompt("Nome", o.name);
                          if (name) patch({ name });
                        }}
                      >
                        Rinomina
                      </button>
                      <button
                        onClick={() =>
                          confirm("Cambiare accesso operatore?") &&
                          patch({ enabled: !o.enabled })
                        }
                      >
                        {o.enabled ? "Disabilita" : "Riabilita"}
                      </button>
                      <button onClick={() => patch({ invalidate: true })}>
                        Revoca sessioni
                      </button>
                      <button
                        disabled={!!secret}
                        onClick={() =>
                          confirm("Invalidare PIN e sessioni?") &&
                          mutate(url + "/rotate-pin")
                        }
                      >
                        Rigenera PIN
                      </button>
                      {!v.revoked && (
                        <button
                          onClick={() => {
                            const reason = prompt(
                              "Revoca definitiva. Indica il motivo",
                            );
                            if (reason) mutate(url + "/revoke", { reason });
                          }}
                        >
                          Revoca voucher
                        </button>
                      )}
                      {v.mission && !v.revoked && (
                        <button
                          onClick={() => {
                            const reason = prompt("Motivo del ripristino");
                            if (
                              reason &&
                              confirm(
                                "Annullare la missione e ripristinare il voucher?",
                              )
                            )
                              mutate(url + "/reset", { reason });
                          }}
                        >
                          Ripristina voucher
                        </button>
                      )}
                    </>
                  )}
                </details>
              );
            })}
          </>
        )}
        {tab === "Missioni" &&
          [...d.missions]
            .sort(
              (a, b) =>
                Number(page.endsWith(b.id)) - Number(page.endsWith(a.id)) ||
                b.at - a.at,
            )
            .map((m) => {
              const next = steps[steps.indexOf(m.status) + 1],
                url = "missions/" + m.id;
              return (
                <article key={m.id}>
                  {m.name} · {words[m.status]}
                  <br />
                  <small>{m.id}</small>
                  <Brief b={m} />
                  {m.message}
                  {next && m.status !== "cancelled" && (
                    <button
                      onClick={() => mutate(url, { status: next }, "PATCH")}
                    >
                      {words[next]}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const message = prompt("Comunicazione al familiare");
                      if (message) mutate(url + "/messages", { message });
                    }}
                  >
                    Invia messaggio
                  </button>
                </article>
              );
            })}
        {tab === "Telegram" && (
          <>
            <button onClick={() => mutate("telegram/test")}>
              Test Telegram
            </button>
            <button
              onClick={() =>
                confirm("Cambiare la visibilità dei prossimi messaggi?") &&
                mutate(
                  "settings",
                  { privateMode: !d.settings.privateMode },
                  "PATCH",
                )
              }
            >
              Passa a modalità{" "}
              {d.settings.privateMode ? "completa" : "riservata"}
            </button>
            {d.notifications.map((n: any) => (
              <article key={n.id}>
                {n.id} · {words[n.status]} · Tentativi {n.attempts} {n.error}
                {n.status === "failed" && (
                  <button
                    onClick={() => mutate("notifications/" + n.id + "/retry")}
                  >
                    Riprova
                  </button>
                )}
              </article>
            ))}
          </>
        )}
        {tab === "Registro" && (
          <>
            <button
              onClick={() =>
                mutate(
                  "settings",
                  { ...d.settings, maintenance: !d.settings.maintenance },
                  "PATCH",
                )
              }
            >
              {d.settings.maintenance
                ? "Riprendi mobilitazioni"
                : "Sospendi mobilitazioni"}
            </button>
            <button
              onClick={() =>
                mutate(
                  "settings",
                  { privateMode: d.settings.privateMode, unlock: true },
                  "PATCH",
                )
              }
            >
              Sblocca tentativi di accesso
            </button>
            <button
              onClick={() =>
                action(async () => {
                  const r = await call("admin/export"),
                    a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([JSON.stringify(r.data)], {
                      type: "application/json",
                    }),
                  );
                  a.download = "registro.json";
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                })
              }
            >
              Esporta registro JSON
            </button>
            <Timeline rows={d.events} />
          </>
        )}
      </fieldset>
    </section>
  );
}
