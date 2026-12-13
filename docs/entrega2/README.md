# Entrega 2 — Fork & Tell PWA

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell (reseñas de platos con foto, feed, offline y Web Push)
* **Grupo:** 18
* **Integrantes:** Erik Eckell y Alvaro Tapia

## 2. Plataforma evaluada

* **Plataforma elegida:** iOS
* **Dispositivo (marca y modelo):** iPhone 15 Pro
* **Versión de iOS:** 26.6.1
* **Navegador y versión usados para instalar la PWA:** Safari 26.6.1
* **Procedimiento de instalación:** Safari -> Compartir -> Ver mas -> Agregar a pantalla de inicio.

## 3. Cómo ejecutar el proyecto

Requiere Docker, Docker Compose y `mkcert` (para el certificado HTTPS local).

### 1. Variables de entorno

```console
cp .env.example .env
# Edita .env y completa VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (ver sección 6)
# y VAPID_SUBJECT con un correo real del grupo (mailto:...)
```

Docker Compose carga `.env` automáticamente. Las guías de
`backend/docs/platforms` mencionan un `.env.local` con `--env-file`; en este
repositorio esa configuración quedó unificada en `.env`, por lo que no se
necesita ese flag.

### 2. Certificado HTTPS local

Con `LOCAL_TLS=true` (valor por defecto de `.env.example`) el gateway sirve la
aplicación solo por HTTPS y **no arranca** sin un certificado en `certs/`
(el log muestra `LOCAL_TLS=true requiere certs/local.pem y certs/local-key.pem`).
El certificado no se versiona: cada integrante lo genera en su equipo.

```console
# Windows (sin permisos de administrador):  winget install FiloSottile.mkcert
# macOS:                                    brew install mkcert
mkcert -install                     # crea la CA local y la marca como confiable

# Desde la raíz del repo, reemplazando <TU_IP_LAN> por la IPv4 LAN del
# equipo (ipconfig en Windows, ip addr en Linux/macOS):
.\scripts\create-local-certificate.ps1 <TU_IP_LAN>     # Windows
./scripts/create-local-certificate.sh <TU_IP_LAN>      # Linux/macOS
```

El certificado incluye además `localhost`, `127.0.0.1` y `::1`.

### 3. Levantar el stack

```console
docker compose up --build
```

El frontend se sirve desde su **build de producción** (`npm run build` +
`vite preview`), por lo que cualquier cambio en `frontend/` requiere volver a
ejecutar `docker compose up --build -d frontend`.

Abre `https://localhost:5173` y verifica el backend:

```console
curl https://localhost:5173/healthz          # {"status":"ok"}
# En Windows: curl.exe --ssl-no-revoke https://localhost:5173/healthz
```

### 4. Acceso desde el iPhone

Se usó un **dev tunnel de VS Code**, que publica el gateway bajo una URL
`https://*.devtunnels.ms` con un certificado válido, sin instalar la CA de
`mkcert` en el teléfono:

1. En VS Code, pestaña **Ports** → **Forward a Port** → `5173`.
2. Clic derecho sobre el puerto → **Port Visibility → Public** (si queda
   privado, solo puede entrar la cuenta de GitHub que lo creó).
3. Si el túnel responde con error al abrirlo, clic derecho → **Change Port
   Protocol → HTTPS**, porque el gateway escucha HTTPS en ese puerto.
4. La primera vez, el navegador muestra un aviso de Microsoft sobre el túnel:
   presionar **Continue**.

El túnel expone la aplicación con las cuentas de demostración a quien tenga la
URL; debe cerrarse (o volver a privado) al terminar las pruebas. Alternativa
sin túnel: usar la IPv4 LAN del certificado e instalar la CA de `mkcert` en el
dispositivo, según `backend/docs/platforms/ios.md`.

### Cuentas de demostración

Disponibles con `SEED_DEMO_DATA=true` (activado en `docker-compose.yml`), todas
con password `demo-password`:

