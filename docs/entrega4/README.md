# Entrega 4: Fork & Tell, backend serverless en AWS

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell. Grupo 18.
* **Integrantes:** Erik Eckell Vasquez y Alvaro Tapia Cruz.
* **Despliegue serverless (evaluado):** PENDIENTE: URL de CloudFront.
* **Despliegue monolítico (entrega 3, sigue disponible):** <https://grupo18.4203.iccuandes.org/>
* **Plataforma declarada:** iOS, la misma de las entregas 2 y 3.
  * **Dispositivo:** iPhone 15 Pro, iOS 26.6.1. PENDIENTE: confirmar versión al verificar.
  * **Navegador para instalar la PWA:** Safari (Compartir → Agregar a pantalla de inicio), desde la URL de CloudFront.
  * En iOS la app instalada no comparte sesión con Safari: hay que iniciar sesión dentro de la app.

### Cuentas de demostración

El despliegue serverless parte con sus propios datos: los de demostración del curso y la comunidad de vitrina del grupo. Todas las cuentas usan la contraseña `demo-password`, que no es personal de nadie.

| Cuenta | Correo | Qué muestra |
| --- | --- | --- |
| `@demo` | `demo@example.com` | Cuenta principal de la revisión: sigue a personas y restaurantes, y su perfil tiene actividad pública y privada. |
| `@demo2` | `demo2@example.com` | Segunda cuenta: sigue a `@demo`. Lo que `@demo2` publica en público le llega como notificación a `@demo`. |
| `@cata_come`, `@tomas_en_ruta`, `@vale_sabores`, `@mati_cafe`, `@sofi_veggie`, `@diego_ramen` | `<nombre>@forkandtell.cl` (`catalina`, `tomas`, `valentina`, `matias`, `sofia`, `diego`) | Comunidad de vitrina (sección 4.3): reseñas, visitas, fotos, evaluaciones y comentarios recientes. |

## 2. Arquitectura

### Servicios utilizados

| Servicio | Uso en Fork & Tell |
| --- | --- |
| **CloudFront** | Única dirección pública (HTTPS). Sirve el build de React desde S3 y dirige `/api/*` a API Gateway, así que frontend y API comparten origen. Una CloudFront Function reescribe las navegaciones de la SPA a `index.html`. |
| **S3, bucket del frontend** | Build de producción de React, privado. CloudFront lo lee con Origin Access Control (OAC); no es un sitio web público. |
| **S3, bucket de fotografías** | Fotos de platos, menús e instalaciones, privado. Solo la función de fotografías lee y escribe en él, y entrega cada foto después de revisar su visibilidad. |
| **API Gateway (HTTP API)** | Recibe `/api/*` desde CloudFront y elige la Lambda según la ruta y el método. |
| **Lambda (4 funciones, Python 3.14)** | Cuentas, dominio, fotografías y emisor de notificaciones (tabla siguiente). |
| **Aurora DSQL** | Base relacional compatible con PostgreSQL, de una sola región: usuarios, sesiones, restaurantes, actividades, seguimientos y las suscripciones Push del grupo. Las Lambdas se conectan con un token IAM y el rol de base de datos `app_user`. |
| **CloudWatch Logs** | Un grupo de registros por función y uno de acceso de API Gateway. |
| **CloudFormation** | Crea y actualiza todo lo anterior desde `serverless/template.yaml`. |

Todos los recursos regionales están en **South America (São Paulo), `sa-east-1`**. CloudFront es global.

### Responsabilidad de cada Lambda

| Función | Responsabilidad | Rutas |
| --- | --- | --- |
| **Cuentas** (`accounts.py`) | Registro, login, logout, perfil y seguimientos de usuarios, países, y **suscripciones Push del grupo** | `/api/v1/auth/*`, `/api/v1/users/*`, `GET /api/v1/countries`, `GET /api/v1/push/public-key`, `POST` y `DELETE /api/v1/push/subscriptions` |
| **Dominio** (`domain.py`) | Restaurantes, visitas, reseñas, evaluaciones, comentarios, feed y demás operaciones sin archivos | Todo lo que no tiene una ruta más específica (`$default`) |
| **Fotografías** (`photos.py`) | Recepción y procesamiento de fotos, metadatos y entrega del archivo según su visibilidad | `POST /api/v1/photos`, `GET /api/v1/photos/{photo_id}`, `GET /api/v1/photos/{photo_id}/content` |
| **Emisor de notificaciones** (`notifications.py`) | Consulta las suscripciones de los destinatarios y envía los mensajes Web Push | Ninguna: solo la invocan las funciones de dominio y de fotografías |

