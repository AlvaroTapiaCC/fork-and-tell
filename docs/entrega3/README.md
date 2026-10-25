# Entrega 3: Fork & Tell, frontend en React

## 1. Aplicación e integrantes

* **Aplicación:** Fork & Tell. Grupo 18.
* **Integrantes:** Erik Eckell Vasquez y Alvaro Tapia Cruz.
* **Despliegue:** <https://grupo18.4203.iccuandes.org/>
* **Figma, archivo:** <https://www.figma.com/design/i95qDN67sy8i3GjGFhE5Sy/Entrega1>
* **Figma, prototipo:** <https://www.figma.com/proto/i95qDN67sy8i3GjGFhE5Sy/Entrega1?node-id=24-4434&starting-point-node-id=24%3A4434>
* **Plataforma declarada:** iOS, la misma de la entrega 2.
  * **Dispositivo:** iPhone 15 Pro, iOS 26.6.1.
  * **Navegador para instalar la PWA:** Safari 26.6.1 (Compartir → Agregar a pantalla de inicio).
  * En iOS la app instalada no comparte sesión con Safari: hay que iniciar sesión dentro de la app.

### Cuentas de demostración

Todas con contraseña `demo-password`. Las dos primeras son las de la revisión.

| Cuenta | Correo | Qué muestra |
| --- | --- | --- |
| `@demo` | `demo@example.com` | Sigue a siete personas y a tres restaurantes, y cinco personas la siguen: su feed mezcla autores y restaurantes, y su perfil tiene actividad pública y privada. |
| `@demo2` | `demo2@example.com` | Sigue a `@demo` y a otras tres personas. Lo que publica en público le llega como notificación a `@demo`. |
| `@cata_come`, `@tomas_en_ruta`, `@vale_sabores`, `@mati_cafe`, `@sofi_veggie`, `@diego_ramen` | `<nombre>@forkandtell.cl` (`catalina`, `tomas`, `valentina`, `matias`, `sofia`, `diego`) | La comunidad de vitrina (sección 3.1): reseñas, visitas, fotos, evaluaciones y comentarios recientes. |

`@demo` sigue a `@demo2` y al restaurante Sakura Norte, donde `@demo2` reseñó un
plato: la reseña aparece una sola vez en su feed.

## 2. Cómo ejecutarla localmente

Requisitos: Docker con Compose. Para el frontend fuera de Docker, Node 22.12 o
superior.

```sh
cp .env.example .env                                # VAPID_* y TLS local (ver entrega 2, sección 6)
cp frontend/.env.local.example frontend/.env.local  # VITE_GOOGLE_MAPS_API_KEY (opcional)
docker compose up --build
```

La aplicación queda en `https://localhost:5173` (gateway con TLS local) y la
API en `/docs`. El seed carga las cuentas de demostración y la comunidad de
vitrina. Para probarla desde el teléfono, ver
[HTTPS local](../../backend/docs/https-local.md); en la entrega 2 se usó un
túnel de VS Code, que da un certificado válido sin instalar nada en el iPhone.

> **Si la base local viene de la entrega 2**, el backend no arranca o falla con
> `column "search_name" does not exist`. Las migraciones se linealizaron
> (`0109_create_comments → 0006_create_push_subscriptions`) y la base local
> registra una revisión que cambió de lugar. Hay que recrearla con
> `docker compose down -v` y luego `docker compose up --build`; el seed la
> repuebla.

Sin `VITE_GOOGLE_MAPS_API_KEY` la aplicación funciona igual: los mapas muestran
un aviso, y un restaurante nuevo se ubica con «Usar mi ubicación».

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
| `SEED_DEMO_DATA` | `docker-compose.yml` / variable del repositorio | Cuentas de demostración del curso. Activada por defecto. |
| `SEED_SHOWCASE_DATA` | `docker-compose.yml` / secreto `BACKEND_ENV` | Comunidad de vitrina del grupo (sección 3.1). Requiere `SEED_DEMO_DATA`. |

La clave de Maps queda dentro del bundle, como toda variable `VITE_`. Su
protección es la restricción por referente HTTP en Google Cloud (el subdominio
del grupo y `localhost`) y la limitación a Maps JavaScript API, no el secreto.
Ninguna clave está versionada.

## 3. Despliegue

