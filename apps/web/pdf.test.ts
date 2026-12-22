import { it, expect } from "vitest";
import { certificate } from "./pdf";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import jsQR from "jsqr";
import { PNG } from "pngjs";
it("multipagina, QR senza PIN e tagliando", () => {
  const v = {
    name: "Alfa",
    owner: "OP-TEST",
    id: "PF-TEST",
    from: 0,
    issued: 0,
    until: 31536000000,
    dedication: "Prova",
  };
  const url = "https://example.org/protocollo-f/";
  const folder = mkdtempSync(tmpdir() + "/pf-");
  const pdf = certificate([v, v], url, true);
  expect(pdf.getNumberOfPages()).toBe(4);
  const pin = "0173" + "2096";
  const file = folder + "/print.pdf";
  certificate([v], url, false, pin).save(file);
  execFileSync(
    "pdftoppm",
    ["-singlefile", "-scale-to", "1300", "-png", file, folder + "/page"],
    { stdio: "ignore" },
  );
  const image = PNG.sync.read(readFileSync(folder + "/page.png"));
  expect(
    jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data,
  ).toBe(url);
  expect(
    execFileSync("pdftotext", [file, "-"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).replace(/\s/g, ""),
  ).toContain(pin);
});
