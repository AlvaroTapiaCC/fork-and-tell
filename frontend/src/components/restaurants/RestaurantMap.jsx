import CloseIcon from "@mui/icons-material/Close";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map,
  Pin,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { formatDistance } from "../../utils/format.js";
import { LoadingState } from "../common/StateView.jsx";

// The key is public by design: it is bundled into the app and protected by
// its HTTP referrer restriction in Google Cloud, not by being secret.
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
// Advanced markers require a map id; Google provides this one for apps that
// do not use cloud-based map styling.
const MAP_ID = "DEMO_MAP_ID";
const SANTIAGO_CENTER = { lat: -33.4489, lng: -70.6693 };

function MapUnavailable({ message, sx, onRetry }) {
  return (
    <Alert
      severity="warning"
      role="status"
      sx={sx}
      action={
        onRetry ? (
          <Button color="inherit" size="small" onClick={onRetry}>
            Reintentar
          </Button>
        ) : null
      }
    >
      {message} Puedes seguir buscando restaurantes por nombre.
    </Alert>
  );
}

// The Google Maps script loads once; until then the map shows its own loading
// state, and if it fails the user can retry. A failed script cannot be loaded
// again in the same page, so retrying reloads the app.
function MapLoadingGuard({ children, unavailableSx }) {
  const loadingStatus = useApiLoadingStatus();
  if (loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <MapUnavailable
        message="No pudimos cargar el mapa. Revisa tu conexión e inténtalo nuevamente."
        sx={unavailableSx}
        onRetry={() => window.location.reload()}
      />
    );
  }
  if (loadingStatus !== APILoadingStatus.LOADED) {
    return <LoadingState label="Cargando mapa…" />;
  }
  return children;
}

// Moves the map to `position` whenever it changes, e.g. after "Mi ubicación".
function FocusOn({ position }) {
  const map = useMap();
  useEffect(() => {
    if (map && position) {
      map.panTo(position);
      map.setZoom(Math.max(map.getZoom() ?? 0, 15));
    }
  }, [map, position]);
  return null;
}

// Provides the Google Maps script once for the whole app. `unavailableSx`
// lets a page keep the notice's text clear of its own floating controls.
export function MapsProvider({ children, unavailableSx }) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <MapUnavailable message="El mapa no está configurado en esta instalación." sx={unavailableSx} />;
  }
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="es" region="CL">
      <MapLoadingGuard unavailableSx={unavailableSx}>{children}</MapLoadingGuard>
    </APIProvider>
  );
}

// The card of the Figma at the bottom of the map, for the tapped marker.
function RestaurantSheet({ restaurant, onClose }) {
  const details = [restaurant.address];
  if (restaurant.distance_m !== undefined) {
    details.push(formatDistance(restaurant.distance_m));
  }
  return (
    <Paper
      elevation={3}
      role="dialog"
      aria-label={restaurant.name}
      sx={{ position: "absolute", left: 8, right: 8, bottom: 8, p: 2, borderRadius: 3 }}
    >
      <Stack spacing={1}>
        <Stack direction="row" sx={{ alignItems: "flex-start" }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" component="h2" noWrap>
              {restaurant.name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {details.join(" · ")}
            </Typography>
          </Box>
          <IconButton size="small" aria-label="Cerrar" onClick={onClose} sx={{ mt: -0.5, mr: -0.5 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        {restaurant.cuisine_styles?.length ? (
          <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
            {restaurant.cuisine_styles.map((style) => (
              <Chip key={style.slug} label={style.name} size="small" sx={{ bgcolor: "surface.primaryContainer" }} />
            ))}
          </Stack>
        ) : null}
        <Button variant="contained" fullWidth component={RouterLink} to={`/restaurants/${restaurant.id}`}>
          Ver restaurante
        </Button>
      </Stack>
    </Paper>
  );
}

// Map with one marker per restaurant. `onIdle` receives the visible bounds
// only once the user stops moving the map; `onMapClick` and `pickedPosition`
// turn it into a location picker.
export default function RestaurantMap({
  restaurants = [],
  defaultCenter = SANTIAGO_CENTER,
  defaultZoom = 14,
  height = 320,
  userPosition,
  focusPosition,
  pickedPosition,
  onIdle,
  onMapClick,
  ariaLabel = "Mapa de restaurantes",
}) {
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);
  const theme = useTheme();

  function handleIdle(event) {
    const bounds = event.map.getBounds();
    if (bounds && onIdle) {
      onIdle(bounds.toJSON());
    }
  }

  function handleClick(event) {
    if (onMapClick && event.detail.latLng) {
      onMapClick(event.detail.latLng);
      return;
    }
    // Tapping the map itself closes the card of the selected restaurant.
    setSelectedRestaurant(null);
  }

  return (
    <Box sx={{ position: "relative", height, borderRadius: 3, overflow: "hidden" }} role="region" aria-label={ariaLabel}>
      <Map
        mapId={MAP_ID}
        defaultCenter={defaultCenter}
        defaultZoom={defaultZoom}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        onIdle={handleIdle}
        onClick={handleClick}
      >
        {restaurants.map((restaurant) => {
          const isSelected = restaurant.id === selectedRestaurant?.id;
          return (
            <AdvancedMarker
              key={restaurant.id}
              position={{ lat: restaurant.latitude, lng: restaurant.longitude }}
              title={restaurant.name}
              zIndex={isSelected ? 1 : 0}
              onClick={() => setSelectedRestaurant(restaurant)}
            >
              <Pin
                background={isSelected ? theme.palette.primary.dark : theme.palette.primary.main}
                borderColor={theme.palette.primary.dark}
                glyphColor={theme.palette.primary.contrastText}
                scale={isSelected ? 1.3 : 1}
              />
            </AdvancedMarker>
          );
        })}
        <FocusOn position={focusPosition} />
        {userPosition ? (
          <AdvancedMarker position={userPosition} title="Tu ubicación">
            <MyLocationIcon color="secondary" />
          </AdvancedMarker>
        ) : null}
        {pickedPosition ? <AdvancedMarker position={pickedPosition} title="Ubicación elegida" /> : null}
      </Map>
      {selectedRestaurant ? (
        <RestaurantSheet restaurant={selectedRestaurant} onClose={() => setSelectedRestaurant(null)} />
      ) : null}
    </Box>
  );
}