Las tres funciones HTTP usan FastAPI con Mangum. El emisor es un handler de Python sin FastAPI. Cada función se empaqueta solo con su código y sus bibliotecas (`serverless/backend/manifests/` y `requirements/`): Pillow va solo en fotografías, y `cryptography` (cifrado Web Push) solo en el emisor.

La sesión es la cookie `session`, `HttpOnly` y `Secure`, firmada con el mismo `JWT_SECRET` en las tres funciones HTTP y validada contra la tabla de sesiones de DSQL en cada solicitud. Ninguna función guarda usuarios, sesiones ni suscripciones en memoria.

### Recorrido de una solicitud

Ejemplo: `@demo` abre su feed desde la PWA.

1. El navegador pide `GET https://<distribución>.cloudfront.net/api/v1/feed` con su cookie de sesión.
2. CloudFront ve el prefijo `/api/` y reenvía la solicitud a API Gateway, sin caché y con la cookie.
3. API Gateway no tiene una ruta específica para `/api/v1/feed`, así que la manda a la función de dominio (`$default`).
4. Mangum convierte el evento en una solicitud para FastAPI. FastAPI valida la sesión en DSQL, arma el feed con las reglas de visibilidad y seguimiento, y responde.
5. La respuesta vuelve por API Gateway y CloudFront al navegador.

Los archivos estáticos (`/`, `/assets/*`, `sw.js`, `manifest.webmanifest`, íconos) los sirve CloudFront desde el bucket privado. Una ruta interna como `/visits/<id>` se reescribe a `index.html` y React Router la resuelve, de modo que recargarla o abrirla desde una notificación funciona.

### Recorrido de una notificación

Ejemplo: `@demo2` registra una visita pública en un restaurante; `@demo` lo sigue.

1. `POST /api/v1/visits` llega a la función de dominio, que guarda la visita en una transacción de DSQL y la confirma.
2. **Después del commit**, la base calcula los destinatarios: quienes siguen al autor o al restaurante, sin el autor y sin repetir (`app/services/notifications.py`). Una actividad privada no tiene destinatarios.
3. La función invoca al emisor de forma **síncrona** (`lambda:InvokeFunction`, `RequestResponse`) con `{type, id, author_id, restaurant_id, recipients}`.
4. El emisor busca en `push_subscriptions` las suscripciones de esos usuarios, cifra el mensaje para cada una y lo envía al servicio push (Apple, en el iPhone). Espera a que terminen todos los envíos y devuelve solo cantidades: `{status: "ok", subscriptions, sent, failed, removed}`.
5. La función de dominio termina de responder al navegador de `@demo2`.
6. El servicio push entrega el mensaje al iPhone de `@demo`. El service worker muestra la notificación y, al tocarla, abre `/visits/<id>` en la PWA.

Las fotos siguen el mismo camino desde la función de fotografías. Varias fotos publicadas en un mismo acto llegan con el identificador del grupo de carga y producen un solo aviso, que abre la primera foto del grupo.

## 3. Componentes propios trasladados

La base serverless trae el backend docente de la entrega 3 adaptado a Lambda y DSQL. Lo que el grupo agregó en las entregas 2 y 3 se identificó comparando nuestro `backend/` con el del repositorio base, y se trasladó a `serverless/backend/` sin modificar el monolito:

| Componente (monolito) | En serverless | Cambios para adaptarlo |
| --- | --- | --- |
| Tabla `push_subscriptions` (`backend/app/db/schema.py`, migración `0006`) | `app/extensions.py`, `register_tables` | Misma tabla, registrada en el punto de extensión. La crea el mantenimiento de la base (sección 4). |
| Endpoints `/push/*` (`backend/app/api/push.py`, `schemas/push.py`) | `app/api/push.py`, `app/schemas/push.py`, registrados en `accounts.py` | Mismo contrato, sin cambios en el frontend. Se agregó la validación de que el endpoint sea `https://`, porque ahora el emisor hace solicitudes a esa dirección. Tres rutas nuevas en API Gateway (`template.yaml`). |
| Alta y baja de suscripciones (`backend/app/services/push.py`) | `app/services/push_subscriptions.py` | Separado del envío, para que la función de cuentas no cargue bibliotecas de envío. Reintenta una vez si dos registros del mismo endpoint chocan con el índice único. |
| Emisor (`send_activity_notification` en `backend/app/services/push.py`) | `notifications.py`, `app/push_delivery.py`, `app/webpush.py` | Pasa a la Lambda emisora (sección 5). Se reemplazó `pywebpush` por un cifrado propio con `cryptography`. |
| Configuración VAPID (`VAPID_*`) | `app/core/config.py`; parámetros de CloudFormation | La pública llega a cuentas y al emisor; la privada, solo al emisor. |
| Seed de vitrina (`backend/app/db/showcase.py` y 21 fotos) | `app/db/showcase.py`, `app/db/assets/showcase/`; gancho en `app/db/seed.py` | Se aplica en una transacción propia, después de los datos docentes. Se activa con `SEED_SHOWCASE_DATA=true`. |
| Frontend React y PWA (`frontend/`) | Sin cambios | Las llamadas ya usaban la ruta relativa `/api/v1`, el service worker se publica como `/sw.js` y el manifest usa `scope` y `start_url` en `/`. |

## 4. Persistencia en Aurora DSQL

### 4.1 Esquema y su preparación

* **Sin claves foráneas.** DSQL no las admite, y la tabla del grupo nunca las tuvo: el usuario de una suscripción sale de la sesión autenticada, nunca del cliente.
* **Índices asíncronos.** El índice único por `endpoint` y el índice por `user_id` se declaran en `register_tables`. El mantenimiento de la base los crea con `CREATE INDEX ASYNC` y espera cada trabajo con `sys.wait_for_job`, una DDL por transacción.
* **Preparación explícita y reproducible.** La tabla se crea con `CREATE TABLE IF NOT EXISTS` durante el mantenimiento local que ejecuta `deploy.py` (`app/maintenance.py`), nunca al iniciar una Lambda ni en una solicitud. En una actualización, la misma operación agrega lo que falte sin tocar las filas existentes, y el permiso `GRANT ... ON ALL TABLES` del rol `app_user` alcanza a la tabla nueva.
* **Sin `ALTER`.** La tabla es nueva en este esquema, así que `migrate_schema` no tiene cambios que aplicar.

### 4.2 Transacciones y reintentos

* El alta, la baja y la limpieza de suscripciones usan `run_transaction_with_retry` de la base: transacciones cortas e idempotentes que se repiten ante un conflicto de concurrencia optimista de DSQL (`SQLSTATE 40001`).
* El alta busca el endpoint y actualiza o inserta. Si dos registros del mismo endpoint compiten, el índice único rechaza el segundo `INSERT`; se repite una vez y entonces encuentra la fila y la actualiza.
* **El envío queda fuera de la transacción de la actividad.** La base llama al emisor después del commit, así que reintentar una escritura no repite los avisos. Guardar e invocar no son atómicos: si el emisor falla, la actividad queda guardada y el error se registra.

### 4.3 Datos iniciales

* El primer `deploy` carga los datos de demostración del curso (`app/db/fixtures.py`). Las actualizaciones no los vuelven a cargar.
* La vitrina del grupo ([`showcase.py`](../../serverless/backend/app/db/showcase.py)) se agrega con `database --seed` y `SEED_SHOWCASE_DATA=true` (sección 6.4). Solo inserta lo que falta, en una transacción separada de los datos docentes para no acercarse a los límites de una transacción de DSQL. Sus fotografías son de Wikimedia Commons, con licencias libres; autor, licencia y fuente de cada una están en [`CREDITS.md`](../../serverless/backend/app/db/assets/showcase/CREDITS.md).
* Las fotos de los datos iniciales se suben al bucket de fotografías; sus metadatos quedan en DSQL.

## 5. Emisor Web Push

### 5.1 Integración con la Lambda emisora

* `notifications.handler` valida el evento con `NotificationEvent` de la base. Si `NOTIFICATIONS_ENABLED` no es `true`, responde `disabled` sin conectarse a DSQL.
* [`push_delivery.deliver`](../../serverless/backend/app/push_delivery.py):
  * carga solo las suscripciones de los destinatarios (`user_id IN recipients`);
  * arma el payload `{title, body, type, id, url}`, con la ruta de la actividad en la PWA (`/visits/{id}`, `/evaluations/{id}` o `/photos/{primera foto del grupo}`);
  * envía a todas las suscripciones en paralelo, con hasta 8 hilos;
  * espera a que terminen todos antes de retornar: el pool se cierra con `with`, así que no queda ningún envío pendiente después de la respuesta.
