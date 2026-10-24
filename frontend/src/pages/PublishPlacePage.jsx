import { Box, List, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";

import { ListSkeleton } from "../components/common/Skeletons.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantListItem from "../components/restaurants/RestaurantListItem.jsx";
import RestaurantSearch from "../components/restaurants/RestaurantSearch.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useDebouncedValue } from "../hooks/useDebouncedValue.js";
import { api } from "../services/apiClient.js";
import { findActivityAction } from "../utils/activityActions.js";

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

// The "Visitados recientemente" shortcut of the Figma. It is a convenience
// over the search below, so a failed load or no visits simply leave it out;
// while it loads, placeholder rows hold its place.
function RecentlyVisited({ action }) {
  const { user } = useSession();
  const activity = useApiRequest((signal) => api.users.activity(user.handle, {}, { signal }), [user.handle]);
  const restaurants = activity.status === REQUEST_STATUS.SUCCESS ? recentlyVisited(activity.data) : [];
  if (activity.status === REQUEST_STATUS.ERROR || (activity.status === REQUEST_STATUS.SUCCESS && !restaurants.length)) {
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
            <RestaurantListItem key={restaurant.id} restaurant={restaurant} to={action.path(restaurant.id)} />
          ))}
        </List>
      )}
    </Stack>
  );
}

// Second step of the "+" button: where it happened. A screen of its own, not
// the Buscar tab, so the bottom navigation does not claim it.
export default function PublishPlacePage() {
  const { actionKey } = useParams();
  const action = findActivityAction(actionKey);
  const [term, setTerm] = useState("");
  const debouncedTerm = useDebouncedValue(term.trim());

  if (!action) {
    return <Navigate to="/publish" replace />;
  }

  return (
    <>
      <TopBar title="¿Dónde estás?" showBack />
      <Box sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            {action.title}: elige el restaurante.
          </Typography>
          <TextField
            label="Buscar restaurante"
            placeholder="Ej. La Picada"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            type="search"
            autoComplete="off"
          />
          <RestaurantSearch
            term={debouncedTerm}
            restaurantPath={(restaurant) => action.path(restaurant.id)}
            createSearch={`&action=${action.key}`}
            shortTermHint={<RecentlyVisited action={action} />}
          />
        </Stack>
      </Box>
    </>
  );
}
