import MyLocationIcon from "@mui/icons-material/MyLocation";
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControl,
  FormLabel,
  List,
  Slider,
  Stack,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { ChipsSkeleton } from "../components/common/Skeletons.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantListItem from "../components/restaurants/RestaurantListItem.jsx";
import RestaurantMap, { MapsProvider } from "../components/restaurants/RestaurantMap.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { GEOLOCATION_STATUS, useGeolocation } from "../hooks/useGeolocation.js";
import { api } from "../services/apiClient.js";
import { formatDistance } from "../utils/format.js";

const DEFAULT_RADIUS_METERS = 3000;
// The backend caps a nearby search at fifty kilometers.
const MAX_RADIUS_METERS = 50000;

function LocationRequired({ geolocation, onRequest }) {
  if (geolocation.status === GEOLOCATION_STATUS.DENIED || geolocation.status === GEOLOCATION_STATUS.UNAVAILABLE) {
    return (
      <Alert
        severity="info"
        action={
          <Button color="inherit" component={RouterLink} to="/search">
            Buscar
          </Button>
        }
      >
        {geolocation.status === GEOLOCATION_STATUS.DENIED
          ? "No diste permiso de ubicación."
          : "No pudimos obtener tu ubicación."}{" "}
        Puedes buscar restaurantes por nombre o explorar el mapa libremente.
      </Alert>
    );
  }
  return (
    <Button
      variant="contained"
      startIcon={<MyLocationIcon />}
      onClick={onRequest}
      disabled={geolocation.status === GEOLOCATION_STATUS.LOCATING}
    >
      {geolocation.status === GEOLOCATION_STATUS.LOCATING ? "Buscando tu ubicación…" : "Usar mi ubicación"}
    </Button>
  );
}

// Results only change when the user applies the filters, so moving the slider
// or toggling a style never triggers a request by itself.
function NearbyResults({ position, filters }) {
  const results = useApiRequest(
    (signal) =>
      api.restaurants.nearby(
        { latitude: position.lat, longitude: position.lng, radius: filters.radius, cuisineStyles: filters.cuisineStyles },
        { signal },
      ),
    [position.lat, position.lng, filters],
  );

  if (results.status === REQUEST_STATUS.LOADING) {
    return <LoadingState label="Buscando restaurantes cercanos…" />;
  }
  if (results.status === REQUEST_STATUS.ERROR) {
    return <ErrorState error={results.error} onRetry={results.reload} />;
  }
  const restaurants = results.data.items;
  return (
    <Stack spacing={2}>
      <MapsProvider>
        <RestaurantMap restaurants={restaurants} defaultCenter={position} defaultZoom={13} userPosition={position} height={240} />
      </MapsProvider>
      <Typography variant="subtitle2" component="h2" role="status">
        {restaurants.length} {restaurants.length === 1 ? "restaurante" : "restaurantes"} a menos de{" "}
        {formatDistance(filters.radius)}
      </Typography>
      {results.data.truncated ? (
        <Alert severity="info">Hay más resultados. Reduce la distancia o elige un estilo.</Alert>
      ) : null}
      {restaurants.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No hay restaurantes con esos filtros. Prueba con una distancia mayor u otro estilo.
        </Typography>
      ) : (
        <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
          {restaurants.map((restaurant) => (
            <RestaurantListItem key={restaurant.id} restaurant={restaurant} />
          ))}
        </List>
      )}
    </Stack>
  );
}

export default function NearbyPage() {
  const geolocation = useGeolocation();
  const cuisineStyles = useApiRequest((signal) => api.restaurants.cuisineStyles({ signal }), []);
  const [selectedStyles, setSelectedStyles] = useState([]);
  const [radius, setRadius] = useState(DEFAULT_RADIUS_METERS);
  const [appliedFilters, setAppliedFilters] = useState({ radius: DEFAULT_RADIUS_METERS, cuisineStyles: [] });

  function toggleStyle(slug) {
    setSelectedStyles((current) =>
      current.includes(slug) ? current.filter((style) => style !== slug) : [...current, slug],
    );
  }

  return (
    <>
      <TopBar title="Cerca de ti" showBack />
      <Box sx={{ p: 2 }}>
        <Stack spacing={2.5}>
          <FormControl component="fieldset">
            <FormLabel component="legend" sx={{ typography: "subtitle2", mb: 1 }}>
              Estilo de comida
            </FormLabel>
            {cuisineStyles.status === REQUEST_STATUS.LOADING ? <ChipsSkeleton /> : null}
            {cuisineStyles.status === REQUEST_STATUS.ERROR ? (
              <Alert severity="error">No pudimos cargar los estilos de comida.</Alert>
            ) : null}
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              {(cuisineStyles.data ?? []).map((style) => {
                const isSelected = selectedStyles.includes(style.slug);
                return (
                  <Chip
                    key={style.slug}
                    label={style.name}
                    color={isSelected ? "primary" : "default"}
                    variant={isSelected ? "filled" : "outlined"}
                    onClick={() => toggleStyle(style.slug)}
                    aria-pressed={isSelected}
                  />
                );
              })}
            </Stack>
          </FormControl>
          <FormControl>
            <FormLabel id="radius-label" sx={{ typography: "subtitle2" }}>
              Distancia máxima: {formatDistance(radius)}
            </FormLabel>
            <Slider
              aria-labelledby="radius-label"
              value={radius}
              min={500}
              max={MAX_RADIUS_METERS}
              step={500}
              onChange={(_event, value) => setRadius(value)}
              getAriaValueText={formatDistance}
            />
          </FormControl>
          {geolocation.position ? (
            <Button variant="contained" onClick={() => setAppliedFilters({ radius, cuisineStyles: selectedStyles })}>
              Aplicar filtros
            </Button>
          ) : (
            // The first search uses what is chosen when the location is
            // requested, not the defaults the page started with.
            <LocationRequired
              geolocation={geolocation}
              onRequest={() => {
                setAppliedFilters({ radius, cuisineStyles: selectedStyles });
                geolocation.requestPosition();
              }}
            />
          )}
          {geolocation.position ? <NearbyResults position={geolocation.position} filters={appliedFilters} /> : null}
        </Stack>
      </Box>
    </>
  );
}