* Cada envío lleva **TTL de 12 horas** y **`Urgency: high`**, igual que en la entrega 3, para que Apple entregue el aviso con la app cerrada.
* El tiempo de espera por envío es de 5 s y se acorta si a la Lambda le queda poco tiempo; el emisor tiene 15 s, menos que las funciones que lo invocan.

### 5.2 Cifrado propio en lugar de pywebpush

El monolito usaba `pywebpush`, pero esa biblioteca depende de `http-ece`, que **solo se publica como código fuente**. El empaquetado de la base instala exclusivamente *wheels* para Linux (`--only-binary=:all:`), así que `pywebpush` no se puede incluir en la Lambda.

[`app/webpush.py`](../../serverless/backend/app/webpush.py) implementa lo mismo con `cryptography`, que sí tiene *wheels*:

* **Cifrado del mensaje (RFC 8291, `aes128gcm`):** ECDH entre un par efímero y la clave `p256dh` de la suscripción, HKDF con el secreto `auth`, y AES-128-GCM con un solo registro.
* **VAPID (RFC 8292):** un JWT ES256 con `aud` igual al origen del servicio push, `exp` de 12 horas y `sub` con el contacto del grupo, más la clave pública en la cabecera `Authorization: vapid t=..., k=...`.
* **Envío:** HTTP con `urllib` de la biblioteca estándar. El emisor no necesita `aiohttp` ni `requests`.

Una prueba descifra los mensajes con `http-ece`, la implementación de referencia (instalada solo para las pruebas), y otra verifica la firma del JWT con la clave pública (sección 8).

### 5.3 Administración de suscripciones

* **El ciclo no cambia respecto de las entregas 2 y 3.** El permiso se pide solo desde el botón de la campana, el cierre de sesión elimina la suscripción en el backend, y un nuevo login no la reactiva solo.
* **Identidad.** `POST` y `DELETE /api/v1/push/subscriptions` toman el usuario de la sesión. Un `user_id` enviado por el cliente se ignora, y el borrado solo afecta suscripciones de la sesión. Ambas rutas exigen que la solicitud venga del mismo origen.
* **Sin acceso al emisor desde fuera.** El navegador no puede invocarlo ni elegir destinatarios: no tiene ruta en API Gateway, y solo los roles de dominio y de fotografías tienen `lambda:InvokeFunction` sobre él.
* **Claves VAPID.**
  * La clave pública la entrega `GET /api/v1/push/public-key`, desde la función de cuentas.
  * La privada solo existe en la variable de entorno del emisor. Se entrega una sola vez al habilitar las notificaciones y CloudFormation la conserva en las actualizaciones.
  * Como la PWA se instala de nuevo desde CloudFront y las suscripciones se crean otra vez, se generó un par nuevo para este despliegue.

### 5.4 Errores de envío

* **Cada suscripción se trata por separado.** Un error en una no impide intentar las demás.
* **`404` o `410`:** el servicio push informa que la suscripción ya no existe, y el emisor la **elimina**.
* **Otros errores** (`5xx`, tiempo agotado, error de red o claves mal formadas): se registran y la suscripción se conserva para el próximo aviso.
* **Errores del emisor completo** (sin claves VAPID, DSQL no disponible): devuelve `status: "error"`. La función que lo invocó lo registra y responde normalmente; la actividad sigue guardada.
* **Registros:** en CloudWatch quedan el host del servicio push, el estado HTTP y las cantidades de cada emisión (`Push delivery finished: ... sent=... failed=... removed=...`). Nunca el endpoint completo, las claves ni el payload.

## 6. Configuración y despliegue

Todo se hace desde un terminal local, con los scripts de la base y Python 3.14. No se usan CloudShell, AWS CLI, SAM ni Docker.

### 6.1 Requisitos y credenciales

1. Una cuenta AWS con un usuario IAM de despliegue (`AdministratorAccess`, nunca el root) y su clave de acceso en `%USERPROFILE%\.aws\credentials`, perfil `default`.
2. Entorno local, desde `serverless/`:

   ```powershell
   py -3.14 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   Copy-Item config.example.json config.local.json
   python scripts/deploy.py check
   ```

### 6.2 Variables y configuración (sin valores secretos)

`serverless/config.local.json` (excluido de Git):

