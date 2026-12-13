import SearchIcon from "@mui/icons-material/Search";
import { Button, Stack } from "@mui/material";
import { useCallback } from "react";
import { Link as RouterLink } from "react-router-dom";

import { useCursorList } from "../../hooks/useCursorList.js";
import { api } from "../../services/apiClient.js";
import { emptyPage, MINIMUM_TERM_LENGTH } from "../../utils/search.js";
import SearchResults from "../common/SearchResults.jsx";
import { EmptyState } from "../common/StateView.jsx";
import RestaurantListItem from "./RestaurantListItem.jsx";

// Restaurants by name, used by Buscar and by "¿Dónde estás?". `restaurantPath`
// decides where a result leads; `createSearch` is appended to the creation
// form's URL so it can come back to the same flow. When `shortTermHint`
// brings its own "Crear restaurante" (`hintOffersCreate`), it is not repeated.
export default function RestaurantSearch({
  term,
  restaurantPath = (restaurant) => `/restaurants/${restaurant.id}`,
  createSearch = "",
  shortTermHint,
  hintOffersCreate = false,
}) {
  const fetchPage = useCallback(
    ({ cursor, signal }) =>
      term.length < MINIMUM_TERM_LENGTH ? emptyPage() : api.restaurants.search({ q: term, cursor }, { signal }),
    [term],
  );
  const results = useCursorList(fetchPage, [term]);
  const createPath = `/restaurants/new?name=${encodeURIComponent(term)}${createSearch}`;

  return (
    <Stack spacing={2}>
      <SearchResults
        list={results}
        term={term}
        shortTermHint={shortTermHint}
        renderItem={(restaurant) => (
          <RestaurantListItem key={restaurant.id} restaurant={restaurant} to={restaurantPath(restaurant)} />
        )}
        emptyState={
          <EmptyState
            icon={<SearchIcon fontSize="large" />}
            title="Sin resultados"
            description="No encontramos restaurantes con ese nombre. ¿Quieres crearlo tú?"
            action={
              <Button variant="contained" fullWidth component={RouterLink} to={createPath}>
                Crear restaurante
              </Button>
            }
          />
        }
      />
      {/* Creating is offered before searching too, not only after a miss. */}
      {results.items.length > 0 || (term.length < MINIMUM_TERM_LENGTH && !hintOffersCreate) ? (
        <Button variant="contained" component={RouterLink} to={createPath}>
          Crear restaurante
        </Button>
      ) : null}
    </Stack>
  );
}
