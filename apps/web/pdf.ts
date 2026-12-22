import { jsPDF } from "jspdf";
import QR from "qrcode";
import { DateTime } from "luxon";
const date = (t: number) =>
  DateTime.fromMillis(t, { zone: "Europe/Rome" }).toFormat("dd.MM.yyyy");
export function certificate(
  rows: any[],
  url: string,
  low = false,
  pin?: string,
) {
  const doc = new jsPDF("l", "mm", "a4");
  const qr = QR.create(url, { errorCorrectionLevel: "M" }).modules;
  const green = "#334638",
    red = "#9d2820",
    gold = "#987538";
  function line(
    s: string,
    x: number,
    y: number,
    size: number,
    color = green,
    font = "helvetica",
    style = "normal",
    width = 190,
  ) {
    doc.setTextColor(color).setFont(font, style).setFontSize(size);
    doc
      .setFontSize(
        Math.min(size, (size * width) / Math.max(1, doc.getTextWidth(s))),
      )
      .text(s, x, y);
  }
  rows.forEach((v, i) => {
    if (i) doc.addPage();
    doc
      .setLineWidth(0.25)
      .setDrawColor(green)
      .setLineDashPattern([2, 1], 0)
      .rect(14, 14, 210, 148)
      .rect(230, 14, 54, 148)
      .setLineDashPattern([], 0);
    doc
      .setLineWidth(0.6)
      .rect(17, 17, 204, 142)
      .setDrawColor(gold)
      .rect(19, 19, 200, 138);
    if (!low) doc.setFillColor(green).rect(20, 20, 198, 21, "F");
    line(
      "PROTOCOLLO F",
      25,
      34,
      25,
      low ? green : "#ffffff",
      "helvetica",
      "bold",
    );
    line(
      "FERS   /   USO RISERVATO",
      145,
      33,
      12,
      low ? red : "#f5d783",
      "courier",
      "bold",
    );
    line(
      "AUTORIZZAZIONE ALLA MOBILITAZIONE STRAORDINARIA",
      25,
      50,
      12,
      red,
      "courier",
      "bold",
    );
    line(v.name, 25, 63, 24, green, "times", "bold", 136);
    line("Operatore " + v.owner, 25, 70, 9, green, "courier");
    line("Documento " + v.id, 25, 75, 9, green, "courier");
    line(
      "Emissione " +
        date(v.issued) +
        "     Validità " +
        date(v.from) +
        " - " +
        date(v.until - 1) +
        " inclusi",
      25,
      84,
      10,
    );
    line(
      "01 FAVORE PERSONALE     /     REPERIBILITÀ 24 H SU 24",
      25,
      92,
      11,
      green,
      "courier",
      "bold",
    );
    doc.setFont("times", "italic").setFontSize(11);
    doc
      .splitTextToSize(v.dedication.replace(/\s+/g, " "), 134)
      .forEach((s: string, j: number) =>
        line(s, 25, 100 + j * 5, 11, green, "times", "italic", 134),
      );
    const cell = 33 / qr.size;
    doc.setFillColor("#000000");
    for (let r = 0; r < qr.size; r++)
      for (let c = 0; c < qr.size; c++)
        if (qr.get(r, c))
          doc.rect(
            177 + cell * c,
            59 + cell * r,
            cell + 0.01,
            cell + 0.01,
            "F",
          );
    line(url, 169, 100, 8, green, "helvetica", "normal", 46);
    line(
      "Scansiona il QR, installa l’app se vuoi e accedi con il PIN. Premi il pulsante rosso, descrivi la missione e conferma.",
      25,
      120,
      9,
    );
    line(
      "UN FAVORE. UN’ATTIVAZIONE. UN ANNO.",
      25,
      139,
      14,
      red,
      "courier",
      "bold",
    );
    line("Il comandante", 176, 133, 10);
    line("Francesco", 174, 144, 20, green, "times", "italic");
    line("Regolamento ufficiale sul retro   /   PF - 01", 25, 151, 9);
    line("PROTOCOLLO F", 235, 32, 14, green, "helvetica", "bold");
    line("ACCESSO RISERVATO", 235, 41, 11, red, "courier", "bold");
    line(v.name, 235, 58, 14, green, "times", "bold", 44);
    line(
      pin ? pin.slice(0, 4) + " " + pin.slice(4) : "____ ____",
      235,
      76,
      19,
      green,
      "courier",
      "bold",
    );
    doc
      .setFont("helvetica", "normal")
      .setFontSize(10)
      .text(
        "Conserva il codice in un luogo sicuro. Non condividerlo con personale non autorizzato. Scansiona il QR del certificato e inserisci il tuo PIN.",
        235,
        95,
        { maxWidth: 43 },
      );
    doc.addPage();
    line(
      "REGOLAMENTO UFFICIALE DI MOBILITAZIONE",
      84,
      40,
      17,
      green,
      "courier",
      "bold",
    );
    [
      "Il voucher autorizza una singola richiesta di favore personale.",
      "Il sistema è attivabile a qualsiasi ora del giorno e della notte.",
      "La missione può riguardare qualsiasi favore ragionevole e realizzabile.",
      "Il diritto di mobilitazione ha validità annuale.",
      "Una volta utilizzato, il voucher si considera esaurito.",
      "L’unità Francesco si impegna a intervenire nel minor tempo ragionevolmente possibile.",
      "Il presente protocollo non sostituisce i servizi pubblici di emergenza.",
    ].forEach((s, j) =>
      line(
        "0" + (j + 1) + "   " + s,
        84,
        58 + 12 * j,
        11,
        j === 6 ? red : green,
      ),
    );
  });
  return doc;
}