Se usa el mecanismo provisto: cada `push` a `main` ejecuta
`.github/workflows/deploy.yml` en el runner del curso, que construye
`gateway/Dockerfile.production` (build de Vite servido por nginx) y levanta
`docker-compose.deploy.yml`. El workflow también se puede ejecutar a mano
desde Actions («Run workflow»), eligiendo la rama; así se probó la rama de la
entrega antes de mezclarla en `main`.

* El service worker se publica como `/sw.js`, que es el nombre que `gateway/production.conf` sirve sin caché, y el resto de las rutas cae en `index.html`, así que las URL profundas funcionan.
* La comunidad de vitrina se activa en el servidor con el secreto `BACKEND_ENV` = `SEED_SHOWCASE_DATA=true`, que el workflow agrega al entorno del backend. El seed solo inserta lo que falta, así que volver a desplegar no duplica nada.
* La base del servidor no tuvo el problema de migraciones de la sección 2: el primer despliegue aplicó la cadena completa.

### 3.1 Seed de vitrina

Las pruebas del backend del curso verifican el contenido exacto de su seed
(`backend/app/db/fixtures.py`), así que no se modificó. La comunidad del grupo
vive aparte, en [`backend/app/db/showcase.py`](../../backend/app/db/showcase.py),
y solo se carga con `SEED_SHOWCASE_DATA`:

* Seis personas con seguimientos entre ellas y con `@demo` y `@demo2`.
* Visitas, fotos de platos con reseña, fotos de cartas y locales, evaluaciones y comentarios con respuestas, repartidos en los restaurantes del seed del curso, y algo de actividad privada.
* Fechas relativas al momento del seed («hace 32 minutos», «hace 3 días»), para que el feed se vea vivo.
* Las fotografías son de Wikimedia Commons, con licencias libres (CC0, dominio público, CC BY y CC BY-SA). Autor, licencia y fuente de cada una están en [`backend/app/db/assets/showcase/CREDITS.md`](../../backend/app/db/assets/showcase/CREDITS.md).

`backend/tests/test_showcase_seed.py` comprueba que el seed se aplica una sola
vez, que en las pruebas queda apagado, y que sus datos respetan las reglas de
la API (handles válidos, reseñas sobre platos, fotos de una evaluación propias
y del mismo restaurante, comentarios solo sobre fotos públicas).

## 4. Mapa de las diecisiete épicas

| # | Épica | Ruta |
| --- | --- | --- |
| 1 | Registro e inicio de sesión | `/welcome`, `/register`, `/account-created`, `/login` |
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
| 13 | Seguir usuarios | botón en `/users/:handle`, en los resultados de `/search?tab=people` y en «Activos en tu feed» |
| 14 | Seguir restaurantes | botón en `/restaurants/:id` |
| 15 | Feed | `/` |
| 16 | Visitas de personas conocidas | bloque en `/restaurants/:id` |
| 17 | Comentar fotografías | `/photos/:id` y `/reviews/:id` |

Para registrar una experiencia hay dos caminos:

* El botón «+» del feed abre `/publish` («¿Qué quieres registrar?»): check-in, foto de plato, fotos del menú o el local, o evaluación. Luego `/publish/:acción` («¿Dónde estás?») pide el restaurante, con los visitados recientemente y la opción de crearlo; desde ahí se llega al formulario de la acción.
* Desde la ficha de un restaurante, el «+» abre `/restaurants/:id/activity` («Nueva actividad»), porque el lugar ya se conoce.

Antes de escribir, Buscar muestra en Restaurantes los visitados recientemente,
accesos a «Cerca de ti» y al mapa, «Crear restaurante» y la lista para
explorar; en Personas, las personas activas en el feed, con su botón de seguir.

## 5. Decisiones que cambiaron respecto del Figma

