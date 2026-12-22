import { writeFileSync } from "node:fs";
import { z } from "zod";
import { reads, routes } from "./domain";
const operations: Record<string, z.ZodType | undefined> = {
  ...routes,
  "POST auth/login": z.strictObject({
    pin: z.string().regex(/^\d{8}$/),
    challenge: z.string().max(2048),
  }),
  "POST telegram/webhook": z.object({
    callback_query: z.object({
      id: z.string(),
      data: z.string(),
      from: z.object({ id: z.number() }),
      message: z.object({
        message_id: z.number(),
        chat: z.object({ id: z.number() }),
      }),
    }),
  }),
};
for (const path of [...reads, "health"]) operations["GET " + path] = undefined;
const paths: any = {};
const content = (schema: any) => ({ "application/json": { schema } });
for (const [key, body] of Object.entries(operations)) {
  const [method, path] = key.split(" "),
    url = "/api/" + path.replace(":id", "{id}");
  const webhook = path === "telegram/webhook",
    login = path === "auth/login",
    open = login || path === "health";
  const parameters = [];
  if (path.includes(":id"))
    parameters.push({
      in: "path",
      name: "id",
      required: true,
      schema: { type: "string" },
    });
  if (body && !webhook && !open)
    parameters.push({
      in: "header",
      name: "Idempotency-Key",
      required: true,
      schema: { type: "string", format: "uuid" },
      description:
        "UUID stabile per operazione, uguale a requestId per il consumo.",
    });
  const responses: any = {
    200: {
      description: "Operazione riuscita",
      content: content(
        login
          ? { type: "object", properties: { token: { type: "string" } } }
          : webhook || open
            ? { type: "object", properties: { ok: { type: "boolean" } } }
            : {
                type: "object",
                required: ["data", "now"],
                properties: {
                  now: { type: "integer" },
                  data: {
                    type: ["object", "array"],
                    description: body
                      ? "Esito, eventuale ID o PIN alla sola prima emissione"
                      : "Risorsa o elenco autorizzato",
                  },
                },
              },
      ),
    },
  };
  for (const code of [400, 401, 403, 404, 409, 413, 429, 503])
    responses[code] = {
      description: "PF_" + code,
      content: content({
        type: "object",
        properties: {
          code: { const: "PF_" + code },
          message: { type: "string" },
        },
      }),
    };
  paths[url] ??= {};
  paths[url][method.toLowerCase()] = {
    tags: [path.split("/")[0]],
    security: open ? [] : webhook ? [{ Telegram: [] }] : [{ Firebase: [] }],
    parameters,
    requestBody: body
      ? {
          required: true,
          content: content(z.toJSONSchema(body)),
          description: "Massimo 16384 byte",
        }
      : undefined,
    responses,
  };
}
writeFileSync(
  "openapi.json",
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: { title: "PROTOCOLLO F", version: "1.0.0" },
      components: {
        securitySchemes: {
          Firebase: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "Firebase ID Token",
          },
          Telegram: {
            type: "apiKey",
            in: "header",
            name: "X-Telegram-Bot-Api-Secret-Token",
          },
        },
      },
      paths,
    },
    null,
    2,
  ),
);
