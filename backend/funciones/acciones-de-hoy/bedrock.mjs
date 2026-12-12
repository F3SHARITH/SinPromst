import { Sha256 } from "@aws-crypto/sha256-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { HttpRequest } from "@smithy/protocol-http";
import { SignatureV4 } from "@smithy/signature-v4";

const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-2";
const HOST = `bedrock-mantle.${REGION}.api.aws`;
const ENDPOINT = `https://${HOST}/v1/chat/completions`;
const MODELO_PRINCIPAL = process.env.BEDROCK_MODEL || "openai.gpt-oss-120b";
const MODELO_RESPALDO = process.env.BEDROCK_FALLBACK_MODEL || "google.gemma-3-27b-it";

const firmador = new SignatureV4({
  credentials: fromNodeProviderChain(),
  region: REGION,
  service: "bedrock",
  sha256: Sha256,
});

async function completar(mensajes, modelo) {
  const cuerpo = JSON.stringify({
    model: modelo,
    messages: mensajes,
    max_completion_tokens: 600,
  });
  const peticion = new HttpRequest({
    method: "POST",
    protocol: "https:",
    hostname: HOST,
    path: "/v1/chat/completions",
    headers: { "Content-Type": "application/json", host: HOST },
    body: cuerpo,
  });
  const firmada = await firmador.sign(peticion);
  const respuesta = await fetch(ENDPOINT, {
    method: "POST",
    headers: firmada.headers,
    body: cuerpo,
    signal: AbortSignal.timeout(30_000),
  });

  if (!respuesta.ok) throw new Error(`Bedrock respondió ${respuesta.status}.`);
  const datos = await respuesta.json();
  const contenido = datos.choices?.[0]?.message?.content;
  if (typeof contenido !== "string" || !contenido.trim()) {
    throw new Error("Bedrock devolvió una respuesta vacía.");
  }
  return contenido;
}

/** Consulta el modelo principal y usa el modelo de respaldo si falla. */
export async function preguntarIA(mensajes) {
  try {
    return await completar(mensajes, MODELO_PRINCIPAL);
  } catch (errorPrincipal) {
    try {
      return await completar(mensajes, MODELO_RESPALDO);
    } catch {
      throw errorPrincipal;
    }
  }
}
