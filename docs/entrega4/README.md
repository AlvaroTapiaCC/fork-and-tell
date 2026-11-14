# Entrega 4: Fork & Tell, backend serverless en AWS

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell. Grupo 18.
* **Integrantes:** Erik Eckell Vasquez y Alvaro Tapia Cruz.
* **Despliegue serverless (evaluado):** <https://d33z863fespbi8.cloudfront.net>, en la cuenta AWS de Alvaro, región `sa-east-1`.
* **Despliegue monolítico (entrega 3, sigue disponible):** <https://grupo18.4203.iccuandes.org/>
* **Plataforma declarada:** iOS, la misma de las entregas 2 y 3.
  * **Dispositivo:** iPhone 15 Pro, iOS 26.6.1.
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
* **Memoria del emisor: 1024 MB en lugar de los 256 MB de la base** (`template.yaml`). En la primera verificación las notificaciones no llegaban.
  * Los registros mostraban `Notification Lambda failed; activity remains saved` en dominio y fotografías, y `Status: timeout` en cada invocación del emisor, sin otra salida.
  * La causa era la CPU. Lambda la asigna en proporción a la memoria, y con 256 MB (cerca de 1/7 de vCPU) importar `cryptography`, SQLAlchemy y el conector de DSQL tomaba más que los 15 s del límite. Con CPU completa, la misma importación toma unos 2 s, según se midió con el paquete desplegado en un contenedor Linux.
  * Como una invocación que agota el tiempo descarta su entorno, cada aviso volvía a empezar desde cero.
  * Con 1024 MB, el emisor importa en pocos segundos la primera vez y responde de inmediato en las siguientes.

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

3. Los scripts se ejecutan en una terminal **sin las variables del monolito**. La terminal integrada de VS Code carga el `.env` de la raíz del repositorio, y `deploy.py` pasa su entorno al mantenimiento de la base. Así, un valor del monolito como `MEDIA_MAX_UPLOAD_BYTES=10485760` hace fallar `update` en la preparación del esquema, después de CloudFormation y sin dañar el despliegue, porque la base serverless acepta como máximo 4 MiB por foto. Se usa una PowerShell fuera de VS Code, o se quitan esas variables antes de desplegar.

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

Desde `serverless/`, con `notifications_enabled: true` y la clave pública en `config.local.json`:

```powershell
$env:VAPID_PRIVATE_KEY = "<clave privada>"   # solo para habilitar el emisor por primera vez
$env:SEED_SHOWCASE_DATA = "true"             # carga también la vitrina del grupo
python scripts/deploy.py deploy
Remove-Item Env:VAPID_PRIVATE_KEY, Env:SEED_SHOWCASE_DATA
```

El script hace lo siguiente:

1. Genera el build del frontend y los ZIP de las cuatro funciones.
2. Crea el stack de CloudFormation.
3. Prepara el esquema (15 tablas, 31 índices y los permisos de `app_user`) y carga los datos docentes y la vitrina.
4. Publica el frontend e invalida la caché de CloudFront.
5. Al final muestra la URL de la aplicación.

**Sin despliegue previo de la base sin modificar.** El enunciado recomienda desplegar primero la base sin cambios. Se preparó para hacerlo desde una copia del commit que la incorporó (`git worktree add --detach ../grupo-18-base 11f2007`). Sin embargo, la primera cuenta AWS no pudo crear recursos (sección 6.7), y la cuenta definitiva se obtuvo el mismo día de la entrega. Por eso se desplegó directamente la versión del grupo.

Para separar los problemas de configuración de los de la adaptación, se comprobaron primero las operaciones provistas, antes de usar la app:

* `/api/healthz` responde 200 por CloudFront.
* Las rutas de React (`/feed`) devuelven `index.html`.
* El feed sin sesión responde 401.
* Con `@demo` funcionan el login, la sesión, el feed (20 entradas) y la foto de una entrada (redirige a una URL firmada de S3 que responde 200).
* Los registros de las cuatro funciones no tienen errores.

Después del primer despliegue se agregó la URL de CloudFront a las restricciones de sitios de la clave de Google Maps. Es una clave del grupo distinta de la del monolito, que no se modificó.

### 6.4 Actualización

```powershell
python scripts/deploy.py update
```

Esto hace `update`:

