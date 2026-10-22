# Entrega 3: Fork & Tell, frontend en React

> Antes de entregar, completen los campos marcados con `TODO`. Son datos que
> solo el grupo puede aportar: la URL del despliegue, el dispositivo y las
> evidencias.

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell. Grupo 18.
* **Integrantes:** Erik Eckell Vasquez y Alvaro Tapia Cruz.
* **Despliegue:** TODO (`https://<subdominio>.4203.iccuandes.org`).
* **Figma, archivo:** <https://www.figma.com/design/i95qDN67sy8i3GjGFhE5Sy/Entrega1>
* **Figma, prototipo:** <https://www.figma.com/proto/i95qDN67sy8i3GjGFhE5Sy/Entrega1?node-id=24-4434&starting-point-node-id=24%3A4434>
* **Plataforma declarada:** Android, la misma de la entrega 2.

### Cuentas de demostración

Las crea el seed (`SEED_DEMO_DATA=true`) y ya tienen seguimientos, visitas,
fotografías, reseñas, evaluaciones y comentarios.

| Cuenta | Correo | Contraseña |
| --- | --- | --- |
| `@demo` | `demo@example.com` | `demo-password` |
| `@demo2` | `demo2@example.com` | `demo-password` |

`@demo` sigue a `@demo2`, así que una publicación pública de `@demo2` aparece
en el feed de `@demo` y le produce una notificación.

## 2. Cómo ejecutarla localmente

Requisitos: Docker con Compose. Para el frontend fuera de Docker, Node 22.12 o
superior.

```sh
cp .env.example .env                                # VAPID_* (ver entrega 2, sección 6)
cp frontend/.env.local.example frontend/.env.local  # VITE_GOOGLE_MAPS_API_KEY
docker compose up --build
```

La aplicación queda en `https://localhost:5173` (gateway con TLS local) y la
API en `/docs`. Para probarla desde el teléfono, ver
[HTTPS local](../../backend/docs/https-local.md).

> **Si la base local viene de la entrega 2**, el backend no arranca o falla con
> `column "search_name" does not exist`. Las migraciones se linealizaron
> (`0109_create_comments → 0006_create_push_subscriptions`) y la base local
> registra una revisión que cambió de lugar. Hay que recrearla con
> `docker compose down -v` y luego `docker compose up --build`; el seed la
> repuebla.

Comandos del frontend (en `frontend/`):

```sh
npm ci
npm run dev       # servidor de desarrollo, sin service worker
npm run build     # build de producción y sw.js con su lista de precache
npm test          # Vitest + Testing Library
npm run lint      # ESLint
```

### Variables de entorno

| Variable | Dónde | Para qué |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `.env` / secretos del repositorio | Web Push. La privada solo vive en el backend. |
| `VITE_GOOGLE_MAPS_API_KEY` | `frontend/.env.local` / secreto del repositorio | Mapa, cercanía y ubicación de un restaurante nuevo. |
| `JWT_SECRET`, `DATABASE_URL` | secretos del repositorio | Sesión y base de datos del servidor del curso. |
| `GROUP_ID`, `HOST_PORT`, `PUBLIC_ORIGIN` | variables del repositorio | Despliegue (ver [DEPLOY.md](../../DEPLOY.md)). |

La clave de Maps queda dentro del bundle, como toda variable `VITE_`. Su
protección es la restricción por referente HTTP en Google Cloud (el subdominio
del grupo y `localhost`) y la limitación a Maps JavaScript API, no el secreto.
Ninguna clave está versionada.

## 3. Despliegue

Se usa el mecanismo provisto: cada `push` a `main` ejecuta
`.github/workflows/deploy.yml` en el runner del curso, que construye
`gateway/Dockerfile.production` (build de Vite servido por nginx) y levanta
`docker-compose.deploy.yml`. El service worker se publica como `/sw.js`, que es
el nombre que `gateway/production.conf` sirve sin caché, y el resto de las
rutas cae en `index.html`, así que las URL profundas funcionan.

> Si la base del servidor del curso ya tenía aplicadas las migraciones de la
> entrega 2, le pasa lo mismo que a la base local de la sección anterior.
> Coordinen con el equipo docente cómo recrearla o reubicar la revisión.

## 4. Mapa de las diecisiete épicas