| Cuenta | Uso en las pruebas |
| --- | --- |
| `demo@example.com` (`@demo`) | Receptor de notificaciones. Sigue a `@demo2` y a un restaurante, por lo que su feed tiene contenido. |
| `demo2@example.com` (`@demo2`) | Autor de las reseñas. No sigue a nadie en el seed, por lo que su feed está vacío. |
| `empty@example.com` (`@empty`) | Cuenta sin actividad en el feed. |

### Variables de entorno relevantes

Documentadas en `.env.example` (raíz del repo). Las nuevas para esta entrega
son:

| Variable | Descripción |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Clave pública VAPID, enviada al frontend para crear la suscripción Push. |
| `VAPID_PRIVATE_KEY` | Clave privada VAPID. Solo vive en el backend/entorno; nunca en el repo. |
| `VAPID_SUBJECT` | Contacto exigido por la especificación VAPID (`mailto:` o URL). |

Otras variables usadas para servir la PWA por HTTPS:

| Variable | Valor usado | Descripción |
| --- | --- | --- |
| `LOCAL_TLS` | `true` | El gateway sirve HTTPS con el certificado de `certs/`. |
| `COOKIE_SECURE` | `true` | La cookie de sesión solo viaja por HTTPS. |
| `GATEWAY_HTTPS_PORT` | `5173` | Puerto HTTPS publicado por el gateway. |
| `GATEWAY_HTTP_PORT` | `5174` | Reservado por Compose; nginx no lo escucha en modo TLS. |

## 4. Instalación de la PWA en iOS

Requiere iOS 16.4 o superior: desde esa versión Safari admite Web Push, y
solo para aplicaciones agregadas a la pantalla de inicio.

1. Abre en **Safari** la URL del túnel (sección 3.4) y presiona **Continue**
   en el aviso de devtunnels si aparece.
2. Presiona **Compartir** → **Ver más** → **Agregar a pantalla de inicio**,
   confirma el nombre "Fork & Tell" y presiona **Agregar**. iOS no muestra un
   aviso automático de instalación: este es el único camino.
3. Abre Fork & Tell desde el ícono agregado a la pantalla de inicio y confirma
   que se abre en modo standalone (sin la barra de direcciones ni los
   controles de Safari).
4. Inicia sesión **dentro de la app instalada**. En iOS, la app de la pantalla
   de inicio no comparte cookies, caché ni IndexedDB con las pestañas de
   Safari, por lo que una sesión iniciada en Safari no se traslada.
5. Las notificaciones solo pueden activarse desde la app instalada; en una
   pestaña de Safari la tarjeta de notificaciones informa que el navegador no
   las admite y oculta el botón.

