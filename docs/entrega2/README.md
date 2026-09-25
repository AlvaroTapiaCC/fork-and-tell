# Entrega 2 — Fork & Tell PWA

> Completa los campos marcados con `TODO` antes de entregar: son datos que
> solo el equipo puede llenar (integrantes, dispositivo de prueba, evidencia).

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell (reseñas de platos con foto, feed, offline y Web Push)
* **Grupo:** 18
* **Integrantes:** TODO (nombres completos)

## 2. Plataforma evaluada

* **Plataforma elegida:** Android
* **Dispositivo (marca y modelo):** TODO
* **Versión de Android:** TODO
* **Navegador y versión usados para instalar la PWA:** TODO (Chrome/Edge recomendado)
* **Procedimiento de instalación:** TODO (ej. "Chrome → menú ⋮ → Instalar app" o el banner de instalación automático)

## 3. Cómo ejecutar el proyecto

Requiere Docker y Docker Compose.

```console
cp .env.example .env
# Edita .env y completa VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (ver sección 6)
docker compose up --build
```

Abre `http://localhost:5173` (o `https://localhost:5173` con `LOCAL_TLS=true`,
ver `backend/README.md#https-local-y-acceso-desde-un-teléfono` para probar
desde un teléfono Android en la misma red). Cuentas de demostración
(`SEED_DEMO_DATA=true`): `demo@example.com` / `demo2@example.com`, password
`demo-password`.

### Variables de entorno relevantes

Documentadas en `.env.example` (raíz del repo). Docker Compose carga `.env`
automáticamente. Las nuevas para esta
entrega son:

| Variable | Descripción |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Clave pública VAPID, enviada al frontend para crear la suscripción Push. |
| `VAPID_PRIVATE_KEY` | Clave privada VAPID. Solo vive en el backend/entorno; nunca en el repo. |
| `VAPID_SUBJECT` | Contacto exigido por la especificación VAPID (`mailto:` o URL). |

## 4. Instalación de la PWA en Android

1. Abre la URL del gateway (HTTPS si se prueba desde el teléfono; `localhost`
   basta en el mismo computador) en Chrome/Edge para Android.
2. Inicia sesión con una cuenta de demostración para que el manifest y el
   service worker terminen de registrarse sobre contenido real.
3. Usa el menú del navegador → "Instalar aplicación" (o el banner automático
   de instalación que Chrome puede mostrar).
4. Abre Fork & Tell desde el ícono agregado a la pantalla de inicio y confirma que
   se abre en modo standalone (sin la barra de direcciones del navegador).

TODO: agregar capturas/video del proceso de instalación en el dispositivo declarado.

## 5. Cómo probar el modo offline

1. Con sesión iniciada, espera a que el feed cargue correctamente (esto
   dispara la persistencia en IndexedDB, ver sección 7).
2. Cierra la PWA instalada.
3. Activa el modo avión o desactiva Wi-Fi/datos en el dispositivo.
4. Reabre la PWA: debe mostrar la copia guardada del feed en modo de solo
   lectura, con un aviso de que puede estar desactualizada, y el indicador de
   conectividad en "Sin conexión".
5. Confirma que el formulario de reseña queda deshabilitado mientras no hay
   conexión.

TODO: agregar capturas del feed offline y del indicador de conectividad.

## 6. Configurar Web Push (VAPID)

Cada grupo genera su propio par de claves; el comando exacto está documentado
como comentario en `.env.example`. Resumen:

```console
cd backend
uv sync --group dev   # o usa el entorno que prefieras con pywebpush instalado
uv run python -c "
from py_vapid import Vapid02, b64urlencode
from cryptography.hazmat.primitives import serialization
v = Vapid02(); v.generate_keys()
priv = v.private_key.private_numbers().private_value.to_bytes(32, 'big')
pub = v.public_key.public_bytes(
    serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
print('VAPID_PUBLIC_KEY=' + b64urlencode(pub))
print('VAPID_PRIVATE_KEY=' + b64urlencode(priv))
"
```

Copia ambas líneas a `.env`. El mismo par debe mantenerse entre
ejecuciones: regenerarlo invalida todas las suscripciones ya registradas en el
backend (quedarían apuntando a una clave pública que el navegador ya no
reconoce).

### Procedimiento para probar el flujo completo

1. Inicia sesión como `demo@example.com` en una instalación/perfil A.
2. Inicia sesión como `demo2@example.com` en una instalación/perfil B
   (idealmente la PWA instalada en el dispositivo Android declarado).
3. En **ambas** instalaciones, presiona "Activar notificaciones" y concede el
   permiso cuando el navegador lo solicite.
4. Cierra completamente la instalación B (no solo la pestaña: la app
   instalada debe quedar cerrada).
5. Desde A, publica una reseña (foto + texto).
6. B debe recibir una notificación del sistema aunque la app esté cerrada; A
   no recibe notificación de su propia reseña.
7. Toca la notificación en B: debe abrir/enfocar Fork & Tell en la vista de esa
   reseña específica.

TODO: agregar evidencia (capturas o video público) de la notificación
recibida con la app receptora cerrada, y del click abriendo la reseña.

## 7. Estrategia de caché e IndexedDB

* **Cache Storage** (`frontend/public/sw.js`) solo guarda el app shell:
  `/`, `/index.html`, `/manifest.webmanifest` se precachean en `install`;
  el resto de los assets estáticos (JS/CSS con hash de Vite, íconos) se
  cachean la primera vez que se piden y se sirven desde caché en visitas
  posteriores. Las peticiones a `/api/*` nunca se interceptan ni se
  cachean aquí.