| Figma | Implementación | Razón |
| --- | --- | --- |
| Campana con contador de notificaciones | La campana abre los ajustes de Web Push, cambia de icono si está activa y explica qué se notifica | El backend no guarda notificaciones; así el botón explícito de push queda visible en todas las pantallas. |
| Pantalla «Notificaciones» con la lista de avisos | Omitida | Por la misma razón: no hay bandeja que mostrar. Lo publicado por quienes se sigue queda en el feed. |
| «Me gusta» con contador en las tarjetas | Omitido | No está en las diecisiete épicas ni en el backend. Se conserva el icono de comentarios. |
| Pantalla «Recuperar contraseña» | Omitida | El backend no la ofrece. |
| Login con «correo o handle» | Solo correo | `POST /auth/login` recibe `email`. |
| «Editar perfil» | Omitido | No hay endpoint de edición de perfil. |
| Contadores visitas/reseñas en el perfil | Actividad, seguidores y siguiendo | Son los contadores que entrega `GET /users/{handle}`. |
| Duplicado: «No, es uno distinto, crear igual» | Solo «Ver este restaurante» | El backend rechaza el duplicado; no hay forma de forzarlo. |
| Crear restaurante con nombre, dirección y estilos | Además, ubicación: «Usar mi ubicación» o tocar el mapa | El backend exige latitud y longitud. «Usar mi ubicación» (geolocalización del navegador) permite crearlo aunque el mapa no cargue; normalmente se crea estando en el lugar. |
| «Guardar como borrador» al fallar una publicación | Mensaje de error y reintento | Las escrituras offline están fuera de alcance. Al reintentar no se repiten las fotos ya subidas. |
| «+» del feed: «¿Dónde estás?» y luego «Nueva actividad» | Primero «¿Qué quieres registrar?» y luego «¿Dónde estás?» | En las pruebas, partir por el lugar sin decir para qué confundía. «¿Dónde estás?» es una vista propia y no marca «Buscar» en la barra inferior. |
| Restaurantes/Personas como píldora segmentada | `Tabs` de MUI a todo el ancho | Es el componente de MUI para alternar vistas, consistente con Pública/Privada del perfil; la píldora se reserva para elegir un valor (la visibilidad). |
| Buscar personas por «Nombre o handle» | «Handle (@usuario)» | El backend busca solo por handle, por privacidad (épica 12 en `backend/docs/api.md`); prometer búsqueda por nombre sería engañoso. |
| «Personas que sigues estuvieron aquí» con avatares compactos | Lista con handle y fecha | Dice quién estuvo y cuándo, que es lo que pide la épica 16. |
| «Reseñas recientes» en la ficha | Fotos de la comunidad con pestañas Platos/Menú/Instalaciones y evaluaciones recientes | La épica 6 pide mostrar las fotos de los tres tipos; cada reseña se abre desde su foto. |
| Portada de la ficha | La foto pública más reciente del local (o, si no hay, de un plato) | El restaurante no tiene foto propia ni dueño: es contenido de la comunidad. |
| Botón «Dejar de seguir» bajo la dirección | Seguir y dejar de seguir siempre a la derecha del nombre | El botón no salta de lugar al presionarlo. |
| Foto de plato en dos pasos (elegir foto, datos del plato) | Un solo formulario | Menos pasos; la previsualización y el progreso de carga quedan a la vista. |
| Evaluación con una pantalla «Fotos extra» | Las fotos se agregan en el mismo formulario | Menos pasos. |
| Comentarios en una hoja inferior sobre el feed | Comentarios en la página de la publicación | La publicación necesita una URL propia para abrirla desde una notificación. |
| Mapa con barra «Buscar en el mapa…» | Sin barra; botones de filtros y «Mi ubicación» | La búsqueda por nombre ya está en Buscar. |
| Mapa limpio, solo con calles y restaurantes | El mapa de Google con sus puntos de interés | Ocultarlos requiere un Map ID con estilo en la consola de Google Cloud, que no se alcanzó a configurar. Los marcadores propios se destacan, y el seleccionado crece. |
| Nacionalidad con bandera | Emoji de la bandera | En iOS y Android se ve la bandera; Windows muestra las dos letras del país. |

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
  * Superficies `surfaceContainerHigh`/`Highest` para chips y fondos de imagen, y `primaryContainer` `#cfe9d9` para el resumen de evaluaciones.
* **Tipografía:** Roboto, la del Figma, con la escala M3 que usan las pantallas (headline medium 28/36, title small 14/20 500, botón 15/26 500). La fuente se empaqueta con `@fontsource/roboto` (subconjunto latino) para que el service worker la precachee y funcione offline.
* **Forma:** `borderRadius` 4. Las tarjetas usan 12.
* **Componentes ajustados en el theme, como en el Figma:**
  * Las estrellas de `Rating` usan el verde primario, no el ámbar de MUI.
  * El selector Público/Privado (`ToggleButtonGroup`) es una píldora con la opción elegida rellena.
  * El documento no rebota en los bordes (`overscroll-behavior: none`), así que las barras superior e inferior no se mueven.
