import {
  Alert,
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  Radio,
  RadioGroup,
  Rating,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useFormik } from "formik";
import { useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import * as Yup from "yup";

import PublishedState from "../components/common/PublishedState.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import VisibilitySelect from "../components/common/VisibilitySelect.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import PhotoPicker from "../components/photos/PhotoPicker.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { usePhotoUploads } from "../hooks/usePhotoUploads.js";
import { useRatingCriteria } from "../hooks/useRatingCriteria.js";
import { api } from "../services/apiClient.js";
import { PHOTO_KINDS, VISIBILITY } from "../utils/activity.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

const CONFLICT_STATUS = 409;
const MAX_EVALUATION_PHOTOS = 10;

// Every criterion of the catalog is mandatory, exactly once.
function evaluationSchema(criteria) {
  const ratingRules = Object.fromEntries(
    criteria.map((criterion) => [
      criterion.slug,
      Yup.number().nullable().required(`Califica ${criterion.name.toLowerCase()}.`),
    ]),
  );
  return Yup.object({
    ratings: Yup.object(ratingRules),
    comment: Yup.string().trim().required("Escribe un comentario general.").max(2000, "Máximo 2000 caracteres."),
  });
}

function EvaluationForm({ restaurant, criteria, onPublished }) {
  const isOnline = useOnlineStatus();
  const photoUploads = usePhotoUploads({ maxFiles: MAX_EVALUATION_PHOTOS });
  const [photoKind, setPhotoKind] = useState(PHOTO_KINDS.MENU);
  const [visibility, setVisibility] = useState(VISIBILITY.PUBLIC);
  const [createdEvaluation, setCreatedEvaluation] = useState(null);
  const [existingEvaluationId, setExistingEvaluationId] = useState(null);

  const formik = useFormik({
    initialValues: {
      ratings: Object.fromEntries(criteria.map((criterion) => [criterion.slug, null])),
      comment: "",
    },
    validationSchema: evaluationSchema(criteria),
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      if (photoUploads.hasInvalidFile) {
        setStatus("Quita las fotos marcadas con error antes de publicar.");
        return;
      }
      try {
        // The photos are published first, with the same visibility, because
        // an evaluation is never more visible than the photos it includes.
        const photos = await photoUploads.uploadAll({ restaurantId: restaurant.id, kind: photoKind, visibility });
        const evaluation = await api.activity.createEvaluation({
          restaurant_id: restaurant.id,
          ratings: values.ratings,
          comment: values.comment.trim(),
          visibility,
          photo_ids: photos.map((photo) => photo.id),
        });
        setCreatedEvaluation(evaluation);
        onPublished();
      } catch (error) {
        const existingId = error.payload?.detail?.evaluation?.id;
        if (error.status === CONFLICT_STATUS && existingId) {
          setExistingEvaluationId(existingId);
          return;
        }
        setStatus(errorMessage(error, "No fue posible publicar la evaluación."));
      }
    },
  });

  if (createdEvaluation) {
    return (
      <PublishedState
        description="Tu evaluación ya está disponible según la visibilidad que elegiste."
        primaryAction={{ to: `/evaluations/${createdEvaluation.id}`, label: "Ver publicación" }}
        secondaryAction={{ to: `/restaurants/${restaurant.id}`, label: "Volver a la ficha" }}
      />
    );
  }

  return (
    <Stack component="form" spacing={2.5} noValidate onSubmit={formik.handleSubmit}>
      <Typography variant="subtitle1" component="h2">
        {restaurant.name}
      </Typography>
      {existingEvaluationId ? (
        <Alert
          severity="info"
          action={
            <Button color="inherit" component={RouterLink} to={`/evaluations/${existingEvaluationId}`}>
              Ver
            </Button>
          }
        >
          Ya evaluaste este restaurante. Cada persona lo evalúa una vez.
        </Alert>
      ) : null}
      {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
      {criteria.map((criterion) => {
        const ratingError = formik.submitCount ? formik.errors.ratings?.[criterion.slug] : null;
        return (
          <FormControl key={criterion.slug} component="fieldset" error={Boolean(ratingError)}>
            <FormLabel component="legend" sx={{ typography: "body2" }}>
              {criterion.name}
            </FormLabel>
            <Rating
              name={`rating-${criterion.slug}`}
              value={formik.values.ratings[criterion.slug]}
              onChange={(_event, rating) => formik.setFieldValue(`ratings.${criterion.slug}`, rating)}
            />
            {ratingError ? <FormHelperText>{ratingError}</FormHelperText> : null}
          </FormControl>
        );
      })}
      <TextField label="Comentario general" multiline minRows={3} required {...textFieldProps(formik, "comment")} />
      <FormControl component="fieldset">
        <FormLabel component="legend" sx={{ typography: "subtitle2" }}>
          Fotos del menú o instalaciones (opcional)
        </FormLabel>
        <RadioGroup row value={photoKind} onChange={(event) => setPhotoKind(event.target.value)}>
          <FormControlLabel value={PHOTO_KINDS.MENU} control={<Radio />} label="Menú" />
          <FormControlLabel value={PHOTO_KINDS.VENUE} control={<Radio />} label="Instalaciones" />
        </RadioGroup>
      </FormControl>
      <PhotoPicker uploads={photoUploads} multiple disabled={formik.isSubmitting} label="Agregar fotos" />
      <VisibilitySelect value={visibility} onChange={setVisibility} disabled={formik.isSubmitting} />
      <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
        {formik.isSubmitting ? "Publicando…" : "Publicar evaluación"}
      </Button>
      {isOnline ? null : <Alert severity="warning">Necesitas conexión para publicar tu evaluación.</Alert>}
    </Stack>
  );
}

export default function EvaluationCreatePage() {
  const { restaurantId } = useParams();
  const restaurant = useApiRequest((signal) => api.restaurants.detail(restaurantId, { signal }), [restaurantId]);
  const criteria = useRatingCriteria();
  const [isPublished, setIsPublished] = useState(false);

  let content;
  if (restaurant.status === REQUEST_STATUS.LOADING || criteria.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState />;
  } else if (restaurant.status === REQUEST_STATUS.ERROR || criteria.status === REQUEST_STATUS.ERROR) {
    const failedRequest = restaurant.status === REQUEST_STATUS.ERROR ? restaurant : criteria;
    content = <ErrorState error={failedRequest.error} onRetry={failedRequest.reload} />;
  } else {
    content = (
      <EvaluationForm restaurant={restaurant.data} criteria={criteria.data} onPublished={() => setIsPublished(true)} />
    );
  }

  return (
    <>
      <TopBar title="Evaluar" showBack backTo={isPublished ? `/restaurants/${restaurantId}` : undefined} />
      <Box sx={{ p: 2 }}>{content}</Box>
    </>
  );
}