* **IndexedDB** (`frontend/src/offline-db.js`, base `fork-and-tell-offline`) guarda
  como máximo la copia de **un** usuario a la vez:
  * `feedSnapshot` (un registro): `userId`, `userHandle`, `items` (el feed tal
    como lo devuelve `GET /api/v1/feed`) y `updatedAt`.
  * `feedPhotos`: un blob por foto (`id` = id de la foto), descargado desde
    `photo.content_url` al momento de guardar el feed.
  * Cada `save()` limpia ambos object stores antes de escribir, por lo que
    cambiar de usuario o cerrar sesión nunca deja mezclada la copia anterior.
    El logout y una sesión no confirmada (`401`) llaman a `clear()`.

## 8. Ciclo de la suscripción Push

| Responsable | Qué hace |
| --- | --- |
| Frontend (`src/push.js`) | Botón explícito → revisa `Notification.permission` → pide permiso solo si está en `default` → crea la suscripción con `PushManager.subscribe()` usando la clave VAPID pública → la registra en el backend. Estados: no soportado, comprobando, permiso sin solicitar, permiso concedido sin suscripción, creando suscripción, suscripción pendiente de confirmación, activa (confirmada por el backend), rechazado y error reintentable. Al abrir la app solo muestra "activa" si el backend confirma la suscripción para el usuario actual (`/lookup`). En logout, elimina la suscripción en el backend y desuscribe el navegador; si el backend informa que la sesión ya no existe, solo desuscribe el navegador. |
| Service worker (`public/sw.js`) | Escucha `push` y muestra la notificación con `showNotification()` (con `tag` por reseña y un payload de respaldo si no se puede leer). En `notificationclick`, si hay una ventana de la app la enfoca y le envía un `postMessage` para que muestre la reseña; si no, abre una ventana nueva en `/reviews/{id}`. |
| Backend (`app/api/push.py`, `app/services/push.py`) | Persiste la suscripción (idempotente por `endpoint`), expone la clave pública VAPID, y tras crear una reseña notifica a todas las suscripciones activas excepto la del autor usando `pywebpush`, con `TTL` de 12 h (para que el push service no descarte el mensaje si el dispositivo está inactivo) y timeout de 10 s por envío. Una suscripción que responde `404`/`410` se elimina; los errores transitorios solo se registran en el log. |

## 9. Endpoints implementados en esta entrega

Contrato completo en `/docs` (OpenAPI). Resumen sin datos sensibles:

* `GET /api/v1/feed` — feed paginado por cursor (ya provisto).
* `GET /api/v1/reviews/{id}` — detalle de una reseña (ya provisto).
* `POST /api/v1/reviews` — crea una reseña con foto (ya provisto; ahora
  también dispara el envío de Web Push).
* `GET /api/v1/push/public-key` → `{ "public_key": "..." }`.
* `POST /api/v1/push/subscriptions` — body `{ "endpoint": "...", "keys": { "p256dh": "...", "auth": "..." } }`, `204 No Content`. Idempotente por `endpoint`.
* `POST /api/v1/push/subscriptions/lookup` — body `{ "endpoint": "..." }` →
  `{ "active": true | false }`. Indica si esa suscripción está registrada para
  el usuario de la sesión. Es `POST` para que el endpoint (dato sensible) no
  viaje en la URL.
* `DELETE /api/v1/push/subscriptions` — body `{ "endpoint": "..." }`, `204 No Content`.

## 10. Resultado de las pruebas

Ejecutado durante el desarrollo de esta entrega:

```console
docker compose --profile test up --build --abort-on-container-exit --exit-code-from backend-tests test-db backend-tests
# 104 passed (incluye integración con PostgreSQL)

cd frontend && npm test
# 50 passed

cd frontend && npm run build
# build de producción sin errores; manifest, sw.js e íconos quedan en dist/
```

La verificación manual en Android queda pendiente de ejecutar en el entorno
del equipo (ver sección 11).

TODO: pegar aquí el resultado real de `docker compose --profile test up ...`
y de los 13 escenarios de verificación mínima del enunciado.

## 11. Problemas y restricciones conocidas

* Este entorno de desarrollo no tuvo Docker Desktop disponible de forma
  continua ni un dispositivo Android físico; el código se verificó con la
  suite automatizada (backend y frontend) y con `npm run build`, pero **la
  instalación real en Android, el modo offline en el dispositivo y el flujo
  Web Push extremo a extremo (dos instalaciones reales) deben verificarse
  manualmente por el equipo** siguiendo las secciones 4-6 antes de entregar.
* TODO: agregar aquí cualquier limitación específica que encuentren en su
  combinación de dispositivo/navegador Android (por ejemplo, restricciones de
  batería que Android pueda imponer a las notificaciones en segundo plano).

## 12. Declaración de uso de inteligencia artificial generativa

Gran parte del código de esta entrega (backend de Web Push, controladores del
frontend para feed/reseñas/offline/push, manifest, service worker y esta
documentación) fue generado con **Claude Code** (Anthropic), siguiendo el plan
en `docs/entrega2/PLAN.md` y las instrucciones de `CLAUDE.md` del repositorio.
El equipo revisó el resultado, ejecutó las pruebas automatizadas indicadas en
la sección 10 y es responsable de completar la verificación manual en Android
(secciones 4-6) antes de la entrega.