Evidencia: capturas del ícono en la pantalla de inicio y de la app abierta en
modo standalone en la [carpeta de evidencias](https://drive.google.com/drive/folders/1JF0ovDdS4Se2n2ytCMtmOFDMD1bcS1yE?usp=sharing).

## 5. Cómo probar el modo offline

### Reabrir la app sin conexión

1. Con sesión iniciada como `@demo`, espera el mensaje "Se cargaron N
   publicaciones." (esto dispara la persistencia en IndexedDB, ver sección 7).
2. Cierra la PWA desde el selector de apps.
3. Activa el modo avión y confirma que el Wi-Fi también quede apagado (iOS
   mantiene el Wi-Fi encendido en modo avión si antes se activó manualmente).
4. Reabre la PWA desde el ícono. Debe mostrar:
   * el indicador "Sin conexión: el contenido puede estar desactualizado.";
   * el feed desde la copia guardada, con el mensaje "Mostrando la copia
     guardada de @demo del <fecha>. Podría estar desactualizada." y sus
     fotografías (leídas desde IndexedDB);
   * sin formulario de reseña, restaurantes ni notificaciones, porque sin una
     sesión confirmada por el backend no se permiten escrituras.
5. Desactiva el modo avión: la app vuelve a verificar la sesión con el backend
   y recién entonces muestra el feed en vivo y las operaciones protegidas.

### Perder la conexión con la app abierta

Si la conexión se pierde mientras la app está abierta, la interfaz pasa al
mismo modo de solo lectura: oculta el formulario, los restaurantes y las
notificaciones, y muestra la copia guardada con el aviso de que puede estar
desactualizada. Además de los eventos `online`/`offline`, la conexión se
vuelve a revisar en `pageshow` y `visibilitychange`, porque iOS puede reanudar
una app suspendida sin entregar los eventos que ocurrieron mientras estaba en
segundo plano.

### Sin sesión previa

Una instalación en la que nunca se inició sesión muestra solo el app shell al
abrirse sin conexión, con el mensaje "Sin conexión. Necesitas conexión para
iniciar sesión." y sin contenido protegido.

Evidencia: captura del feed offline tras reabrir la app en modo avión en la
[carpeta de evidencias](https://drive.google.com/drive/folders/1JF0ovDdS4Se2n2ytCMtmOFDMD1bcS1yE?usp=sharing).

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

Si no se tiene `uv` instalado, el mismo script puede ejecutarse dentro del
contenedor del backend, que ya incluye `pywebpush`: desde la raíz del repo,
reemplaza las tres primeras líneas (`cd backend`, `uv sync` y
`uv run python -c "`) por `docker compose run --rm --no-deps --entrypoint python backend -c "`
(`--entrypoint` evita que el contenedor ejecute las migraciones y levante el
servidor antes del script).

Copia ambas líneas a `.env`. El mismo par debe mantenerse entre
ejecuciones: regenerarlo invalida todas las suscripciones ya registradas en el
backend (quedarían apuntando a una clave pública que el navegador ya no
reconoce).

### Procedimiento para probar el flujo completo

Se usan dos instalaciones independientes:

| Instalación | Cuenta | Rol |
| --- | --- | --- |
| **A**: PWA instalada en el iPhone | `demo@example.com` | Recibe la notificación |
| **B**: navegador en el computador | `demo2@example.com` | Publica la reseña |

1. Inicia sesión como `demo@example.com` en la instalación A.
2. Inicia sesión como `demo2@example.com` en la instalación B.
3. En **ambas** instalaciones, presiona "Activar notificaciones", concede el
   permiso cuando el navegador lo solicite y espera el mensaje "Las
   notificaciones están activas en esta instalación.".
4. Cierra completamente la instalación A desde el selector de apps del iPhone.
5. Desde B, publica una reseña (foto + texto).
6. A recibe una notificación del sistema ("Nueva reseña" / "Se publicó una
   reseña de <plato>") aunque la app esté cerrada; B no recibe notificación de
   su propia reseña.
7. Toca la notificación en A: abre Fork & Tell directamente en la vista de esa
   reseña. Si la app ya estaba abierta, la ventana existente se enfoca y
   muestra la reseña sin recargarse.

Evidencia: video de la notificación recibida con la app cerrada y del toque
que abre la reseña en la [carpeta de evidencias](https://drive.google.com/drive/folders/1JF0ovDdS4Se2n2ytCMtmOFDMD1bcS1yE?usp=sharing).

## 7. Estrategia de caché e IndexedDB

* **Cache Storage** (`frontend/public/sw.js`, caché `app-shell-vN`) solo
  guarda el app shell:
  * En `install` se precachean `/`, `/index.html`, `/manifest.webmanifest` y
    los íconos. Como Vite cambia el nombre de los bundles JS/CSS en cada
    build, sus URLs se leen desde el `index.html` recién cacheado y también se
    precachean; así la app puede abrirse offline justo después de instalarse.
  * **Navegación** (`mode: navigate`): primero la red y, si falla, el
    `index.html` cacheado. Así, con conexión siempre se obtiene la versión
    más reciente y, sin conexión, la app igual abre.
  * **Recursos estáticos** (`/assets/*`, `/icons/*`, el manifest): primero la
    caché y, si no están, la red. La búsqueda usa `ignoreVary: true` porque el
    servidor responde con `Vary: Origin` y Vite marca los bundles como
    `crossorigin`; sin esa opción los bundles no se encontraban offline.
  * Las peticiones a `/api/*`, `/healthz` y `/docs` nunca se interceptan ni se
    cachean: el JSON autenticado vive en IndexedDB.
* **Actualización del service worker**: al publicar una versión nueva se sube
  `CACHE_VERSION`. El worker nuevo se instala y queda en espera; la página
  detecta que hay uno instalado mientras otro la controla y le envía
  `SKIP_WAITING`. El worker nuevo se activa, borra las cachés de versiones
  anteriores y toma el control con `clients.claim()`, y la página se recarga
  al recibir `controllerchange`. Todas las pestañas se recargan juntas, por lo
  que nunca corre código de una versión con recursos de otra. La primera
  instalación no provoca recarga.
* **IndexedDB** (`frontend/src/offline-db.js`, base `fork-and-tell-offline`) guarda
  como máximo la copia de **un** usuario a la vez:
  * `feedSnapshot` (un registro): `userId`, `userHandle`, `items` (el feed tal
    como lo devuelve `GET /api/v1/feed`) y `updatedAt`.
  * `feedPhotos`: un blob por foto (`id` = id de la foto), descargado desde
    `photo.content_url` al momento de guardar el feed.
  * Cada `save()` limpia ambos object stores antes de escribir, por lo que
    cambiar de usuario o cerrar sesión nunca deja mezclada la copia anterior.
    El logout y una sesión no confirmada (`401`) llaman a `clear()`.
  * Al mostrar la copia offline, cada foto se presenta con un `blob:` URL
    creado desde IndexedDB; esas URLs se liberan al leer una copia nueva o al
    limpiar la base.

## 8. Ciclo de la suscripción Push

| Responsable | Qué hace |
| --- | --- |
| Frontend (`src/push.js`) | Botón explícito → revisa `Notification.permission` → pide permiso solo si está en `default` → crea la suscripción con `PushManager.subscribe()` usando la clave VAPID pública → la registra en el backend. Estados: no soportado, comprobando, permiso sin solicitar, permiso concedido sin suscripción, creando suscripción, suscripción pendiente de confirmación, activa (confirmada por el backend), rechazado y error reintentable. Al abrir la app solo muestra "activa" si el backend confirma la suscripción para el usuario actual (`/lookup`). En logout, elimina la suscripción en el backend y desuscribe el navegador; si el backend informa que la sesión ya no existe, solo desuscribe el navegador. |
| Service worker (`public/sw.js`) | Escucha `push` y muestra la notificación con `showNotification()` (con `tag` por reseña y un payload de respaldo si no se puede leer). En `notificationclick`, si hay una ventana de la app la enfoca y le envía un `postMessage` para que muestre la reseña; si no, abre una ventana nueva en `/reviews/{id}`. |
| Backend (`app/api/push.py`, `app/services/push.py`) | Persiste la suscripción (idempotente por `endpoint`), expone la clave pública VAPID, y tras crear una reseña notifica a todas las suscripciones activas excepto la del autor usando `pywebpush` (VAPID y cifrado `aes128gcm`), con `TTL` de 12 h (para que el push service no descarte el mensaje si el dispositivo está inactivo), `Urgency: high` (para que el push service lo entregue de inmediato en vez de esperar a que el dispositivo despierte) y timeout de 10 s por envío. El payload solo contiene título, texto, `reviewId` y la URL `/reviews/{id}`. Una suscripción que responde `404`/`410` se elimina; los errores transitorios solo se registran en el log. |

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

Los tres endpoints de `/push/subscriptions` obtienen el usuario desde la
cookie de sesión (nunca desde el body) y validan el origen de la petición,
igual que las demás escrituras del backend. Respuestas de error:

| Código | Cuándo |
| --- | --- |
| `401 Unauthorized` | No hay una sesión vigente. |
| `403 Forbidden` | La petición viene de un origen no confiable. |
| `422 Unprocessable Entity` | El body no cumple el esquema (endpoint o claves vacías o demasiado largas). |
| `503 Service Unavailable` | La base de datos no está disponible, o (en `/public-key`) las claves VAPID no están configuradas. |

El `endpoint` y las claves `p256dh`/`auth` no se escriben en los logs (un
envío fallido solo registra el código de estado o el tipo de error) y no
aparecen en las respuestas de error, salvo el `422` de validación de FastAPI,
que le devuelve al mismo cliente el valor inválido que él envió.

## 10. Resultado de las pruebas

### Pruebas automatizadas

```console
docker compose --profile test up --build --abort-on-container-exit --exit-code-from backend-tests test-db backend-tests
# 104 passed (incluye integración con PostgreSQL)

cd frontend && npm test
# 50 passed

cd frontend && npm run build
# build de producción sin errores; manifest, sw.js e íconos quedan en dist/
```

Las pruebas de Web Push del backend (`backend/tests/test_push.py`) cubren el
registro idempotente por `endpoint`, que cada usuario solo pueda borrar o
consultar sus propias suscripciones, la validación de origen, la exclusión del
autor, que un envío fallido no impida los demás, la eliminación de
suscripciones ante `404`/`410`, que un error de red no las elimine, y el uso
de TTL y timeout. Las del frontend (`frontend/tests/`) cubren los estados de
autenticación, feed, formulario de reseña (incluida la pérdida de conexión
durante el envío) y la máquina de estados de las notificaciones push.

### Verificación mínima

Se usaron dos usuarios y dos instalaciones independientes: la PWA instalada en
el iPhone (`@demo`, receptora) y el navegador o la app instalada en el
computador (`@demo2`, autora). Los escenarios que dependen del navegador
(DevTools, Cache Storage, IndexedDB) se verificaron en Chrome de escritorio;
los que corresponden a la plataforma declarada, en el iPhone.

| # | Escenario | Dónde | Resultado |
| --- | --- | --- | --- |
| 1 | La aplicación se instala y se abre en modo independiente | iPhone y Chrome escritorio | ✅ |
| 2 | Manifest, íconos y service worker se cargan sin errores | Chrome escritorio (DevTools → Application) | ✅ |
| 3 | Una versión nueva del service worker reemplaza a la anterior, elimina las cachés obsoletas y recarga la interfaz | Chrome escritorio (`app-shell-v4` → `v5`) | ✅ |
| 4 | Tras verificar la sesión y cargar el feed, la app se reabre sin conexión con la copia de ese usuario | iPhone (modo avión) y Chrome escritorio | ✅ |
| 5 | Una instalación sin sesión previa no expone contenido protegido offline | Chrome escritorio (tras borrar los datos del sitio) | ✅ |
| 6 | El contenido de un usuario no aparece al iniciar sesión con otra cuenta | Chrome escritorio (`@demo` → `@demo2`) | ✅ |
| 7 | Inicio y cierre de sesión y creación de reseñas informan que requieren conexión | Chrome escritorio e iPhone | ✅ |
| 8 | El permiso solo se pide al presionar el botón y si no hay decisión; si fue rechazado, la app sigue funcionando | App instalada en Chrome escritorio | ✅ |
| 9 | Activar notificaciones crea y registra la suscripción; repetirlo no produce duplicados | App instalada en Chrome escritorio (conteo en `push_subscriptions`) | ✅ |
| 10 | Al cerrar sesión se eliminan la suscripción local, su registro en el backend y el contenido persistido; al volver a entrar no se reactivan las notificaciones | App instalada en Chrome escritorio | ✅ |
| 11 | Un usuario crea una reseña y otro suscrito recibe la notificación con la PWA cerrada; el autor no la recibe | iPhone (receptor) y computador (autor) | ✅ |
| 12 | Seleccionar la notificación abre la reseña o enfoca la ventana existente y la dirige a ella | iPhone, con la app cerrada y con la app abierta en segundo plano | ✅ |
| 13 | Un endpoint inválido no impide notificar a las demás suscripciones | Backend (suscripción revocada en el navegador) | ✅ |

Detalle de cómo se comprobaron algunos escenarios:

* **3:** se cambió `CACHE_VERSION`, se reconstruyó el frontend y, al recargar,
  el worker nuevo se activó, Cache Storage quedó solo con la versión nueva y
  todas las pestañas se recargaron una vez.
* **4 y 5:** en Chrome se usó la opción *Offline* de DevTools; en Network, los
  bundles se sirven desde el service worker y solo fallan `/api/*` y
  `/healthz`. También se comprobó que, al volver la conexión, la sesión se
  vuelve a verificar, y que si la cookie de sesión ya no es válida la copia
  offline se elimina.
* **7:** cerrar sesión offline muestra "Cerrar sesión requiere conexión." sin
  cambiar nada; el formulario de reseña no está disponible sin conexión; iniciar
  sesión offline muestra "Sin conexión. Necesitas conexión para iniciar
  sesión.". La pérdida de conexión durante el envío está cubierta por las
  pruebas automatizadas.
* **9 y 10:** se contaron las filas de `push_subscriptions` por usuario antes
  y después de repetir el registro (el conteo no cambia, solo `updated_at`) y
  de cerrar sesión (baja en una).
* **13:** al revocar el permiso de notificaciones en Chrome quedó en el
  backend una suscripción cuyo endpoint ya no existía. Al publicar la
  siguiente reseña, la notificación llegó igual a la otra instalación y el
  push service respondió `410`, por lo que el backend eliminó esa fila.

Evidencias (capturas y video) en la
[carpeta de evidencias](https://drive.google.com/drive/folders/1JF0ovDdS4Se2n2ytCMtmOFDMD1bcS1yE?usp=sharing).

## 11. Problemas y restricciones conocidas

### iOS y Safari (plataforma declarada)

* **Web Push solo en la app instalada:** Safari admite Web Push desde iOS 16.4
  y únicamente para aplicaciones agregadas a la pantalla de inicio. En una
  pestaña de Safari la capacidad no existe y la app lo informa.
* **Instalación manual:** iOS no muestra un aviso de instalación; debe hacerse
  desde Compartir → Agregar a pantalla de inicio.
* **Almacenamiento separado de Safari:** la app instalada no comparte cookies,
  caché ni IndexedDB con las pestañas de Safari, por lo que hay que iniciar
  sesión dentro de ella aunque ya exista una sesión en Safari.
* **Sin gesto de recarga:** en modo standalone no existe la interfaz de Safari
  ni el gesto de deslizar hacia abajo para recargar. El feed se actualiza al
  abrir la app, al publicar una reseña y al recuperar la conexión.
* **Eventos de conexión al reanudar:** iOS puede reanudar una app suspendida
  sin entregar los eventos `online`/`offline` que ocurrieron mientras estaba
  en segundo plano. Se mitigó revisando `navigator.onLine` en `pageshow` y
  `visibilitychange` (sección 5).
* **Modo avión y Wi-Fi:** si el Wi-Fi se activó manualmente estando en modo
  avión, iOS lo mantiene encendido; para probar sin conexión hay que apagarlo
  explícitamente.

### Intento inicial con Android

La plataforma elegida inicialmente fue Android, en un teléfono Samsung con
Chrome. La instalación, el modo offline y el resto de los flujos funcionaron,
pero las notificaciones solo llegaban mientras Chrome estaba abierto (aunque
fuera sin pestañas): con Chrome cerrado quedaban retenidas hasta volver a
abrirlo. Además, aparecían solo como ícono en la barra de estado, sin ventana
emergente. El comportamiento no cambió al agregar `Urgency: high` en el
backend ni al ajustar las opciones de batería, suspensión de apps y
notificaciones del teléfono. No se llegó a confirmar la causa; probablemente
se debe a las restricciones que la capa de personalización de Samsung sobre
Android impone a las apps en segundo plano. Por ese motivo la verificación y
las evidencias se realizaron en iOS, donde la notificación llegó de inmediato
con la app y Safari cerrados.

### Chrome de escritorio

Chrome en Windows solo recibe notificaciones mientras su proceso sigue en
ejecución. Con todas sus ventanas cerradas no llegan, salvo que esté activada
la opción de seguir ejecutando aplicaciones en segundo plano.

### Entorno de desarrollo

* **Certificado local obligatorio:** con `LOCAL_TLS=true` el gateway no arranca
  sin `certs/local.pem` y `certs/local-key.pem`. Cada integrante debe
  generarlos con `mkcert` (sección 3.2).
* **`curl` en Windows:** `curl.exe` rechaza los certificados de `mkcert` porque
  intenta verificar su revocación; se usa `--ssl-no-revoke`. Los navegadores
  no se ven afectados.
* **Dev tunnel:** la primera visita muestra un aviso de Microsoft que hay que
  aceptar, y mientras el túnel es público la aplicación queda accesible, con
  las cuentas de demostración, para cualquiera que tenga la URL.

## 12. Declaración de uso de inteligencia artificial generativa

En esta entrega se utilizó **Claude Code** (Anthropic), un asistente de
programación que trabaja sobre el repositorio, con los siguientes modelos y
finalidades:

| Modelo | Finalidad |
| --- | --- |
| Claude Sonnet 5 | Implementación inicial de la entrega a partir del enunciado. |
| Claude Opus 5.5 | Revisión contra el enunciado, corrección de brechas, diagnóstico de errores, guía de la verificación manual y redacción de este documento. |

### Implementación inicial

Se generó la mayor parte del código de la entrega:

* Backend de Web Push: tabla y migración `push_subscriptions`, endpoints de
  suscripción y clave pública, emisor con `pywebpush` e integración en la
  creación de reseñas.
* Frontend: controladores de feed, formulario y detalle de reseña,
  persistencia offline en IndexedDB y máquina de estados de las
  notificaciones.
* Manifest, íconos y service worker.
* Pruebas automatizadas de backend y frontend.

### Revisión, corrección y verificación

Se revisó la aplicación contra los requisitos del enunciado y se usó para:

* **Corregir requisitos incompletos:** re-verificación de la sesión al
  recuperar la conexión, estado "suscripción pendiente de confirmación" y
  endpoint `/push/subscriptions/lookup` para confirmar la suscripción con el
  backend, TTL, timeout y `Urgency` en el envío de Web Push, y apertura de la
  reseña desde la notificación en una ventana ya abierta.
* **Diagnosticar errores encontrados durante la verificación:** el gateway sin
  certificado local, los bundles JS/CSS que no se cargaban offline
  (`ignoreVary`) y las restricciones de notificaciones en Android.
* **Mejorar la experiencia de uso:** un único modo de solo lectura sin
  conexión, revisión de la conectividad al reanudar la app en iOS y la vista
  de detalle de la reseña como pantalla propia.
* **Guiar la verificación manual** de los 13 escenarios de la sección 10.
* **Redactar y actualizar** algunas secciones de este documento.

### Responsabilidad del equipo

El equipo revisó y aceptó cada cambio propuesto, decidió el alcance de las
correcciones y el cambio de plataforma de Android a iOS, ejecutó las pruebas
automatizadas y realizó personalmente la verificación manual en el computador
y en el iPhone, incluidas las capturas y el video de evidencia. Los resultados
informados en la sección 10 corresponden a esas ejecuciones.