| Campo | Valor en este despliegue |
| --- | --- |
| `deployment_name` | `forkandtell-g18`, el mismo en todas las actualizaciones |
| `region` | `sa-east-1` |
| `expected_account_id` | Cuenta AWS de destino (12 dígitos) |
| `profile` | `null`, que usa el perfil `default` |
| `frontend_dir`, `frontend_build_dir`, `package_manager` | `../frontend`, `dist`, `npm` |
| `frontend_environment` | `VITE_GOOGLE_MAPS_API_KEY`: clave de navegador de Google Maps, restringida a la Maps JavaScript API y a los sitios de la app |
| `service_worker_files` | `["sw.js", "service-worker.js"]`, el valor por omisión; la PWA usa `sw.js` |
| `notifications_enabled` | `true` desde la integración del emisor |
| `vapid_public_key` | Clave pública VAPID (base64url, punto P-256 sin comprimir) |
| `vapid_subject` | `mailto:` de contacto del grupo |

Variables de entorno, solo en el terminal que despliega:

| Variable | Cuándo |
| --- | --- |
| `VAPID_PRIVATE_KEY` | Solo la primera vez que se habilitan las notificaciones. Después CloudFormation conserva el valor. |
| `SEED_SHOWCASE_DATA` | `true` al ejecutar `database --seed` para cargar la vitrina |

Secretos que genera el despliegue y que no están en el repositorio: `JWT_SECRET`, que `deploy` crea al azar y `update` conserva, y la clave privada VAPID, guardada fuera del repositorio.

Para generar un par VAPID nuevo, sin escribirlo en el repositorio:

```powershell
python -c "import base64;from cryptography.hazmat.primitives.asymmetric import ec;from cryptography.hazmat.primitives import serialization as s;k=ec.generate_private_key(ec.SECP256R1());b=lambda x:base64.urlsafe_b64encode(x).rstrip(b'=').decode();print('VAPID_PUBLIC_KEY='+b(k.public_key().public_bytes(s.Encoding.X962,s.PublicFormat.UncompressedPoint)));print('VAPID_PRIVATE_KEY='+b(k.private_numbers().private_value.to_bytes(32,'big')))"
```

### 6.3 Primer despliegue

Como pide el enunciado, primero se desplegó la base docente sin modificar, desde una copia del commit que la incorporó (`git worktree add --detach ../grupo-18-base 11f2007`), con `notifications_enabled: false` y las claves VAPID vacías:

```powershell
python scripts/deploy.py deploy
```

El script genera el build del frontend y los ZIP de las cuatro funciones, crea el stack de CloudFormation, prepara el esquema y los datos docentes, publica el frontend e invalida la caché de CloudFront. Al final muestra la URL de la aplicación.

PENDIENTE: resultado de la comprobación de la base (`/api/healthz`, login, consultas, fotos).

### 6.4 Actualización con los componentes del grupo

Desde el repositorio, con `notifications_enabled: true` y la clave pública en `config.local.json`:

```powershell
$env:VAPID_PRIVATE_KEY = "<clave privada>"   # solo esta vez
python scripts/deploy.py update
Remove-Item Env:VAPID_PRIVATE_KEY

$env:SEED_SHOWCASE_DATA = "true"
python scripts/deploy.py database --seed     # agrega la vitrina, sin sobrescribir
Remove-Item Env:SEED_SHOWCASE_DATA
```

`update` prepara de nuevo el código y el frontend, rechaza cualquier cambio que elimine o reemplace los buckets, el clúster DSQL o la distribución, aplica el esquema sin recargar los datos docentes y publica el frontend en orden: recursos, luego `index.html` y al final `sw.js`.

Las actualizaciones siguientes son solo `python scripts/deploy.py update`. Conservan la URL, los datos, las fotos, las suscripciones, el `JWT_SECRET` y las claves VAPID.

Después del primer despliegue se agregó la URL de CloudFront a las restricciones de sitios de la clave de Google Maps. La clave del monolito es otra y no se modificó.

### 6.5 Estado, diagnóstico y eliminación

```powershell
python scripts/deploy.py status   # estado del stack y sus salidas
python scripts/deploy.py delete   # pide escribir <cuenta>/forkandtell-g18 para confirmar
```

`delete` vacía los buckets, elimina el stack y el bucket de los ZIP. Borra los datos y las fotos, así que no se usa para actualizar.

### 6.6 Permisos

