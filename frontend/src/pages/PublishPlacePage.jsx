import { Box, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { Navigate, useParams } from "react-router-dom";

import TopBar from "../components/navigation/TopBar.jsx";
import RecentlyVisited from "../components/restaurants/RecentlyVisited.jsx";
import RestaurantSearch from "../components/restaurants/RestaurantSearch.jsx";
import { useDebouncedValue } from "../hooks/useDebouncedValue.js";
import { findActivityAction } from "../utils/activityActions.js";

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
            shortTermHint={<RecentlyVisited restaurantPath={(restaurant) => action.path(restaurant.id)} />}
          />
        </Stack>
      </Box>
    </>
  );
}