* **Pantallas de acceso:** usan `authTheme`, una variante oscura del mismo theme. Les da el fondo verde y los controles claros del Figma sin escribir colores en los componentes.
* **Localización:** `esES` de MUI, para que los textos accesibles que genera la biblioteca (las estrellas de `Rating`, por ejemplo) estén en español.

Ningún componente contiene valores hexadecimales. Los iconos vienen de
`@mui/icons-material`.

## 7. Arquitectura del frontend

```text
frontend/src/
├── app/          App, router (createBrowserRouter), RootLayout, guards de ruta
├── pages/        una página por vista direccionable, más RouteErrorPage
├── components/   activity, comments, common, navigation, photos, restaurants, users
├── hooks/        useApiRequest, useCursorList, usePhotoUploads, usePush, useServiceWorker, …
├── services/     apiClient, offlineFeedStore, pushController, photoUpload, serviceWorker
├── contexts/     SessionContext, FeedbackContext
├── theme/        theme.js
├── utils/        activity, activityActions, format, formik, search
└── sw.js         service worker (procesado por el build)
```

* **Enrutamiento:** React Router 7. Cada vista tiene su URL, el botón de retroceso funciona y una URL compartida o recargada abre la vista.
  * `ProtectedRoute` lleva a `/welcome` o a `/login?next=…` sin sesión. Solo una sesión expirada recuerda la página; cerrar sesión a propósito vuelve a la bienvenida, y el siguiente inicio de sesión parte en el feed.
  * `PublicOnlyRoute` devuelve a `next` después de iniciar sesión, solo si es una ruta interna. Después de registrarse lleva a «¡Cuenta creada!».
  * Las pantallas que siguen a un formulario enviado («¡Publicado!», «¡Restaurante creado!») hacen que «Volver» lleve a la ficha y no al formulario.
  * Un error inesperado al dibujar una vista muestra `RouteErrorPage` («Algo salió mal · Volver al inicio») en vez de la pantalla de desarrollo de React Router.
  * La autorización real siempre la hace el backend.
* **Sesión:** `SessionContext` consulta `/auth/session` y expone `status` (`loading`, `authenticated`, `anonymous`, `offline`), `user`, `login`, `register` y `logout`.
  * El cliente HTTP avisa de cualquier `401` (salvo credenciales incorrectas en el login) y la sesión pasa a anónima en toda la app.
  * Al recuperar la conexión, la sesión se vuelve a validar.
* **Obtención de datos:** un cliente propio sobre `fetch` (`services/apiClient.js`), agrupado por dominio (`api.auth`, `api.restaurants`, `api.users`, …).
  * Usa URLs relativas `/api/v1/...` y `credentials: "include"`, y distingue errores de red de respuestas HTTP (`ApiError.kind`).
  * Los hooks `useApiRequest` y `useCursorList` cancelan la solicitud con `AbortController` al desmontar o al cambiar de dependencias, y guardan cada respuesta con la clave de la solicitud que la produjo. Una respuesta tardía nunca reescribe una vista que ya cambió, y nunca se muestran datos de la vista anterior.
  * No se agregó una biblioteca de datos: el caso cabe en dos hooks pequeños y la cancelación queda explícita.
  * El feed se actualiza deslizando hacia abajo desde arriba, o tocando «Feed» en la barra inferior estando en el feed. El refresco mantiene las publicaciones en pantalla hasta que llegan las nuevas, actualiza la copia offline y no se intenta sin conexión.
  * Lo que tarda en cargar se reserva con esqueletos de su misma forma (`Skeletons.jsx`: filas, chips, portada), para que nada aparezca de golpe ni haga saltar la página.
