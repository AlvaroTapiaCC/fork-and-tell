import MyLocationIcon from "@mui/icons-material/MyLocation";
import { Alert, Box, Link, Stack, Typography } from "@mui/material";
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map,
  Pin,
  useApiLoadingStatus,
} from "@vis.gl/react-google-maps";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { cuisineStyleNames } from "../../utils/format.js";

// The key is public by design: it is bundled into the app and protected by
// its HTTP referrer restriction in Google Cloud, not by being secret.
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
// Advanced markers require a map id; Google provides this one for apps that
// do not use cloud-based map styling.
const MAP_ID = "DEMO_MAP_ID";
const SANTIAGO_CENTER = { lat: -33.4489, lng: -70.6693 };

function MapUnavailable({ message, sx }) {
  return (
    <Alert severity="warning" role="status" sx={sx}>
      {message} Puedes seguir buscando restaurantes por nombre.
    </Alert>
  );
}

function MapLoadingGuard({ children, unavailableSx }) {
  const loadingStatus = useApiLoadingStatus();
  if (loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE) {
    return <MapUnavailable message="No pudimos cargar Google Maps." sx={unavailableSx} />;
  }
  return children;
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

function RestaurantInfo({ restaurant }) {
  return (
    <Stack spacing={0.5} sx={{ color: "text.primary" }}>
      <Typography variant="subtitle2">{restaurant.name}</Typography>
      <Typography variant="caption">{cuisineStyleNames(restaurant)}</Typography>
      <Link component={RouterLink} to={`/restaurants/${restaurant.id}`} variant="body2">
        Ver ficha
      </Link>
    </Stack>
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
  pickedPosition,
  onIdle,
  onMapClick,
  ariaLabel = "Mapa de restaurantes",
}) {
  const [selectedRestaurant, setSelectedRestaurant] = useState(null);

  function handleIdle(event) {
    const bounds = event.map.getBounds();
    if (bounds && onIdle) {
      onIdle(bounds.toJSON());
    }
  }

  function handleClick(event) {
    if (onMapClick && event.detail.latLng) {
      onMapClick(event.detail.latLng);
    }
  }

  return (
    <Box sx={{ height, borderRadius: 3, overflow: "hidden" }} role="region" aria-label={ariaLabel}>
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
        {restaurants.map((restaurant) => (
          <AdvancedMarker
            key={restaurant.id}
            position={{ lat: restaurant.latitude, lng: restaurant.longitude }}
            title={restaurant.name}
            onClick={() => setSelectedRestaurant(restaurant)}
          >
            <Pin />
          </AdvancedMarker>
        ))}
        {userPosition ? (
          <AdvancedMarker position={userPosition} title="Tu ubicación">
            <MyLocationIcon color="secondary" />
          </AdvancedMarker>
        ) : null}
        {pickedPosition ? <AdvancedMarker position={pickedPosition} title="Ubicación elegida" /> : null}
        {selectedRestaurant ? (
          <InfoWindow
            position={{ lat: selectedRestaurant.latitude, lng: selectedRestaurant.longitude }}
            onCloseClick={() => setSelectedRestaurant(null)}
          >
            <RestaurantInfo restaurant={selectedRestaurant} />
          </InfoWindow>
        ) : null}
      </Map>
    </Box>
  );
}