* Cada Lambda tiene su propio rol, definido en `template.yaml`, sin `AdministratorAccess`:
  * todas pueden escribir en su propio grupo de registros y conectarse a DSQL (`dsql:DbConnect`) como `app_user`;
  * fotografías puede leer, escribir y borrar en el prefijo de fotos de su bucket;
  * dominio y fotografías pueden invocar al emisor.
* Cuentas y el emisor no pueden invocar otras funciones.
* El rol `app_user` de DSQL tiene `SELECT`, `INSERT`, `UPDATE` y `DELETE`, sin permisos de DDL. El esquema lo prepara el usuario `admin` desde el computador que despliega.
* Las extensiones del grupo no necesitaron permisos IAM nuevos: las suscripciones usan la conexión DSQL existente y el emisor solo necesita salida a Internet.

### 6.7 Incidentes con la cuenta AWS

La cuenta se creó en noviembre de 2026 con el flujo nuevo de AWS, basado en *proyectos*. Antes de poder desplegar hubo que resolver tres cosas que no dependen del código:

1. **Región bloqueada.** La cuenta del proyecto queda dentro de una organización con una política de control de servicios (`AdvancedModeRegionRestrictionSecurityControlPolicy`) que solo permite `us-east-1`, `us-east-2` y `us-west-2`. Para usar `sa-east-1` hubo que:
   1. pasar la cuenta del plan gratuito al pagado;
   2. activar las *advanced features* de la organización;
   3. agregar `sa-east-1` a la condición `RegionFloor` de esa política.
2. **Aurora DSQL no crea clústeres.** Aun con la región habilitada, `CreateCluster` responde `Aurora DSQL can't create the cluster. Contact AWS Support`, tanto desde CloudFormation como directamente y tanto en `sa-east-1` como en `us-east-2`. Se descartaron las políticas de la organización (SCP y RCP), las cuotas y el rol de servicio de DSQL, y se abrió un caso en AWS Support. PENDIENTE: resolución.
3. **Intentos fallidos.** Los stacks fallidos se eliminaron con `delete` y se comprobó que no quedaran recursos.

## 7. Verificación

PENDIENTE: completar con los resultados sobre el despliegue en AWS, desde la PWA instalada en el iPhone, con `@demo` y `@demo2` en dos instalaciones.

### 7.1 Diecisiete épicas

Mismas rutas de la entrega 3. La columna «Funciones» indica qué Lambdas atienden la épica en este despliegue; «Emisor» marca las que producen avisos.

| # | Épica | Ruta | Funciones | Resultado |
| --- | --- | --- | --- | --- |
| 1 | Registro e inicio de sesión | `/welcome`, `/register`, `/account-created`, `/login` | Cuentas | PENDIENTE |
| 2 | Perfil de usuario | `/users/:handle` | Cuentas, Fotografías | PENDIENTE |
| 3 | Buscar o crear un restaurante | `/search`, `/restaurants/new` | Dominio | PENDIENTE |
| 4 | Explorar en el mapa | `/map` | Dominio | PENDIENTE |
| 5 | Estilo de comida y cercanía | `/nearby` | Dominio | PENDIENTE |
| 6 | Ver un restaurante | `/restaurants/:id` | Dominio, Fotografías | PENDIENTE |
| 7 | Check-in | `/restaurants/:id/check-in`, `/visits/:id` | Dominio, Emisor | PENDIENTE |
| 8 | Foto de un plato | `/restaurants/:id/photos/new?kind=dish`, `/photos/:id` | Fotografías, Emisor | PENDIENTE |
| 9 | Fotos del menú o las instalaciones | `/restaurants/:id/photos/new?kind=menu` | Fotografías, Emisor | PENDIENTE |
| 10 | Reseñar un plato | `/photos/:id/review`, `/reviews/:id` | Dominio | PENDIENTE |
| 11 | Evaluar un restaurante | `/restaurants/:id/evaluate`, `/evaluations/:id` | Dominio, Fotografías, Emisor | PENDIENTE |
| 12 | Buscar usuarios | `/search?tab=people` | Cuentas | PENDIENTE |
| 13 | Seguir usuarios | `/users/:handle`, resultados de búsqueda | Cuentas | PENDIENTE |
| 14 | Seguir restaurantes | `/restaurants/:id` | Dominio | PENDIENTE |
| 15 | Feed | `/` | Dominio, Fotografías | PENDIENTE |
| 16 | Visitas de personas conocidas | bloque en `/restaurants/:id` | Dominio | PENDIENTE |
| 17 | Comentar fotografías | `/photos/:id`, `/reviews/:id` | Dominio | PENDIENTE |