* Prepara de nuevo el código y el frontend.
* Rechaza cualquier cambio que elimine o reemplace los buckets, el clúster DSQL o la distribución.
* Aplica el esquema sin recargar los datos docentes.
* Publica el frontend en orden: recursos, luego `index.html` y al final `sw.js`.

Conserva la URL, los datos, las fotos, las suscripciones, el `JWT_SECRET` y las claves VAPID. Ya no hace falta `VAPID_PRIVATE_KEY`.

Para agregar la vitrina a un despliegue que se creó sin ella (solo inserta lo que falta):

```powershell
$env:SEED_SHOWCASE_DATA = "true"
python scripts/deploy.py database --seed
Remove-Item Env:SEED_SHOWCASE_DATA
```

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

El despliegue evaluado está en una **segunda cuenta AWS**. La primera no pudo crear los recursos necesarios, por razones ajenas al código.

**Primera cuenta.** Se creó el 11 de noviembre de 2026 con el flujo nuevo de AWS, basado en *proyectos*, en el plan gratuito con créditos.

1. **Región bloqueada.** La cuenta del proyecto queda dentro de una organización con una política de control de servicios (`AdvancedModeRegionRestrictionSecurityControlPolicy`). Esa política solo permite `us-east-1`, `us-east-2` y `us-west-2`. Para usar `sa-east-1` hubo que:
   1. pasar la cuenta del plan gratuito al pagado;
   2. activar las *advanced features* de la organización;
   3. agregar `sa-east-1` a la condición `RegionFloor` de esa política.
2. **Aurora DSQL no creaba clústeres.** Aun con la región habilitada, `CreateCluster` respondía `Aurora DSQL can't create the cluster. Contact AWS Support`. Pasaba desde CloudFormation y en llamadas directas, en `sa-east-1` y en `us-east-2`. Se descartaron las políticas de la organización (SCP y RCP), las cuotas y el rol de servicio de DSQL.
   * Se abrió un caso en AWS Support. Allí confirmaron que el servicio estaba desactivado en la cuenta y enviaron la solicitud de activación, con un plazo de hasta tres días, posterior a la entrega.
3. **Plan B descartado.** Mientras se esperaba, se preparó una variante con RDS PostgreSQL en lugar de DSQL. Al intentar desplegarla, CloudFront rechazó la distribución con `Your account must be verified before you can add new CloudFront resources`. Eso mostró que la restricción era de la cuenta completa y no solo de DSQL. La variante no se entregó.
4. **Limpieza.** Los stacks fallidos se eliminaron con `delete` y se comprobó que no quedaran recursos del despliegue.

**Segunda cuenta.** Por recomendación del profesor, se creó el 13 de noviembre una cuenta nueva e independiente (sin organización), en el plan pagado desde el inicio. Se configuró con un usuario IAM de despliegue nuevo.

* Antes de desplegar se comprobó que permitiera crear un clúster DSQL y un recurso de CloudFront. Ambos se crearon y se eliminaron de inmediato.
* El despliegue completo resultó al primer intento.

## 7. Verificación

Todo se verificó sobre el despliegue en AWS, desde la PWA instalada desde CloudFront en el iPhone 15 Pro (iOS 26.6.1), con `@demo` y `@demo2` en dos instalaciones. Las comprobaciones de infraestructura se hicieron además desde el computador, contra la misma URL y con los registros de CloudWatch.

### 7.1 Diecisiete épicas

Mismas rutas de la entrega 3. La columna «Funciones» indica qué Lambdas atienden la épica en este despliegue; «Emisor» marca las que producen avisos.