| # | Épica | Ruta |
| --- | --- | --- |
| 1 | Registro e inicio de sesión | `/welcome`, `/register`, `/login` |
| 2 | Perfil de usuario | `/users/:handle` (propio, con pestañas Pública/Privada, o ajeno) |
| 3 | Buscar o crear un restaurante | `/search` (pestaña Restaurantes), `/restaurants/new` |
| 4 | Explorar en el mapa | `/map` |
| 5 | Estilo de comida y cercanía | `/nearby` |
| 6 | Ver un restaurante | `/restaurants/:id` |
| 7 | Check-in | `/restaurants/:id/check-in`, `/visits/:id` |
| 8 | Foto de un plato | `/restaurants/:id/photos/new?kind=dish`, `/photos/:id` |
| 9 | Fotos del menú o las instalaciones | `/restaurants/:id/photos/new?kind=menu` |
| 10 | Reseñar un plato | `/photos/:id/review`, `/reviews/:id` |
| 11 | Evaluar un restaurante | `/restaurants/:id/evaluate`, `/evaluations/:id` |
| 12 | Buscar usuarios | `/search?tab=people` |
| 13 | Seguir usuarios | botón en `/users/:handle` y en los resultados de `/search?tab=people` |
| 14 | Seguir restaurantes | botón en `/restaurants/:id` |
| 15 | Feed | `/` |
| 16 | Visitas de personas conocidas | bloque en `/restaurants/:id` |
| 17 | Comentar fotografías | `/photos/:id` y `/reviews/:id` |

El botón «+» del feed abre `/search?intent=publish` («¿Dónde estás?»). Desde
ahí, cada restaurante lleva a `/restaurants/:id/activity` («Nueva actividad»),
con las cuatro acciones de registro.

## 5. Decisiones que cambiaron respecto del Figma

| Figma | Implementación | Razón |
| --- | --- | --- |
| Campana con contador de notificaciones | La campana abre los ajustes de Web Push y cambia de icono si está activa | El backend no tiene bandeja de notificaciones; así el botón explícito de push queda visible en todas las pantallas. |
| «Me gusta» con contador en las tarjetas | Omitido | No está en las diecisiete épicas ni en el backend. Se conserva el icono de comentarios. |
| Pantalla «Recuperar contraseña» | Omitida | El backend no la ofrece. |
| Login con «correo o handle» | Solo correo | `POST /auth/login` recibe `email`. |
| «Editar perfil» | Omitido | No hay endpoint de edición de perfil. |
| Contadores visitas/reseñas en el perfil | Actividad, seguidores y siguiendo | Son los contadores que entrega `GET /users/{handle}`. |
| Pantalla «¡Cuenta creada!» | Aviso con el mismo texto al llegar al feed | El registro ya deja la sesión abierta. |
| Duplicado: «No, es uno distinto, crear igual» | Solo «Ver este restaurante» | El backend rechaza el duplicado; no hay forma de forzarlo. |
| Crear restaurante con nombre, dirección y estilos | Además, ubicación marcada en un mapa | El backend exige latitud y longitud. Marcar en el mapa solo usa la API de Maps que ya necesitan las épicas 4 y 5. |
| «Guardar como borrador» al fallar una publicación | Mensaje de error y reintento | Las escrituras offline están fuera de alcance. Al reintentar no se repiten las fotos ya subidas. |

## 6. Theme

Está definido una sola vez en [`frontend/src/theme/theme.js`](../../frontend/src/theme/theme.js),
con modo claro. Sus valores son las variables de Material Theme Builder del
archivo de Figma (`Schemes/*`), leídas del archivo:

* **Paleta:**
  * `primary` `#236a4c`; su variante `dark` es `onPrimaryContainer` `#005236`, que se usa en la barra superior e inferior.
  * `secondary` toma `tertiary` `#3d6473`.
  * `error` `#ba1a1a`.
  * `background` `#f5fbf5` y `paper` `#ffffff`.
  * Texto `onSurface` `#171d19` y `onSurfaceVariant` `#404943`.
  * `divider` es `outlineVariant` `#c0c9c1`.
  * Superficies `surfaceContainerHigh`/`Highest` para chips y fondos de imagen.
* **Tipografía:** Roboto, la del Figma, con la escala M3 que usan las pantallas (headline medium 28/36, title small 14/20 500, botón 15/26 500). La fuente se empaqueta con `@fontsource/roboto` (subconjunto latino) para que el service worker la precachee y funcione offline.
* **Forma:** `borderRadius` 4. Las tarjetas usan 12.
* **Pantallas de acceso:** usan `authTheme`, una variante oscura del mismo theme. Les da el fondo verde y los controles claros del Figma sin escribir colores en los componentes.
* **Localización:** `esES` de MUI, para que los textos accesibles que genera la biblioteca (las estrellas de `Rating`, por ejemplo) estén en español.

Ningún componente contiene valores hexadecimales. Los iconos vienen de
`@mui/icons-material`.

## 7. Arquitectura del frontend

```text
frontend/src/
├── app/          App, router (createBrowserRouter), RootLayout, guards de ruta
├── pages/        una página por vista direccionable
├── components/   activity, comments, common, navigation, photos, restaurants, users
├── hooks/        useApiRequest, useCursorList, usePhotoUploads, usePush, useServiceWorker, …
├── services/     apiClient, offlineFeedStore, pushController, photoUpload, serviceWorker
├── contexts/     SessionContext, FeedbackContext
├── theme/        theme.js
├── utils/        activity, format, formik
└── sw.js         service worker (procesado por el build)
```

