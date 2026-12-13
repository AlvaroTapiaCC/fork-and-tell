// The four ways to register an experience, shared by "Nueva actividad" (the
// restaurant is already known) and the "+" flow (what first, then where).
export const ACTIVITY_ACTIONS = Object.freeze([
  {
    key: "check-in",
    title: "Hacer check-in",
    description: "Registra que estuviste en el restaurante",
    path: (restaurantId) => `/restaurants/${restaurantId}/check-in`,
  },
  {
    key: "dish",
    title: "Publicar foto de un plato",
    description: "Sube una foto y opcionalmente reséñala",
    path: (restaurantId) => `/restaurants/${restaurantId}/photos/new?kind=dish`,
  },
  {
    key: "menu",
    title: "Publicar fotos del menú o instalaciones",
    description: "Muestra la oferta o los espacios",
    path: (restaurantId) => `/restaurants/${restaurantId}/photos/new?kind=menu`,
  },
  {
    key: "evaluate",
    title: "Evaluar el restaurante",
    description: "Califica comida, servicio, ambiente y precio",
    path: (restaurantId) => `/restaurants/${restaurantId}/evaluate`,
  },
]);

export function findActivityAction(key) {
  return ACTIVITY_ACTIONS.find((action) => action.key === key) ?? null;
}
