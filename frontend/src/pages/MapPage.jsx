import MyLocationIcon from "@mui/icons-material/MyLocation";
import TuneIcon from "@mui/icons-material/Tune";
import { Alert, Box, CircularProgress, Fab, LinearProgress } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantMap, { MapsProvider } from "../components/restaurants/RestaurantMap.jsx";
import { GEOLOCATION_STATUS, useGeolocation } from "../hooks/useGeolocation.js";
import { api, isAbortError } from "../services/apiClient.js";
import { errorMessage } from "../utils/format.js";

const AREA_TOO_LARGE_STATUS = 422;

function containsBounds(outerBounds, innerBounds) {
  return (
    outerBounds.south <= innerBounds.south &&
    outerBounds.west <= innerBounds.west &&
    outerBounds.north >= innerBounds.north &&
    outerBounds.east >= innerBounds.east
  );
}

// Loads the restaurants of the visible area. The map reports its bounds only
// when the user stops moving it ("idle"), and an area contained in the last
// complete answer is not requested again, to protect the Maps quota.
function useRestaurantsInArea() {
  const [restaurants, setRestaurants] = useState([]);
  const [isTruncated, setIsTruncated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const lastCompleteBoundsRef = useRef(null);
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  async function loadArea(bounds) {
    if (lastCompleteBoundsRef.current && containsBounds(lastCompleteBoundsRef.current, bounds)) {
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoading(true);
    setError(null);
    try {
      const area = await api.restaurants.inArea(bounds, { signal: controller.signal });
      setRestaurants(area.items);
      setIsTruncated(area.truncated);
      lastCompleteBoundsRef.current = area.truncated ? null : bounds;
    } catch (requestError) {
      if (!isAbortError(requestError)) {
        setError(requestError);
      }
    } finally {
      if (controllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }

  return { restaurants, isTruncated, isLoading, error, loadArea };
}

function areaErrorMessage(error) {
  if (error.status === AREA_TOO_LARGE_STATUS) {
    return "El área visible es demasiado grande. Acerca el mapa para ver restaurantes.";
  }
  return errorMessage(error, "No pudimos cargar los restaurantes de esta zona.");
}

export default function MapPage() {
  const area = useRestaurantsInArea();
  // Exploring works without the user's position; "Mi ubicación" only centers
  // the map there, and a denied permission leaves the map free.
  const geolocation = useGeolocation();
  const locationProblem =
    geolocation.status === GEOLOCATION_STATUS.DENIED
      ? "No diste permiso de ubicación. Puedes seguir explorando el mapa libremente."
      : geolocation.status === GEOLOCATION_STATUS.UNAVAILABLE
        ? "No pudimos obtener tu ubicación. Puedes seguir explorando el mapa libremente."
        : null;

  return (
    <>
      <TopBar title="Mapa" />
      <Box sx={{ position: "relative", flexGrow: 1, display: "flex", flexDirection: "column" }}>
        {area.isLoading ? (
          <LinearProgress aria-label="Cargando restaurantes" sx={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 1 }} />
        ) : null}
        <Box role="status" aria-live="polite" sx={{ position: "absolute", top: 8, left: 8, right: 72, zIndex: 1 }}>
          {area.error ? <Alert severity="warning">{areaErrorMessage(area.error)}</Alert> : null}
          {locationProblem ? <Alert severity="info">{locationProblem}</Alert> : null}
          {area.isTruncated && !area.error ? (
            <Alert severity="info">Hay más restaurantes en esta zona. Acerca el mapa para verlos todos.</Alert>
          ) : null}
        </Box>
        <MapsProvider unavailableSx={{ pr: 8 }}>
          {/* The space between both bars: on an iPhone they also cover the
              status bar and home indicator strips. */}
          <RestaurantMap
            restaurants={area.restaurants}
            onIdle={area.loadArea}
            userPosition={geolocation.position}
            focusPosition={geolocation.position}
            height="calc(100dvh - 136px - env(safe-area-inset-top) - env(safe-area-inset-bottom))"
          />
        </MapsProvider>
        <Fab
          size="small"
          color="default"
          aria-label="Buscar por estilo y cercanía"
          component={RouterLink}
          to="/nearby"
          sx={{ position: "absolute", top: 8, right: 8 }}
        >
          <TuneIcon />
        </Fab>
        <Fab
          size="small"
          color="default"
          aria-label="Centrar el mapa en mi ubicación"
          onClick={geolocation.requestPosition}
          disabled={geolocation.status === GEOLOCATION_STATUS.LOCATING}
          sx={{ position: "absolute", top: 60, right: 8 }}
        >
          {geolocation.status === GEOLOCATION_STATUS.LOCATING ? (
            <CircularProgress size={20} aria-hidden="true" />
          ) : (
            <MyLocationIcon />
          )}
        </Fab>
      </Box>
    </>
  );
}
