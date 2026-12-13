import { List, Stack, Typography } from "@mui/material";

import { useSession } from "../../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../../hooks/useApiRequest.js";
import { api } from "../../services/apiClient.js";
import { ListSkeleton } from "../common/Skeletons.jsx";
import RestaurantListItem from "./RestaurantListItem.jsx";

const RECENT_RESTAURANTS_LIMIT = 5;

// Restaurants of the viewer's latest visits, newest first and without repeats.
function recentlyVisited(activityPage) {
  const restaurants = new Map();
  for (const item of activityPage.items) {
    if (item.type === "visit" && !restaurants.has(item.visit.restaurant.id)) {
      restaurants.set(item.visit.restaurant.id, item.visit.restaurant);
    }
  }
  return [...restaurants.values()].slice(0, RECENT_RESTAURANTS_LIMIT);
}

// The "Visitados recientemente" shortcut of the Figma, in "¿Dónde estás?" and
// in Buscar. It is a convenience, so a failed load or no visits simply leave
// it out; while it loads, placeholder rows hold its place.
export default function RecentlyVisited({ restaurantPath = (restaurant) => `/restaurants/${restaurant.id}` }) {
  // Opened offline with no saved copy, the app does not know who the user is.
  const { user } = useSession();
  const handle = user?.handle;
  const activity = useApiRequest(
    (signal) => (handle ? api.users.activity(handle, {}, { signal }) : Promise.resolve({ items: [] })),
    [handle],
  );
  const restaurants = activity.status === REQUEST_STATUS.SUCCESS ? recentlyVisited(activity.data) : [];
  if (
    !handle ||
    activity.status === REQUEST_STATUS.ERROR ||
    (activity.status === REQUEST_STATUS.SUCCESS && !restaurants.length)
  ) {
    return null;
  }
  const isLoading = activity.status === REQUEST_STATUS.LOADING;
  return (
    <Stack spacing={1} aria-busy={isLoading}>
      <Typography variant="subtitle2" component="h2">
        Visitados recientemente
      </Typography>
      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : (
        <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
          {restaurants.map((restaurant) => (
            <RestaurantListItem key={restaurant.id} restaurant={restaurant} to={restaurantPath(restaurant)} />
          ))}
        </List>
      )}
    </Stack>
  );
}