* **Enrutamiento:** React Router 7. Cada vista tiene su URL, el botón de retroceso funciona y una URL compartida o recargada abre la vista.
  * `ProtectedRoute` lleva a `/welcome` o a `/login?next=…` sin sesión.
  * `PublicOnlyRoute` devuelve a `next` después de iniciar sesión, solo si es una ruta interna.
  * La autorización real siempre la hace el backend.
* **Sesión:** `SessionContext` consulta `/auth/session` y expone `status` (`loading`, `authenticated`, `anonymous`, `offline`), `user`, `login`, `register` y `logout`.
  * El cliente HTTP avisa de cualquier `401` (salvo credenciales incorrectas en el login) y la sesión pasa a anónima en toda la app.
  * Al recuperar la conexión, la sesión se vuelve a validar.
* **Obtención de datos:** un cliente propio sobre `fetch` (`services/apiClient.js`), agrupado por dominio (`api.auth`, `api.restaurants`, `api.users`, …).
  * Usa URLs relativas `/api/v1/...` y `credentials: "include"`, y distingue errores de red de respuestas HTTP (`ApiError.kind`).
  * Los hooks `useApiRequest` y `useCursorList` cancelan la solicitud con `AbortController` al desmontar o al cambiar de dependencias, y guardan cada respuesta con la clave de la solicitud que la produjo. Una respuesta tardía nunca reescribe una vista que ya cambió, y nunca se muestran datos de la vista anterior.
  * No se agregó una biblioteca de datos: el caso cabe en dos hooks pequeños y la cancelación queda explícita.
* **Formularios:** Formik + Yup, lo visto en clase. Cada formulario declara un esquema con las mismas reglas del backend, muestra los errores por campo y deshabilita el envío mientras la solicitud está en curso o sin conexión.
* **Componentes reutilizados:**
  * `ActivityCard` sirve en feed, perfil, ficha y detalles.
  * `VisibilitySelect` está en los cuatro formularios de actividad.
  * `PhotoPicker` + `usePhotoUploads` se usan en fotos y evaluación.
  * Además: `StateView` (carga, vacío, error de red, error del servidor), `FollowButton` (personas y restaurantes, optimista con reversión), `CommentThread`, `RestaurantMap` y `PublishedState`.
* **Subida de fotos:** usa `XMLHttpRequest`, porque `fetch` no informa el progreso de subida. Valida tipo y tamaño antes de enviar, muestra la previsualización y una barra de progreso por archivo, y sube una solicitud por foto con un `upload_group` compartido.
* **Mapa:** usa `@vis.gl/react-google-maps`.
  * Las páginas con mapa se cargan bajo demanda.
  * El área se pide en el evento `idle` y no se vuelve a pedir si está contenida en la última respuesta completa.
  * La cercanía solo consulta al pulsar «Aplicar filtros».
  * Sin permiso de geolocalización se ofrece la búsqueda por nombre y el mapa libre.
* **Accesibilidad:**
  * Los campos tienen etiquetas asociadas y las fotos tienen `alt` (descripción o plato).
  * Los estados se anuncian en regiones `aria-live` o con `role="alert"`.
  * Los formularios son navegables con teclado y las áreas táctiles son de MUI.

## 8. Qué cambió en el service worker y el almacén offline

* **Precache generado desde el build.** Un plugin de 25 líneas en `vite.config.js` (sin dependencias nuevas) emite `/sw.js` a partir de `src/sw.js`.
  * Inyecta la lista real de archivos con hash, incluidos los chunks diferidos y las fuentes.
  * La versión del caché es un hash de esa lista: un build nuevo instala un caché nuevo y `activate` borra los demás.
  * Antes se precacheaba una lista escrita a mano y se leía `index.html`.
* **Actualización sin mezclar builds.** La versión nueva espera. La app muestra «Hay una nueva versión», envía `SKIP_WAITING` y recarga al cambiar de controlador.
* **Registro solo en producción.** El servidor de desarrollo de Vite no tiene archivos precacheables.
* **`notificationclick` con `postMessage`.** Si hay una ventana abierta, el service worker la enfoca y le envía `{type: "NAVIGATE", url}`, y la app navega con el router. Si no hay ninguna, abre la URL profunda directamente.
* **IndexedDB (`fork-and-tell-offline`, versión 2).**
  * Ahora guarda las fotos de cualquier clase de actividad, indexadas por `content_url`, y no solo las de reseñas. La migración a la versión 2 descarta la copia anterior.
  * El snapshot guarda `userId`: el feed offline solo se muestra si pertenece al usuario de la última sesión verificada.
  * El logout lo borra.
