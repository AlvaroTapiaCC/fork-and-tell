import AddIcon from "@mui/icons-material/Add";
import MapIcon from "@mui/icons-material/Map";
import NearMeIcon from "@mui/icons-material/NearMe";
import { Button, List, Stack, Typography } from "@mui/material";
import { useCallback } from "react";
import { Link as RouterLink } from "react-router-dom";

import { LIST_STATUS, useCursorList } from "../../hooks/useCursorList.js";
import { api } from "../../services/apiClient.js";
import LoadMoreButton from "../common/LoadMoreButton.jsx";
import { ListSkeleton } from "../common/Skeletons.jsx";
import { ErrorState } from "../common/StateView.jsx";
import RecentlyVisited from "./RecentlyVisited.jsx";
import RestaurantListItem from "./RestaurantListItem.jsx";

// Without a name to search, the whole collection can still be browsed: the
// backend lists every restaurant when no term is given.
function ExploreRestaurants() {
  const fetchPage = useCallback(({ cursor, signal }) => api.restaurants.search({ cursor }, { signal }), []);
  const restaurants = useCursorList(fetchPage, []);

  let content;
  if (restaurants.status === LIST_STATUS.LOADING) {
    content = <ListSkeleton rows={4} />;
  } else if (restaurants.status === LIST_STATUS.ERROR) {
    content = <ErrorState error={restaurants.error} onRetry={restaurants.reload} />;
  } else {
    content = (
      <>
        <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
          {restaurants.items.map((restaurant) => (
            <RestaurantListItem key={restaurant.id} restaurant={restaurant} />
          ))}
        </List>
        <LoadMoreButton list={restaurants} />
      </>
    );
  }
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h2">
        Explorar
      </Typography>
      {content}
    </Stack>
  );
}

// What Buscar shows before a name is typed: the restaurants the user went to
// lately, shortcuts to the other ways of finding one (or creating it), and
// the collection. "Crear restaurante" sits above the collection, which can be
// long, so it never ends up out of sight.
export default function RestaurantsHome() {
  return (
    <Stack spacing={2.5} sx={{ pt: 1 }}>
      <RecentlyVisited />
      <Stack direction="row" spacing={1}>
        <Button variant="outlined" fullWidth startIcon={<NearMeIcon />} component={RouterLink} to="/nearby">
          Cerca de ti
        </Button>
        <Button variant="outlined" fullWidth startIcon={<MapIcon />} component={RouterLink} to="/map">
          Ver en el mapa
        </Button>
      </Stack>
      <Button variant="contained" fullWidth startIcon={<AddIcon />} component={RouterLink} to="/restaurants/new">
        Crear restaurante
      </Button>
      <ExploreRestaurants />
    </Stack>
  );
}
