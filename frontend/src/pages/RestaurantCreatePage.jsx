import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  FormHelperText,
  FormLabel,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useFormik } from "formik";
import { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import * as Yup from "yup";

import PublishedState from "../components/common/PublishedState.jsx";
import { ChipsSkeleton } from "../components/common/Skeletons.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantMap, { MapsProvider } from "../components/restaurants/RestaurantMap.jsx";
import { useApiRequest } from "../hooks/useApiRequest.js";
import { GEOLOCATION_STATUS, useGeolocation } from "../hooks/useGeolocation.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { api } from "../services/apiClient.js";
import { findActivityAction } from "../utils/activityActions.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

const CONFLICT_STATUS = 409;

const restaurantSchema = Yup.object({
  name: Yup.string().trim().required("Ingresa el nombre del restaurante.").max(120, "Máximo 120 caracteres."),
  address: Yup.string().trim().required("Ingresa la dirección.").max(255, "Máximo 255 caracteres."),
  cuisineStyles: Yup.array().min(1, "Elige al menos un estilo de comida."),
  position: Yup.object().nullable().required("Marca dónde está el restaurante: usa tu ubicación o toca el mapa."),
});

function DuplicateRestaurant({ existingRestaurant }) {
  return (
    <Card>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2">
            Este restaurante ya existe
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Ya hay un restaurante con el mismo nombre y dirección. Puedes registrar tu experiencia en su ficha.
          </Typography>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
            <RestaurantIcon color="primary" aria-hidden="true" />
            <Typography variant="subtitle2">{existingRestaurant.name}</Typography>
          </Stack>
          <Button variant="contained" component={RouterLink} to={`/restaurants/${existingRestaurant.id}`}>
            Ver este restaurante
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}

export default function RestaurantCreatePage() {
  const [searchParams] = useSearchParams();
  const isOnline = useOnlineStatus();
  const geolocation = useGeolocation();
  const cuisineStyles = useApiRequest((signal) => api.restaurants.cuisineStyles({ signal }), []);
  const [existingRestaurant, setExistingRestaurant] = useState(null);
  const [createdRestaurant, setCreatedRestaurant] = useState(null);
  // Created from the "+" flow, the screen offers to go on with that action.
  const pendingAction = findActivityAction(searchParams.get("action"));

  const formik = useFormik({
    initialValues: { name: searchParams.get("name") ?? "", address: "", cuisineStyles: [], position: null },
    validationSchema: restaurantSchema,
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      setExistingRestaurant(null);
      try {
        const restaurant = await api.restaurants.create({
          name: values.name.trim(),
          address: values.address.trim(),
          latitude: values.position.lat,
          longitude: values.position.lng,
          cuisine_styles: values.cuisineStyles,
        });
        setCreatedRestaurant(restaurant);
      } catch (error) {
        // Duplicates are detected by the backend, which names the existing
        // restaurant so the user can go there instead of being stuck.
        const duplicate = error.payload?.detail?.restaurant;
        if (error.status === CONFLICT_STATUS && duplicate) {
          setExistingRestaurant(duplicate);
          return;
        }
        setStatus(errorMessage(error));
      }
    },
  });

  function toggleCuisineStyle(slug) {
    const selected = formik.values.cuisineStyles;
    const nextSelected = selected.includes(slug) ? selected.filter((style) => style !== slug) : [...selected, slug];
    formik.setFieldValue("cuisineStyles", nextSelected);
  }

  // "Usar mi ubicación" also marks the restaurant there: people usually add a
  // place while standing in it, and the form no longer depends on the map
  // loading (no Maps key, quota exhausted). Tapping the map still adjusts it.
  const { setFieldValue } = formik;
  useEffect(() => {
    if (geolocation.position) {
      setFieldValue("position", geolocation.position);
    }
  }, [geolocation.position, setFieldValue]);

  const showStylesError = Boolean(formik.submitCount && formik.errors.cuisineStyles);
  const showPositionError = Boolean(formik.submitCount && formik.errors.position);

  if (createdRestaurant) {
    const restaurantPath = `/restaurants/${createdRestaurant.id}`;
    const viewRestaurant = { to: restaurantPath, label: "Ver ficha del restaurante" };
    return (
      <>
        <TopBar title="Nuevo restaurante" showBack backTo={restaurantPath} />
        <PublishedState
          title="¡Restaurante creado!"
          description={`${createdRestaurant.name} ya está disponible para que la comunidad lo descubra.`}
          primaryAction={
            pendingAction ? { to: pendingAction.path(createdRestaurant.id), label: pendingAction.title } : viewRestaurant
          }
          secondaryAction={pendingAction ? viewRestaurant : undefined}
        />
      </>
    );
  }

  return (
    <>
      <TopBar title="Nuevo restaurante" showBack />
      <Box sx={{ p: 2 }}>
        {existingRestaurant ? (
          <Box sx={{ mb: 2 }} role="alert">
            <DuplicateRestaurant existingRestaurant={existingRestaurant} />
          </Box>
        ) : null}
        <Stack component="form" spacing={2} noValidate onSubmit={formik.handleSubmit}>
          {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
          <TextField label="Nombre del restaurante" required {...textFieldProps(formik, "name")} />
          <TextField label="Dirección" required autoComplete="street-address" {...textFieldProps(formik, "address")} />

          <FormControl component="fieldset" error={showStylesError}>
            <FormLabel component="legend" sx={{ typography: "subtitle2", mb: 1 }}>
              Estilos de comida (elige uno o más)
            </FormLabel>
            {cuisineStyles.status === "loading" ? <ChipsSkeleton /> : null}
            {cuisineStyles.status === "error" ? (
              <Alert severity="error">No pudimos cargar los estilos de comida.</Alert>
            ) : (
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                {(cuisineStyles.data ?? []).map((style) => {
                  const isSelected = formik.values.cuisineStyles.includes(style.slug);
                  return (
                    <Chip
                      key={style.slug}
                      label={style.name}
                      color={isSelected ? "primary" : "default"}
                      variant={isSelected ? "filled" : "outlined"}
                      onClick={() => toggleCuisineStyle(style.slug)}
                      aria-pressed={isSelected}
                    />
                  );
                })}
              </Stack>
            )}
            {showStylesError ? <FormHelperText>{formik.errors.cuisineStyles}</FormHelperText> : null}
          </FormControl>

          <FormControl component="fieldset" error={showPositionError}>
            <FormLabel component="legend" sx={{ typography: "subtitle2", mb: 1 }}>
              Ubicación
            </FormLabel>
            <Stack spacing={1}>
              <Typography variant="body2" color="text.secondary">
                Si estás en el restaurante, usa tu ubicación. Si no, toca el mapa en el lugar exacto.
              </Typography>
              <Button
                variant="text"
                onClick={geolocation.requestPosition}
                disabled={geolocation.status === GEOLOCATION_STATUS.LOCATING}
                sx={{ alignSelf: "flex-start" }}
              >
                {geolocation.status === GEOLOCATION_STATUS.LOCATING ? "Buscando tu ubicación…" : "Usar mi ubicación"}
              </Button>
              {formik.values.position ? (
                <Typography variant="body2" role="status" aria-live="polite">
                  Ubicación marcada ({formik.values.position.lat.toFixed(5)}, {formik.values.position.lng.toFixed(5)}).
                </Typography>
              ) : null}
              {geolocation.status === GEOLOCATION_STATUS.DENIED ? (
                <Alert severity="info">Sin permiso de ubicación: busca el lugar moviendo el mapa.</Alert>
              ) : null}
              <MapsProvider>
                <RestaurantMap
                  key={geolocation.position ? "located" : "default"}
                  defaultCenter={geolocation.position ?? undefined}
                  defaultZoom={geolocation.position ? 17 : 13}
                  height={260}
                  pickedPosition={formik.values.position}
                  userPosition={geolocation.position}
                  onMapClick={(position) => formik.setFieldValue("position", position)}
                  ariaLabel="Mapa para marcar la ubicación del restaurante"
                />
              </MapsProvider>
              {showPositionError ? <FormHelperText>{formik.errors.position}</FormHelperText> : null}
            </Stack>
          </FormControl>

          <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
            {formik.isSubmitting ? "Creando…" : "Crear restaurante"}
          </Button>
        </Stack>
      </Box>
    </>
  );
}