* **Sin cambios:**
  * Las respuestas de `/api` nunca pasan por Cache Storage.
  * La navegación es network-first con `index.html` de respaldo.
  * No hay escrituras offline: los formularios se deshabilitan sin conexión.

## 9. Web Push dirigido

El emisor de la entrega 2 recorría todas las suscripciones. Ahora:

* Al iniciar, `backend/app/main.py` instala el emisor con `set_notifier(send_activity_notification)` si hay claves VAPID.
* `send_activity_notification` (en `backend/app/services/push.py`) recibe el `ActivityNotification` que resolvió el backend: tipo, id, restaurante y destinatarios sin repetir y sin el autor.
  * Carga solo las suscripciones de esos usuarios (`user_id IN recipients`) y envía a cada una.
  * Una suscripción que responde `404`/`410` se elimina, y un fallo en una no impide enviar a las demás.
  * Nada de esto puede deshacer la actividad, que ya está guardada.
* **Payload:** `{title, body, type, id, url}`. La `url` es la ruta de la app: `/visits/{id}`, `/evaluations/{id}` o `/photos/{id}`. Para un grupo de fotos, que llega con el id del grupo, se usa la primera foto del grupo.
* **Reglas del backend:** una actividad privada no notifica, una persona que sigue al autor y al restaurante recibe un solo aviso, y reseñar o comentar no notifica.
* **Ciclo de la suscripción:** no cambia respecto de la entrega 2. El permiso se pide solo desde el botón de la campana; el logout elimina la suscripción en el backend, hace `unsubscribe` y limpia IndexedDB; un nuevo login no la reactiva solo.

## 10. Evidencia

TODO. Agreguen capturas o un video público de:

1. La PWA instalada desde el despliegue en el Android declarado (dispositivo, versión y navegador).
2. La operación offline: el feed con el aviso «copia guardada, actualizada el …».
3. Una notificación dirigida recibida con la app cerrada, y la vista que abre al tocarla.

## 11. Pruebas

```sh
# Backend (canónico)
docker compose --profile test up --build --abort-on-container-exit --exit-code-from backend-tests backend-tests
docker compose --profile test down --remove-orphans
# 343 passed

# Frontend
cd frontend && npm test     # 5 archivos, 26 pruebas
cd frontend && npm run lint # sin errores ni advertencias
cd frontend && npm run build
```

Las pruebas del backend agregadas cubren el emisor dirigido: solo reciben los
destinatarios, con varias suscripciones por persona; una suscripción que falla
no bloquea a las demás; un grupo de fotos abre su primera foto; y sin VAPID no
se envía nada.

Además se recorrieron en Chrome headless (puppeteer) contra el stack local,
como verificación manual automatizada:

* **Cuenta:** bienvenida, validación del login, credenciales incorrectas, registro con handle tomado (marcado en el campo) y registro correcto.
* **Contenido:** feed, búsqueda de restaurantes y personas, perfil propio y ajeno, URL profunda de reseña, foto y visita.
* **Publicar:** check-in público y privado; foto de plato con reseña; fotos del menú en grupo; evaluación y su conflicto `409`; comentario y respuesta.
* **Social:** seguir y dejar de seguir.
* **PWA y privacidad:**
  * El service worker controla la app con el caché versionado.
  * El feed offline se marca como copia desactualizada.
  * El logout borra el snapshot.
  * Una actividad privada no aparece para otra cuenta.

## 12. Problemas conocidos y restricciones

* La entrega de las notificaciones depende del servicio push del navegador. En Android, con ahorro de batería agresivo, pueden demorar.
* Sin `VITE_GOOGLE_MAPS_API_KEY`, el mapa muestra un aviso y la app sigue funcionando con la búsqueda por nombre.
* El chunk principal pesa unos 560 kB (170 kB gzip), sobre todo por MUI. Las páginas con mapa ya se cargan bajo demanda.
* En el perfil propio, las pestañas Pública/Privada separan lo que ya se cargó. Si en una página hay pocas actividades de un tipo, puede hacer falta «Cargar más».
* TODO: restricciones encontradas al probar en el dispositivo.

## 13. Uso de inteligencia artificial generativa

* **Claude Code (Anthropic):**
  * Planificación de la entrega a partir del enunciado.
  * Lectura del Figma mediante su MCP: pantallas y tokens del theme.
  * Implementación del frontend en React y del emisor de push dirigido.
  * Pruebas unitarias y de navegador, y redacción de este documento.
  * Las decisiones de diseño y de alcance las tomó el grupo durante el trabajo.
* TODO: otras herramientas usadas por el grupo y su finalidad.

El grupo revisó el código entregado y responde por él.
