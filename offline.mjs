import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const root = "apps/web/";
const read = (p) => readFileSync(p, "utf8");
function svg(name) {
  return (
    "data:image/svg+xml;base64," +
    readFileSync(root + "public/" + name + ".svg").toString("base64")
  );
}
const source = read(root + "main.tsx")
  .replace(/import \{ registerSW \}.*?;/, "const registerSW=()=>{};")
  .replace(/const Admin = .*?;\n/, "const Admin = ()=>null;\n")
  .replace(/const real = .*?;\n/, "const real=()=>Promise.reject();\n")
  .replace(
    /<form[\s\S]*?<\/form>/,
    "<p>Esercitazione in memoria. Nessun PIN richiesto, nessun invio reale.</p>",
  )
  .replace(/\{installer &&[\s\S]*?Accesso amministratore\s*<\/button>/, "")
  .replaceAll("navigator.onLine", "true")
  .replace('?"ONLINE"', '?"LOCALE"')
  .replace('"ONLINE"', '"LOCALE"')
  .replace("./seal.svg", svg("seal"))
  .replace("./medal.svg", svg("medal"));
if (
  source.includes("Accesso amministratore") ||
  source.includes('import("./client")')
)
  throw Error("Controllare la separazione demo");
const result = await build({
  stdin: {
    contents: source,
    resolveDir: process.cwd() + "/" + root,
    loader: "tsx",
  },
  bundle: true,
  format: "iife",
  jsx: "automatic",
  write: false,
  outdir: "out",
  minify: true,
  define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
  loader: { ".woff": "dataurl", ".woff2": "dataurl" },
  external: ["/base.svg"],
});
const extract = (ext) =>
  result.outputFiles.find((x) => x.path.endsWith(ext)).text;
const css = extract(".css").replace("/base.svg", svg("base"));
const licenses = [
  "@fontsource/rajdhani",
  "@fontsource/ibm-plex-mono",
  "@fontsource/inter",
  "react",
  "react-dom",
  "luxon",
  "lucide-react",
  "react-router",
  "react-router-dom",
]
  .map((x) => {
    try {
      return read("node_modules/" + x + "/LICENSE");
    } catch {
      return x;
    }
  })
  .join("\n");
writeFileSync(
  "../Esercitazione.html",
  `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:;"><title>PROTOCOLLO F · Esercitazione</title><style>body{margin:0;background:#0d1214}${css}</style><div id="root"></div><script>${extract(".js").replaceAll("</script", "<\\/script")}</script><!--${licenses.replaceAll("--", "—")}--></html>`,
);
