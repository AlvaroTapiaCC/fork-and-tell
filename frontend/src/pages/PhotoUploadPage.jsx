import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
} from "@mui/material";
import { useFormik } from "formik";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import * as Yup from "yup";

import PublishedState from "../components/common/PublishedState.jsx";
import VisibilitySelect from "../components/common/VisibilitySelect.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import PhotoPicker from "../components/photos/PhotoPicker.jsx";
import { ErrorState } from "../components/common/StateView.jsx";
import RestaurantChip from "../components/restaurants/RestaurantChip.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { usePhotoUploads } from "../hooks/usePhotoUploads.js";
import { api } from "../services/apiClient.js";
import { PHOTO_KINDS, VISIBILITY } from "../utils/activity.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

// The backend accepts up to ten photos in one act of publishing.
const MAX_PHOTOS_PER_GROUP = 10;

function photoSchema(isDish) {
  return Yup.object({
    dishName: isDish
      ? Yup.string().trim().required("Indica qué plato es.").max(120, "Máximo 120 caracteres.")
      : Yup.string(),
    caption: Yup.string().max(500, "Máximo 500 caracteres."),
  });
}

function successActions(isDish, firstPhoto, restaurantId) {
  if (isDish) {
    return {
      primaryAction: { to: `/photos/${firstPhoto.id}/review`, label: "Reseñar este plato" },
      secondaryAction: { to: `/photos/${firstPhoto.id}`, label: "Ver publicación" },
    };
  }
  return {
    primaryAction: { to: `/photos/${firstPhoto.id}`, label: "Ver publicación" },
    secondaryAction: { to: `/restaurants/${restaurantId}`, label: "Volver a la ficha" },
  };
}

export default function PhotoUploadPage() {
  const { restaurantId } = useParams();
  const [searchParams] = useSearchParams();
  const isDish = (searchParams.get("kind") ?? PHOTO_KINDS.DISH) === PHOTO_KINDS.DISH;
  const isOnline = useOnlineStatus();
  const restaurant = useApiRequest((signal) => api.restaurants.detail(restaurantId, { signal }), [restaurantId]);
  const uploads = usePhotoUploads({ maxFiles: isDish ? 1 : MAX_PHOTOS_PER_GROUP });
  const [kind, setKind] = useState(isDish ? PHOTO_KINDS.DISH : PHOTO_KINDS.MENU);
  const [visibility, setVisibility] = useState(VISIBILITY.PUBLIC);
  const [publishedPhotos, setPublishedPhotos] = useState(null);

  const formik = useFormik({
    initialValues: { dishName: "", caption: "" },
    validationSchema: photoSchema(isDish),
    // The chosen files live outside Formik's values, so they are validated
    // here; Formik merges these errors with the schema's.
    validate: () => {
      if (uploads.entries.length === 0) {
        return { photos: isDish ? "Elige la foto del plato." : "Elige al menos una foto." };
      }
      if (uploads.hasInvalidFile) {
        return { photos: "Quita las fotos marcadas con error antes de publicar." };
      }
      return {};
    },
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      try {
        const photos = await uploads.uploadAll({
          restaurantId,
          kind,
          visibility,
          dishName: isDish ? values.dishName.trim() : null,
          caption: values.caption.trim(),
        });
        setPublishedPhotos(photos);
      } catch (error) {
        setStatus(`No se pudo publicar: ${errorMessage(error)} Puedes reintentar; las fotos ya subidas no se repetirán.`);
      }
    },
  });

  const title = isDish ? "Foto de un plato" : "Fotos del menú o local";

  if (publishedPhotos) {
    return (
      <>
        <TopBar title="Publicado" showBack backTo={`/restaurants/${restaurantId}`} />
        <PublishedState
          description="Tu actividad ya está disponible según la visibilidad que elegiste."
          {...successActions(isDish, publishedPhotos[0], restaurantId)}
        />
      </>
    );
  }

  // Without its restaurant the form cannot be sent; say so instead of a
  // placeholder that never fills in.
  if (restaurant.status === REQUEST_STATUS.ERROR) {
    return (
      <>
        <TopBar title={title} showBack />
        <Box sx={{ p: 2 }}>
          <ErrorState error={restaurant.error} onRetry={restaurant.reload} />
        </Box>
      </>
    );
  }

  return (
    <>
      <TopBar title={title} showBack />
      <Box sx={{ p: 2 }}>
        <Stack component="form" spacing={2.5} noValidate onSubmit={formik.handleSubmit}>
          <RestaurantChip restaurant={restaurant.data} />
          {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
          {isDish ? null : (
            <FormControl component="fieldset">
              <FormLabel component="legend" sx={{ typography: "subtitle2" }}>
                ¿De qué son las fotos?
              </FormLabel>
              <RadioGroup row value={kind} onChange={(event) => setKind(event.target.value)}>
                <FormControlLabel value={PHOTO_KINDS.MENU} control={<Radio />} label="Menú" />
                <FormControlLabel value={PHOTO_KINDS.VENUE} control={<Radio />} label="Instalaciones" />
              </RadioGroup>
            </FormControl>
          )}
          <PhotoPicker
            uploads={uploads}
            multiple={!isDish}
            disabled={formik.isSubmitting}
            label={isDish ? "Foto del plato" : `Fotos (hasta ${MAX_PHOTOS_PER_GROUP})`}
          />
          {formik.submitCount > 0 && formik.errors.photos ? (
            <Alert severity="error">{formik.errors.photos}</Alert>
          ) : null}
          {isDish ? (
            <TextField label="Nombre del plato" required {...textFieldProps(formik, "dishName")} />
          ) : null}
          <TextField
            label="Descripción (opcional)"
            multiline
            minRows={2}
            {...textFieldProps(formik, "caption")}
            helperText={textFieldProps(formik, "caption").helperText ?? "Se usa como texto alternativo de la imagen."}
          />
          <VisibilitySelect value={visibility} onChange={setVisibility} disabled={formik.isSubmitting} />
          <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
            {formik.isSubmitting ? "Publicando…" : isDish ? "Publicar" : "Publicar fotos"}
          </Button>
          {isOnline ? null : <Alert severity="warning">Necesitas conexión para publicar fotos.</Alert>}
        </Stack>
      </Box>
    </>
  );
}