| # | Épica | Ruta | Funciones | Resultado |
| --- | --- | --- | --- | --- |
| 1 | Registro e inicio de sesión | `/welcome`, `/register`, `/account-created`, `/login` | Cuentas | Cumple |
| 2 | Perfil de usuario | `/users/:handle` | Cuentas, Fotografías | Cumple |
| 3 | Buscar o crear un restaurante | `/search`, `/restaurants/new` | Dominio | Cumple |
| 4 | Explorar en el mapa | `/map` | Dominio | Cumple |
| 5 | Estilo de comida y cercanía | `/nearby` | Dominio | Cumple |
| 6 | Ver un restaurante | `/restaurants/:id` | Dominio, Fotografías | Cumple |
| 7 | Check-in | `/restaurants/:id/check-in`, `/visits/:id` | Dominio, Emisor | Cumple |
| 8 | Foto de un plato | `/restaurants/:id/photos/new?kind=dish`, `/photos/:id` | Fotografías, Emisor | Cumple |
| 9 | Fotos del menú o las instalaciones | `/restaurants/:id/photos/new?kind=menu` | Fotografías, Emisor | Cumple |
| 10 | Reseñar un plato | `/photos/:id/review`, `/reviews/:id` | Dominio | Cumple |
| 11 | Evaluar un restaurante | `/restaurants/:id/evaluate`, `/evaluations/:id` | Dominio, Fotografías, Emisor | Cumple |
| 12 | Buscar usuarios | `/search?tab=people` | Cuentas | Cumple |
| 13 | Seguir usuarios | `/users/:handle`, resultados de búsqueda | Cuentas | Cumple |
| 14 | Seguir restaurantes | `/restaurants/:id` | Dominio | Cumple |
| 15 | Feed | `/` | Dominio, Fotografías | Cumple |
| 16 | Visitas de personas conocidas | bloque en `/restaurants/:id` | Dominio | Cumple |
| 17 | Comentar fotografías | `/photos/:id`, `/reviews/:id` | Dominio | Cumple |

### 7.2 Verificación mínima

Se usaron dos cuentas y dos instalaciones independientes, cada una con la PWA instalada desde la URL de CloudFront:

* el iPhone 15 Pro, con `@demo` (receptora);
* un segundo teléfono, con `@demo2` (autora).

| # | Escenario | Cómo se comprobó | Resultado |
| --- | --- | --- | --- |
| 1 | El frontend se obtiene por CloudFront con HTTPS y el bucket no es accesible directamente | Se pidió la app por CloudFront y el mismo `index.html` directo al bucket del frontend (`https://<bucket>.s3.sa-east-1.amazonaws.com/index.html`). | Cumple: CloudFront responde 200 por HTTPS. El bucket responde 403 al archivo y al listado. |
| 2 | La API usa el mismo origen, cada ruta llega a su función y no depende del monolito | Se hicieron login, feed y fotos por `https://<distribución>/api/v1/...` y se revisaron las invocaciones de cada función en CloudWatch. | Cumple: cuentas, dominio y fotografías registran sus invocaciones. La PWA solo usa rutas relativas `/api/v1`, sobre el mismo origen. |
| 3 | Registro, login, operaciones protegidas en las distintas funciones y logout | Desde la PWA se registró una cuenta nueva, se inició sesión con `@demo` y se usaron operaciones de cada función: seguir (cuentas), publicar una visita (dominio) y subir una foto (fotografías). Luego se cerró sesión. Además, el feed sin sesión responde 401. | Cumple |
| 4 | Las diecisiete épicas funcionan (7.1) | Recorrido completo de las épicas en la PWA instalada. | Cumple: las 17 funcionan igual que en la entrega 3 |
| 5 | Actividades y fotos privadas no accesibles para otra cuenta, ni por la API ni por el bucket | `@demo` publicó una visita y una foto privadas. Se revisaron el feed, el perfil de `@demo` y la ficha del restaurante desde `@demo2`. Se pidió el archivo sin sesión a la API y directo al bucket de fotos. | Cumple: no aparecen para `@demo2`. La API responde 401 sin sesión y el bucket responde 403 al acceso directo. |
| 6 | Instalación desde CloudFront, recarga de una ruta interna y feed sin conexión al reabrir | Se instaló desde Safari (Agregar a pantalla de inicio) y se abrió una actividad (`/visits/<id>`) recargándola. Luego se cerró la app, se activó el modo avión y se reabrió. | Cumple: la ruta interna carga, y sin conexión se muestra el feed guardado como copia que puede estar desactualizada, en modo de solo lectura. |
| 7 | Contenido offline separado por usuario y borrado al cerrar sesión | Se cerró sesión con `@demo`, se entró con otra cuenta y se repitió la prueba sin conexión. | Cumple: la copia de `@demo` se borra al cerrar sesión y no aparece para la otra cuenta. |
| 8 | Notificación con la PWA cerrada que abre la actividad | Con la PWA cerrada en el iPhone (`@demo`), `@demo2` publicó una visita pública desde el segundo teléfono. | Cumple: llegó la notificación y al tocarla se abrió la visita en el nuevo despliegue. |
| 9 | Sin aviso por actividad privada, propia o sin seguimiento; un solo aviso si se sigue al autor y al restaurante | Desde `@demo2` se publicó una visita privada. `@demo` publicó una actividad propia. Una cuenta que `@demo` no sigue publicó en un restaurante que `@demo` no sigue. Por último, `@demo` siguió al restaurante (ya seguía a `@demo2`) y `@demo2` publicó ahí. | Cumple: no hubo aviso en los tres primeros casos, y en el último llegó uno solo. |
| 10 | Una suscripción inválida no bloquea las demás ni revierte la actividad, y se ve en los registros | Se registró para `@demo`, junto a la del iPhone, una suscripción inventada en `web.push.apple.com`, con claves válidas en formato. Luego `@demo2` publicó una visita pública en Taza Central y se revisaron los registros del emisor en CloudWatch. Al final se dio de baja la suscripción inventada. | Cumple: la visita quedó guardada (`201`, y `GET` `200`) y el aviso llegó al iPhone. El registro muestra `Push delivery failed: host=web.push.apple.com status=400` y `Push delivery finished: type=visit subscriptions=2 sent=1 failed=1 removed=0`, sin endpoint completo ni claves. |
| 11 | Una actualización conserva URL, datos, fotos y suscripciones, y siguen llegando avisos | Con el iPhone suscrito, se ejecutó `python scripts/deploy.py update`. Luego se abrió la PWA sin reinstalarla y `@demo2` publicó otra visita pública. | Cumple: la URL, los datos, las fotos y la sesión se conservan. No se recargaron los datos docentes y la notificación siguió llegando sin volver a suscribirse. |
| 12 | El monolito sigue disponible | Se abrió <https://grupo18.4203.iccuandes.org/> y se consultaron `/healthz` y `/api/v1/countries`, después del despliegue serverless. | Cumple: responde 200. No se modificaron sus datos, su dominio ni su workflow. |
| 13 | Las pruebas pasan y la documentación permite reproducir el despliegue (secciones 6 y 8) | Pruebas de la sección 8. El despliegue se hizo con los comandos de la sección 6. | Cumple: pasan las 34 pruebas del backend serverless y las 36 del frontend, y el lint queda sin errores. El build lo genera el propio `deploy`. |

