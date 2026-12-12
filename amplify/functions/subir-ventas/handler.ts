// =====================================================================
// subir-ventas · POST /subir-ventas
// ---------------------------------------------------------------------
// La app lee el Excel o CSV de la tienda y manda las filas en JSON.
// Esta Lambda revisa cada fila y, si el modo es "confirmar", guarda
// las filas buenas como un archivo CSV en S3 (carpeta vendemas/ventas/).
// Athena lee esa carpeta, así que las ventas nuevas aparecen solas.
// =====================================================================

import type { APIGatewayProxyHandlerV2 } from "aws-lambda";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";

const s3 = new S3Client({});
const LIMITE_FILAS = 5000;

// Columnas en el MISMO orden que datos/ventas.csv (Athena las lee por posición)
const COLUMNAS = ["venta_id", "fecha", "dia_semana", "cliente_id", "producto_id",
  "cantidad", "precio_unitario", "total", "canal"];
const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const CANALES = ["local", "whatsapp"];