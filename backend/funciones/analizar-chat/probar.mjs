import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { handler } from "./handler.mjs";

const ejemploUrl = new URL("../../../docs/ejemplos/analizar-chat.json", import.meta.url);
const ejemplo = JSON.parse(await readFile(fileURLToPath(ejemploUrl), "utf8"));
const respuesta = await handler({ body: JSON.stringify(ejemplo.peticion) });

console.log(JSON.stringify({
  statusCode: respuesta.statusCode,
  body: JSON.parse(respuesta.body),
}, null, 2));
