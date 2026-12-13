import { handler } from "./handler.mjs";

const respuesta = await handler({});
console.log(JSON.stringify({
  statusCode: respuesta.statusCode,
  body: JSON.parse(respuesta.body),
}, null, 2));