* **Formularios:** Formik + Yup, lo visto en clase. Cada formulario declara un esquema con las mismas reglas del backend, muestra los errores por campo y deshabilita el envío mientras la solicitud está en curso o sin conexión.
* **Componentes reutilizados:**
  * `ActivityCard` sirve en feed, perfil, ficha y detalles.
  * `VisibilitySelect` está en los cuatro formularios de actividad.
  * `PhotoPicker` + `usePhotoUploads` se usan en fotos y evaluación.
  * `ActivityOptionList` (las cuatro acciones de registro) sirve en «Nueva actividad» y en «¿Qué quieres registrar?».
  * `RestaurantSearch` y `SearchResults` sirven en Buscar y en «¿Dónde estás?», y `RecentlyVisited` en ambos.
  * Además: `StateView` (carga, vacío, error de red, error del servidor), `PublishedState` (todas las pantallas de éxito), `FollowButton` (personas y restaurantes, optimista con reversión), `CommentThread` y `RestaurantMap`.
* **Subida de fotos:** usa `XMLHttpRequest`, porque `fetch` no informa el progreso de subida. Valida tipo y tamaño antes de enviar, muestra la previsualización y una barra de progreso por archivo, y sube una solicitud por foto con un `upload_group` compartido.
* **Mapa:** usa `@vis.gl/react-google-maps`.
  * Las páginas con mapa se cargan bajo demanda.
  * Mientras carga Google Maps se ve «Cargando mapa…»; si falla, un aviso con «Reintentar».
  * El área se pide en el evento `idle` y no se vuelve a pedir si está contenida en la última respuesta completa.
  * Al tocar un marcador aparece la tarjeta del Figma (nombre, estilos, dirección y distancia, «Ver restaurante»), y el marcador se destaca.
  * «Mi ubicación» centra el mapa y muestra la posición; sin permiso, el mapa sigue libre.
  * La cercanía solo consulta al pulsar «Aplicar filtros».
  * Sin permiso de geolocalización se ofrece la búsqueda por nombre y el mapa libre.
* **Accesibilidad:**
  * Los campos tienen etiquetas asociadas (el de comentarios, una invisible para lectores de pantalla) y las fotos tienen `alt` (descripción o plato).
  * Los estados se anuncian en regiones `aria-live` o con `role="alert"`.
  * Los formularios son navegables con teclado y las áreas táctiles son de MUI.
* **Calidad:** ESLint marca como error las *system props* de MUI (`<Stack alignItems="center">`), que MUI 9 ignora sin avisar; los valores de layout van en `sx`.

## 8. Qué cambió en el service worker y el almacén offline

* **Precache generado desde el build.** Un plugin de 25 líneas en `vite.config.js` (sin dependencias nuevas) emite `/sw.js` a partir de `src/sw.js`.
  * Inyecta la lista real de archivos con hash, incluidos los chunks diferidos y las fuentes.
  * La versión del caché es un hash de esa lista: un build nuevo instala un caché nuevo y `activate` borra los demás.
  * Antes se precacheaba una lista escrita a mano y se leía `index.html`.
* **Actualización sin mezclar builds.** La versión nueva espera. La app muestra «Hay una nueva versión», envía `SKIP_WAITING` y recarga al cambiar de controlador.
  * La app busca una versión nueva al volver a primer plano y cada cinco minutos mientras está abierta. Una app instalada en iOS se reanuda desde segundo plano en vez de recargarse, así que sin esto solo se enteraba al cerrarla del todo. Cada revisión descarga solo `sw.js`.
  * La recarga ocurre solo cuando una versión reemplaza a otra. En la primera visita no hay versión anterior: el service worker toma una página que ya cargó, y recargarla solo hacía parpadear la pantalla.
* **Registro solo en producción.** El servidor de desarrollo de Vite no tiene archivos precacheables.
* **`notificationclick` con `postMessage`.** Si hay una ventana abierta, el service worker la enfoca y le envía `{type: "NAVIGATE", url}`, y la app navega con el router. Si no hay ninguna, abre la URL profunda directamente.
* **IndexedDB (`fork-and-tell-offline`, versión 2).**
  * Ahora guarda las fotos de cualquier clase de actividad, indexadas por `content_url`, y no solo las de reseñas. La migración a la versión 2 descarta la copia anterior.
  * El snapshot guarda `userId`: el feed offline solo se muestra si pertenece al usuario de la última sesión verificada.
  * El logout lo borra.
