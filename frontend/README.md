# Frontend: React, Vite y MUI

La aplicación cliente de Fork & Tell es una SPA en React sobre Vite, con
componentes y theme de MUI, enrutamiento con React Router y formularios con
Formik + Yup. Conserva las capacidades de PWA de la entrega 2: manifest,
service worker, copia offline del feed en IndexedDB y Web Push.

La descripción completa (épicas por ruta, theme, arquitectura, service worker y
push) está en [docs/entrega3/README.md](../docs/entrega3/README.md). **El
contrato de la API, por épica, está en
[backend/docs/api.md](../backend/docs/api.md).**

```text
src/
├── app/          App, router, RootLayout y guards de ruta
├── pages/        una página por vista direccionable
├── components/   activity, comments, common, navigation, photos, restaurants, users
├── hooks/        useApiRequest, useCursorList, usePhotoUploads, usePush, …
├── services/     apiClient, offlineFeedStore, pushController, photoUpload, serviceWorker
├── contexts/     SessionContext, FeedbackContext
├── theme/        theme.js (único lugar con colores)
├── utils/        activity, format, formik
└── sw.js         service worker; el build le inyecta la lista de precache
```

## Arquitectura local: un solo origen

El navegador entra siempre por el gateway nginx. nginx decide el servicio de
destino según el path, sin exponer esa topología al JavaScript:

```text
navegador -> gateway nginx -> /, assets (build) -> vite preview
                          \-> /api/*            -> FastAPI
                          \-> /healthz, /docs   -> FastAPI
```

El frontend llama, por ejemplo, a `fetch("/api/v1/auth/login")`. Como la URL es
relativa, conserva el esquema, el host y el puerto de la página. El resultado es
un solo **origen web**, sin una IP, un nombre mDNS ni un dominio dentro del
código. En el despliegue, nginx sirve el build estático y hace proxy de `/api`
([DEPLOY.md](../DEPLOY.md)). Toda ruta que no sea un archivo responde
`index.html`, así que las URL profundas de la SPA funcionan al recargar.

## Ejecutar con Docker Compose

Desde la raíz del repositorio:

```console
cp frontend/.env.local.example frontend/.env.local   # clave de Google Maps
docker compose up --build
```

La imagen del frontend ejecuta `npm run build` y sirve `dist/` con
`vite preview`. Es el build de producción, así que el manifest, los iconos y el
service worker se prueban con sus rutas reales. Cada cambio en `frontend/`
requiere `docker compose up --build`; para iterar rápido, usa la sección
siguiente.

Para abrir la aplicación desde un teléfono con HTTPS, sigue la guía de
[HTTPS local y acceso desde un teléfono](../backend/docs/https-local.md).

## Ejecutar Vite directamente

Requiere Node.js 22.12 o posterior:

```console
docker compose up db backend

# En otra terminal
cd frontend
npm ci
npm run dev
```

Detén antes el gateway de Compose, porque usa el mismo puerto. Vite hace proxy
de `/api`, `/healthz` y `/docs` hacia `http://localhost:8000`, pero ese proxy
no forma parte del build. **En modo desarrollo no se registra el service
worker**; para probar offline, push o la instalación, usa el gateway de Compose.

## Comandos

```console
npm run dev       # servidor de desarrollo
npm run build     # dist/ y dist/sw.js con la lista de precache del build
npm run preview   # sirve dist/ localmente
npm test          # Vitest + Testing Library
npm run lint      # ESLint (incluye las reglas de hooks de React)
```

`dist/` no se versiona.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | Mapa, cercanía y ubicación de un restaurante nuevo. Va en `frontend/.env.local`, que no se versiona; `frontend/.env.local.example` documenta el nombre. |
| `VITE_API_PROXY_TARGET` | Solo para `npm run dev`: destino del proxy (por omisión `http://localhost:8000`). |

Todo valor `VITE_` queda dentro del bundle y lo puede ver quien descargue la
aplicación. La clave de Maps se protege con su restricción por referente HTTP en
Google Cloud. Nunca agregues secretos al frontend.

## Convenciones para el desarrollo

- Usa URLs relativas para la API (`/api/v1/...`), siempre a través de
  `services/apiClient.js`, que agrega `credentials: "include"`.
- No intentes leer la cookie `session`: es `HttpOnly`. Quién está conectado lo
  dice `GET /auth/session`, que consulta `SessionContext`.
- Un `401` en cualquier solicitud devuelve toda la app al estado anónimo; no lo
  manejes pantalla por pantalla.
- Obtén datos con `useApiRequest` o `useCursorList`. Ambos cancelan la solicitud
  al desmontar o al cambiar de dependencias y distinguen carga, error y
  contenido.
- Los colores, espaciados y tipografías vienen del theme. No escribas valores
  hexadecimales en componentes.
- Reutiliza `ActivityCard`, `VisibilitySelect`, `PhotoPicker`, `StateView` y
  `FollowButton` en vez de reimplementarlos.
- Las escrituras requieren conexión: los formularios se deshabilitan offline y
  no existe cola de escrituras.
- `/api` está reservado para el backend; no definas rutas de React bajo ese
  prefijo.
