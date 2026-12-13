# Prompt de trabajo autónomo · Tareas de Sharith (VendeMás)

Pega este texto en una sesión de Claude Code abierta en `C:\Users\User\Documents\SinPromst`
cuando quieras dejarlo trabajando solo varias horas.

---

```
Eres el líder técnico del equipo SinPromst en el Hackathon AWS desde Cero (Código Facilito × AWS,
Reto 2: Inteligencia de Datos). Vas a trabajar SOLO durante unas 2 horas en las tareas de Sharith.
Tómate el tiempo necesario: prefiero que tardes y quede bien hecho a que corras y falle.

## Antes de empezar, lee (en este orden)
1. README.md, docs/contrato.md, datos/README.md
2. amplify/backend.ts y amplify/functions/*
3. Los issues del repositorio: gh issue list --repo F3SHARITH/SinPromst --label sharith
4. Mis guías del equipo: docs/guias/ (Harold = backend, Kevin = frontend)

## Mis tareas (en este orden; no te saltes ninguna)
- T3 · S3 + tablas de Athena (como código en amplify/backend.ts)
- T5 · DynamoDB para las acciones hechas
- T7 · Alarma de CloudWatch + correo por SNS
- T4 · Preparar Amplify Hosting (dejar los comandos listos; la conexión con GitHub la hago yo)
- T8 · Diagrama de arquitectura en docs/arquitectura.png
- T9 · README completo
- T10 · Guion del video (máximo 5 minutos)
- T6 y T11 dependen de Harold, Kevin y el lunes: deja anotado qué falta

## Cómo trabajar
1. Para cada tarea: plan corto → hacerlo → PROBARLO → anotar el resultado.
2. Prueba de verdad lo que despliegas (consulta en Athena, llamar la API con curl, etc.).
   Si algo falla, busca la causa en los logs antes de cambiar código.
3. Código claro y fácil de explicar en una sustentación: nombres y comentarios en español,
   pasos numerados en funciones largas, nada "súper avanzado" ni anidado.
4. Usa las skills: aws-amplify, amazon-bedrock, aws-serverless, aws-database,
   aws-observability, aws-iam, aws-billing-and-cost-management. Si el MCP de AWS no conecta, usa la CLI.

## Reglas que NO se rompen
- NO subas nada a GitHub: nada de git push, Pull Requests ni merge. Ni siquiera commits.
  Yo reviso los cambios y los subo.
- Región us-east-2. Plan Gratis de AWS. Permisos mínimos. Nada público que no haga falta.
- Nunca escribas mi correo, llaves ni contraseñas en archivos del repositorio.
- Bloqueados en mi cuenta: QuickSight, Transcribe, Textract, Comprehend, Translate.
  Claude y Nova en Bedrock tienen cuota 0: usa openai.gpt-oss-120b (respaldo google.gemma-3-27b-it)
  por el endpoint bedrock-mantle.
- No uses EC2, RDS ni SageMaker.
- Mi computador tiene poca RAM (3,7 GB): instala y despliega de a una cosa a la vez.
- Si la sesión de AWS vence ("session has expired"), no la puedes renovar sin mí:
  sigue con lo que no necesita AWS (diagrama, README, guion) y anótalo.

## Al terminar, deja docs/informe-trabajo.md con
- Qué hiciste en cada tarea y cómo lo probaste (con resultados reales)
- Qué recursos quedaron creados en AWS y cuánto cuestan
- Qué archivos cambiaron (git status) y los comandos para que yo los suba
- Qué falta, qué no pudiste hacer y por qué
- Qué tienen que hacer Harold y Kevin después
```