Detalle de cómo se comprobaron algunos escenarios:

* **Notificación dirigida (8):** la PWA estaba cerrada desde el selector de apps del iPhone, no solo en segundo plano. El aviso abre la ruta `/visits/<id>`, que CloudFront reescribe a `index.html` y React Router resuelve en el nuevo despliegue.
* **Un solo aviso (9):** los destinatarios se calculan una vez por actividad y sin repetir usuarios (sección 2), así que seguir al autor y al restaurante produce un solo envío por instalación suscrita.
* **Suscripción inválida (10):**
  * Cada suscripción se envía por separado (sección 5.4), así que la inválida no impide la del iPhone.
  * Si el servicio push responde `404` o `410`, el emisor la elimina. Si es otro error, la conserva y lo registra.
  * La función de dominio recibe solo cantidades (`sent`, `failed`, `removed`) y responde normalmente: la actividad no se revierte.
  * En la prueba, Apple respondió `400` (token de dispositivo inválido), no `404` ni `410`. Por eso el emisor conservó la suscripción (`removed=0`) y se dio de baja a mano. Es el comportamiento esperado: solo `404` y `410` indican con certeza que la suscripción ya no existe.
  * Esa publicación tardó 12 s en responder. Coincidió con el arranque en frío de las funciones de dominio y emisora (sección 11). Con el emisor ya iniciado, una invocación directa responde en unos 0,1 s.
* **Actualización (11):** `update` muestra en CloudFormation que no reemplaza ni elimina los buckets, el clúster DSQL ni la distribución. Conserva el `JWT_SECRET` y las claves VAPID, por lo que la sesión y la suscripción del iPhone siguen siendo válidas.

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

Las capturas están en esta carpeta pública de Google Drive:
<https://drive.google.com/drive/folders/1Se4yEzwr73DV30D_WhY0eaHi5nBIyU4B?usp=sharing>

Se tomaron en el iPhone 15 Pro, con la PWA instalada desde la URL de CloudFront. No muestran secretos, cookies ni endpoints de suscripciones Push. Muestran:

1. **Instalación:** la aplicación instalada desde CloudFront, con su ícono en la pantalla de inicio y abierta en modo independiente.
2. **Offline:** el feed sin conexión, identificado como copia guardada.
3. **Notificación dirigida:** la notificación recibida con la app cerrada y la actividad que abre al tocarla.
4. **Actualización:** después de un `update`, la misma URL con los datos, las fotos y la suscripción conservados, y una notificación posterior.