### 7.2 Verificación mínima

Se usaron dos cuentas y dos instalaciones independientes: la PWA instalada en el iPhone (`@demo`, receptora) y PENDIENTE: segunda instalación (`@demo2`, autora).

| # | Escenario | Cómo se comprobó | Resultado |
| --- | --- | --- | --- |
| 1 | El frontend se obtiene por CloudFront con HTTPS y el bucket no es accesible directamente | PENDIENTE | PENDIENTE |
| 2 | La API usa el mismo origen, cada ruta llega a su función y no depende del monolito | PENDIENTE | PENDIENTE |
| 3 | Registro, login, operaciones protegidas en las distintas funciones y logout | PENDIENTE | PENDIENTE |
| 4 | Las diecisiete épicas funcionan (7.1) | PENDIENTE | PENDIENTE |
| 5 | Actividades y fotos privadas no accesibles para otra cuenta, ni por la API ni por el bucket | PENDIENTE | PENDIENTE |
| 6 | Instalación desde CloudFront, recarga de una ruta interna y feed sin conexión al reabrir | PENDIENTE | PENDIENTE |
| 7 | Contenido offline separado por usuario y borrado al cerrar sesión | PENDIENTE | PENDIENTE |
| 8 | Notificación con la PWA cerrada que abre la actividad | PENDIENTE | PENDIENTE |
| 9 | Sin aviso por actividad privada, propia o sin seguimiento; un solo aviso si se sigue al autor y al restaurante | PENDIENTE | PENDIENTE |
| 10 | Una suscripción inválida no bloquea las demás ni revierte la actividad, y se ve en los registros | PENDIENTE | PENDIENTE |
| 11 | Una actualización conserva URL, datos, fotos y suscripciones, y siguen llegando avisos | PENDIENTE | PENDIENTE |
| 12 | El monolito sigue disponible | PENDIENTE | PENDIENTE |
| 13 | Las pruebas pasan y la documentación permite reproducir el despliegue (secciones 6 y 8) | PENDIENTE | PENDIENTE |

Detalle de cómo se comprobaron algunos escenarios:

* PENDIENTE.

## 8. Pruebas

```powershell
# Backend serverless: extensiones del grupo
cd serverless
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements/test.txt
cd backend
python -m pytest tests          # 34 passed

# Frontend
cd frontend
npm test                        # 8 archivos, 36 pruebas
npm run lint                    # sin errores ni advertencias
npm run build
```

Las pruebas de `serverless/backend/tests/` cubren:

* **Cifrado y VAPID** (`test_webpush.py`):
  * los mensajes se descifran con la implementación de referencia;
  * cada mensaje usa una sal y una clave efímera nuevas;
  * se rechazan los mensajes demasiado grandes;
  * el JWT tiene la audiencia, el vencimiento y el contacto correctos, y su firma se verifica con la clave pública;
  * el envío lleva TTL, `Urgency` y `aes128gcm`;
  * `404` y `410` se distinguen de los errores transitorios;
  * nunca se contacta un endpoint que no sea HTTPS;
  * una suscripción con claves mal formadas no hace fallar el envío.
* **Emisor** (`test_push_emitter.py`):
  * una suscripción que falla no detiene las demás;
  * las vencidas se eliminan y las con errores transitorios se conservan;
  * el payload lleva la ruta de la actividad;
  * el tiempo de espera respeta el plazo de la Lambda;
  * sin suscripciones o sin VAPID no se envía nada;
  * el resultado no contiene endpoints;
  * el handler responde `disabled` sin tocar DSQL y rechaza eventos inválidos.
* **Endpoints de suscripciones** (`test_push_api.py`):
  * la clave pública se entrega, o `503` si falta;
  * la suscripción se guarda para el usuario de la sesión, aunque el cliente envíe otro `user_id`;
  * se exigen sesión y mismo origen;
  * se rechazan endpoints `http://`;
  * la baja afecta solo a la sesión;
  * un error de la base responde `503`;
  * la tabla es parte del esquema compartido, sin claves foráneas.
* **Vitrina** (`test_showcase_assets.py`): todas las fotos y los créditos viajan al mantenimiento, y la vitrina está apagada por omisión.

Además se comprobó que:

* las cuatro funciones se empaquetan con *wheels* para Linux x86_64 y Python 3.14 (`scripts/package.py`);
* cada manifiesto incluye todos los módulos `app.*` que importan sus archivos;
* `cryptography` solo va en el emisor;
* CloudFormation valida `template.yaml` con las rutas nuevas.

El backend del monolito no se modificó en esta entrega; sus pruebas son las de la entrega 3.

## 9. Evidencia

Las capturas están en esta carpeta pública de Google Drive: PENDIENTE.

Se tomaron en el iPhone 15 Pro, con la PWA instalada desde la URL de CloudFront, y muestran:

1. La aplicación instalada desde CloudFront.
2. La consulta del feed sin conexión.
3. Una notificación dirigida con la app cerrada que abre la actividad.
4. Una actualización que conserva datos, fotos y suscripciones.

## 10. Costos y limpieza

* El presupuesto de la cuenta tiene una alerta por correo. Los servicios se cobran por uso (Lambda, DSQL, CloudFront, S3, CloudWatch) y con el tráfico de la revisión el consumo esperado es bajo y queda cubierto por los créditos de la cuenta. PENDIENTE: consumo observado.
* Los intentos fallidos se eliminaron con `delete` y se comprobó en São Paulo y Ohio que no quedaran stacks, funciones, clústeres, APIs ni buckets.
* El despliegue evaluado se mantiene hasta que el equipo docente anuncie el cierre de la revisión. Después se elimina con `python scripts/deploy.py delete`, se comprueba que no queden recursos y se desactiva la clave de acceso del usuario de despliegue.

## 11. Problemas conocidos y restricciones

* **Escritura y aviso no son atómicos.** Si la invocación del emisor falla, la actividad queda guardada sin aviso; el error queda en los registros de la función que la produjo. No hay colas ni reintentos de envío, como indica el enunciado.
* **La espera del emisor alarga la respuesta.** Publicar una actividad pública espera a que terminen los envíos, normalmente menos de un segundo con pocas suscripciones y como máximo el tiempo del emisor (15 s).
* **Arranque en frío.** La primera solicitud a una función después de un rato sin uso tarda más, por la carga de FastAPI y la conexión a DSQL.
* **Fotos de hasta 4.000.000 bytes,** límite de la base por el tamaño del evento de Lambda.
* **Nueva instalación.** La PWA del monolito y la de CloudFront son orígenes distintos: hay que instalar la nueva, iniciar sesión y volver a activar las notificaciones.
* **Problemas de iOS de la entrega 3, sin cambios:**
  * una franja clara breve bajo la barra inferior al abrir la app;
  * un bloque claro al cerrar el teclado en comentarios;
  * la configuración de instalación se lee solo al agregar la app a la pantalla de inicio.
* El mapa muestra los puntos de interés de Google junto a los restaurantes, como en la entrega 3.
* El backend docente permite a cualquier usuario autenticado modificar o eliminar cualquier restaurante (`PATCH`/`DELETE`, fuera de las épicas). La app no expone esas acciones.

## 12. Uso de inteligencia artificial generativa

Se utilizó **Claude Code (Anthropic)**, un asistente de programación que trabaja sobre el repositorio, con el modelo **Claude Opus 5.5**.

* **Incorporación de la base (Erik):** PENDIENTE: confirmar si se usó IA al traer la base serverless al repositorio.
* **Adaptación, despliegue e informe (Alvaro):**
  * Planificación de la entrega a partir del enunciado y de la guía de la base serverless.
  * Guía paso a paso para configurar AWS y Google Cloud: la cuenta, el usuario IAM, los presupuestos y la clave de Maps. También el diagnóstico de la región bloqueada y del error de DSQL. Las acciones en las consolas las hizo el integrante.
  * Identificación de las extensiones del grupo y su traslado a `serverless/`.
  * El cifrado Web Push propio, al descubrir que `pywebpush` no se podía empaquetar.
  * Las pruebas automatizadas.
  * El despliegue con los scripts de la base, la guía de la verificación manual y la redacción de este documento.

### Responsabilidad del equipo

El equipo revisó y aceptó cada cambio propuesto y decidió el alcance de la adaptación y la configuración de la cuenta. También ejecutó las pruebas y realizó personalmente la verificación manual en el iPhone, incluidas las capturas de evidencia. Los resultados de la sección 7 corresponden a esas ejecuciones. Cada integrante puede explicar los componentes entregados, la configuración de los servicios, los permisos utilizados y los cambios al código.