* **iOS:** el `index.html` declara la app como instalable en iOS y dibuja bajo la barra de estado (`apple-mobile-web-app-status-bar-style`), y las barras de la app cubren esa zona y la del indicador de inicio (`safe-area-inset`).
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
* **Entrega con la app cerrada:** cada envío lleva TTL de 12 horas y `Urgency: high`. Sin TTL (pywebpush usa 0 por omisión), el servicio push puede descartar el aviso si el dispositivo está inactivo. Un error de red o un tiempo de espera agotado (10 s) se registra y conserva la suscripción.
* **Payload:** `{title, body, type, id, url}`. La `url` es la ruta de la app: `/visits/{id}`, `/evaluations/{id}` o `/photos/{id}`. Para un grupo de fotos, que llega con el id del grupo, se usa la primera foto del grupo.
* **Reglas del backend:** una actividad privada no notifica, una persona que sigue al autor y al restaurante recibe un solo aviso, y reseñar o comentar no notifica.
* **Ciclo de la suscripción:** no cambia respecto de la entrega 2. El permiso se pide solo desde el botón de la campana; el logout elimina la suscripción en el backend, hace `unsubscribe` y limpia IndexedDB; un nuevo login no la reactiva solo.
* **En el iPhone**, Safari solo ofrece Web Push a la app instalada. Si se abre la campana desde una pestaña de Safari, el diálogo explica cómo agregarla a la pantalla de inicio en vez de decir que el navegador no admite notificaciones.

## 10. Evidencia

Las capturas están en esta carpeta pública de Google Drive:
<https://drive.google.com/drive/folders/1g_Z8vye9m_OlI4EpaycQ0UL0af2b7Ggb?usp=sharing>

Se tomaron en el iPhone 15 Pro (iOS 26.6.1), con la PWA instalada desde
<https://grupo18.4203.iccuandes.org/> con Safari 26.6.1, y muestran:

1. **La aplicación instalada:** el ícono de Fork & Tell en la pantalla de inicio y la aplicación abierta a pantalla completa en el feed.
2. **La operación offline:** la aplicación se cerró, se activó el modo avión y se volvió a abrir; el feed persistido se consulta en modo de solo lectura, con los avisos «Sin conexión» y «Estás viendo una copia guardada…».
3. **Una notificación dirigida con la aplicación cerrada:** `@demo2` registró una visita pública; `@demo`, que la sigue, recibió el aviso con la aplicación cerrada, y al tocarlo se abrió esa visita.

## 11. Pruebas

```sh
# Backend (canónico)
docker compose --profile test up --build --abort-on-container-exit --exit-code-from backend-tests backend-tests
docker compose --profile test down --remove-orphans
# 349 passed

# Frontend
cd frontend && npm test     # 8 archivos, 36 pruebas
cd frontend && npm run lint # sin errores ni advertencias
cd frontend && npm run build
```

Las pruebas del backend agregadas por el grupo cubren:

* El emisor dirigido: solo reciben los destinatarios, con varias suscripciones por persona; una suscripción que falla no bloquea a las demás; un grupo de fotos abre su primera foto; sin VAPID no se envía nada; cada envío lleva TTL, `Urgency` y tiempo de espera, y un error de red conserva la suscripción.
* El seed de vitrina (sección 3.1).

Las del frontend cubren el cliente HTTP, el controlador de push (incluido el
iPhone sin instalar), la cancelación y el refresco de `useCursorList`, el
gesto de deslizar para actualizar, componentes, la
pantalla de error de una vista (que vuelve al inicio sin recargar) y los
formatos (plurales, banderas, estilos de comida).

Además, una prueba automatizada en Chrome (puppeteer, viewport de 412 px)
recorre la app contra el stack local con tres sesiones independientes: una
cuenta nueva, `@demo2` y `@demo`. Sus 39 pasos pasan:

* **Cuenta:** handle y correo tomados marcados en su campo, registro y «¡Cuenta creada!», logout y login, credenciales incorrectas.
* **Descubrimiento:** búsqueda de restaurantes, creación con «Usar mi ubicación» y «¡Restaurante creado!», rechazo del duplicado, ficha.
* **Registro de la experiencia:** check-in público y privado, rechazo de un archivo que no es imagen, foto de plato con previsualización, reseña, fotos del menú en un mismo acto, evaluación con foto del local, segunda evaluación rechazada con un mensaje claro.
* **Social:** buscar y seguir desde los resultados, dejar de seguir y volver a seguir desde el perfil, seguir un restaurante, comentar y responder, visitas de personas conocidas.
* **Verificación mínima en local:** lo privado no aparece para otra cuenta (perfil, feed y ficha), el feed sin duplicados aunque se siga al autor y al restaurante, recarga de una URL profunda, feed offline como copia desactualizada, el logout borra IndexedDB, y una sesión invalidada lleva al login.
* **Mapa y cercanía sin clave de Maps:** aviso y app usable, lista ordenada por distancia, y permiso de ubicación denegado.
* **Accesibilidad:** fotos con `alt` y campos con etiqueta en las pantallas principales.

El mapa con la clave real (carga, desplazamiento, marcadores y tarjeta, «Mi
ubicación») se verificó a mano sobre el despliegue, para no gastar la cuota de
Google Maps en pruebas automatizadas.

## 12. Problemas conocidos y restricciones

* **iOS, al abrir la app instalada:** durante menos de medio segundo puede verse una franja clara bajo la barra inferior. WebKit arranca la vista con un tamaño provisional y lo corrige un instante después; la barra se ubica según el tamaño informado. Se probó pintar esa zona (`background_color` del manifest y fondo del documento) sin resultado, y se descartó.
* **iOS, al cerrar el teclado** en un campo al final de la página (comentarios): puede quedar un bloque claro bajo la barra inferior hasta desplazar la página o enviar. Probablemente tiene el mismo origen. Se probaron varias técnicas (reajustar el desplazamiento, una estructura de pantalla única con el documento bloqueado) y ninguna lo resolvió sin romper otra cosa, así que se dejó documentado.
* **iOS y el manifest:** iOS lee la configuración de instalación (barra de estado, nombre, colores) solo al agregar la app a la pantalla de inicio. Hay que instalarla desde el despliegue final; las actualizaciones posteriores llegan por el service worker.
* La entrega de las notificaciones depende del servicio push de Apple; con el modo de bajo consumo pueden demorar.
* El mapa muestra los puntos de interés de Google (otros negocios, transporte) junto a los restaurantes; ocultarlos requiere un Map ID con estilo (sección 5).
* Sin `VITE_GOOGLE_MAPS_API_KEY`, el mapa muestra un aviso y la app sigue funcionando con la búsqueda por nombre y «Usar mi ubicación».
* El backend permite a cualquier usuario autenticado modificar o eliminar cualquier restaurante (`PATCH`/`DELETE`, resto del CRUD de la entrega 2 y fuera de las épicas). La app no expone esas acciones a propósito.
* El chunk principal pesa unos 560 kB (172 kB gzip), sobre todo por MUI. Las páginas con mapa ya se cargan bajo demanda.
* En el perfil propio, las pestañas Pública/Privada separan lo que ya se cargó. Si en una página hay pocas actividades de un tipo, puede hacer falta «Cargar más».
* Las banderas de la nacionalidad son emoji: en Windows se ven como las dos letras del país.

## 13. Uso de inteligencia artificial generativa

Ambos integrantes usaron **Claude Code (Anthropic) con el modelo Claude Opus 5.5**:

* **Entrega inicial (Erik):**
  * Planificación de la entrega a partir del enunciado.
  * Lectura del Figma mediante su MCP: pantallas y tokens del theme.
  * Migración del frontend a React con MUI, el theme y el emisor de push dirigido.
  * Pruebas unitarias y de navegador, y la primera versión de este documento.
* **Revisión y cierre (Alvaro):**
  * Comparación pantalla por pantalla con el Figma, mediante su MCP, y corrección de las diferencias.
  * Diagnóstico y corrección de los errores encontrados al probar en el iPhone (layout de MUI 9, barra de estado, recarga en la primera visita, uso sin conexión), y mejoras de flujo y de carga.
  * El seed de vitrina, incluida la búsqueda de fotografías con licencia libre en Wikimedia Commons.
  * Una prueba automatizada de navegador sobre el stack local, y la actualización de este documento.
* Las decisiones de diseño y de alcance las tomó el grupo durante el trabajo, a partir de las pruebas de sus integrantes en el dispositivo.

El grupo revisó el código entregado y responde por él.