## 10. Costos y limpieza

* Los servicios se cobran por uso: Lambda, DSQL, CloudFront, S3 y CloudWatch. No se asumió que el uso fuera gratuito: se estimó el costo de un mes de revisión en `sa-east-1`, sin capa gratuita.
  * La estimación se hizo en la calculadora oficial de AWS: <https://calculator.aws/#/estimate?id=c47f12ec7694357df82638fae8f71e5cbca8c139>.
  * Aurora DSQL no está en la calculadora. Su línea se calculó con los precios oficiales de la API de precios de AWS para São Paulo: 0,00001 USD por DPU y 0,45 USD por GB-mes.

  | Servicio | Supuesto mensual | USD/mes |
  | --- | --- | --- |
  | Lambda (4 funciones, x86) | 20.000 solicitudes, 4.000 GB-s en total | 0,07 |
  | API Gateway (HTTP API) | 20.000 solicitudes | 0,03 |
  | CloudFront | 2 GB a internet, 60.000 solicitudes HTTPS | 0,35 |
  | S3 Standard (2 buckets) | 1 GB, 5.000 PUT y 60.000 GET | 0,11 |
  | CloudWatch Logs | 0,5 GB ingeridos | 0,45 |
  | Aurora DSQL | 200.000 DPU y 1 GB de almacenamiento | 2,45 |
  | **Total** | | **3,46** |

  El costo estimado es de unos 3,5 USD al mes. Los 100 USD en créditos de bienvenida de la cuenta lo cubren con holgura. Es una cota conservadora: CloudFront y DSQL incluyen cuotas gratuitas mensuales que no se descontaron.
* La cuenta tiene un presupuesto mensual de costos (`forkandtell-mensual`) de 10 USD, con alerta por correo. Ese monto queda muy por encima del consumo esperado, así que una alerta indicaría un problema.
* **Consumo observado:** la cuenta se creó el día de la entrega. Al cierre, la consola de facturación todavía estaba preparando los datos de costo y uso, que AWS muestra hasta 24 horas después de la primera visita. El consumo se seguirá revisando durante el período de evaluación, junto con las alertas del presupuesto.
* En la primera cuenta, los intentos fallidos se eliminaron con `delete`. Se comprobó en São Paulo y Ohio que no quedaran stacks, funciones, clústeres, secretos, APIs ni buckets del despliegue. Esa cuenta se cerrará al terminar la revisión.
* Los recursos de prueba creados para comprobar la cuenta nueva (un clúster DSQL y un control de acceso de CloudFront) se eliminaron en el mismo momento.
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

* **Incorporación de la base (Erik):** apoyo con Claude Code y Claude Opus 5.5 para traer la base serverless al repositorio con el procedimiento de actualización del enunciado general (fusión con `upstream/main`), conservando el despliegue monolítico.
* **Adaptación, despliegue e informe (Alvaro):**
  * Planificación de la entrega a partir del enunciado y de la guía de la base serverless.
  * Guía paso a paso para configurar AWS y Google Cloud: las dos cuentas, los usuarios IAM, los presupuestos y la clave de Maps. También el diagnóstico de la región bloqueada, del error de DSQL y del bloqueo de CloudFront, y la variante con RDS que se preparó como plan B y no se entregó. Las acciones en las consolas y el contacto con AWS Support y con el profesor los hizo el integrante.
  * Identificación de las extensiones del grupo y su traslado a `serverless/`.
  * El cifrado Web Push propio, al descubrir que `pywebpush` no se podía empaquetar.
  * Las pruebas automatizadas.
  * El despliegue con los scripts de la base, la guía de la verificación manual y la redacción de este documento.
  * La estimación de costos de la sección 10: la cargó en calculator.aws Claude, desde la app de escritorio con la extensión de Chrome, con supuestos de uso que definió el equipo. La línea de DSQL se calculó con la API de precios de AWS.

### Responsabilidad del equipo

El equipo revisó y aceptó cada cambio propuesto y decidió el alcance de la adaptación y la configuración de la cuenta. También ejecutó las pruebas y realizó personalmente la verificación manual en el iPhone, incluidas las capturas de evidencia. Los resultados de la sección 7 corresponden a esas ejecuciones. Cada integrante puede explicar los componentes entregados, la configuración de los servicios, los permisos utilizados y los cambios al código.
