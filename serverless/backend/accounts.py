"""Lambda de cuentas, con los endpoints de suscripciones Web Push del grupo."""

from mangum import Mangum

from app.api.auth import router as auth_router
from app.api.countries import router as countries_router
from app.api.push import router as push_router
from app.api.users import router as users_router
from app.http import create_app

app = create_app("accounts")
# Extensión del grupo: push_router (GET /push/public-key y POST/DELETE
# /push/subscriptions), con las mismas rutas declaradas en API Gateway.
for router in (auth_router, countries_router, users_router, push_router):
    app.include_router(router, prefix="/api/v1")
handler = Mangum(app, lifespan="off")
