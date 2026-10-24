import { Alert, Box, Button, FormControl, FormHelperText, FormLabel, Rating, Stack, TextField, Typography } from "@mui/material";
import { useFormik } from "formik";
import { useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import * as Yup from "yup";

import PublishedState from "../components/common/PublishedState.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import VisibilitySelect from "../components/common/VisibilitySelect.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import PhotoImage from "../components/photos/PhotoImage.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { api } from "../services/apiClient.js";
import { VISIBILITY } from "../utils/activity.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

const CONFLICT_STATUS = 409;

const reviewSchema = Yup.object({
  rating: Yup.number().nullable().min(1, "Elige una calificación.").required("Elige una calificación."),
  text: Yup.string().trim().required("Cuéntanos tu experiencia.").max(2000, "Máximo 2000 caracteres."),
});

function ReviewForm({ photo, onPublished }) {
  const isOnline = useOnlineStatus();
  const isPhotoPrivate = photo.visibility === VISIBILITY.PRIVATE;
  // A review can never be more visible than the photo it talks about.
  const [visibility, setVisibility] = useState(isPhotoPrivate ? VISIBILITY.PRIVATE : VISIBILITY.PUBLIC);
  const [createdReview, setCreatedReview] = useState(null);

  const formik = useFormik({
    initialValues: { rating: null, text: "" },
    validationSchema: reviewSchema,
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      try {
        const review = await api.activity.createReview({
          photo_id: photo.id,
          rating: values.rating,
          text: values.text.trim(),
          visibility,
        });
        setCreatedReview(review);
        onPublished();
      } catch (error) {
        setStatus(
          error.status === CONFLICT_STATUS
            ? "Esta foto ya tiene una reseña."
            : errorMessage(error, "No fue posible publicar la reseña."),
        );
      }
    },
  });

  if (createdReview) {
    return (
      <PublishedState
        description="Tu reseña ya está disponible según la visibilidad que elegiste."
        primaryAction={{ to: `/reviews/${createdReview.id}`, label: "Ver publicación" }}
        secondaryAction={{ to: "/", label: "Volver al feed" }}
      />
    );
  }

  const showRatingError = Boolean(formik.submitCount && formik.errors.rating);
  return (
    <Stack component="form" spacing={2.5} noValidate onSubmit={formik.handleSubmit}>
      {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
      <FormControl component="fieldset" error={showRatingError}>
        <FormLabel component="legend" sx={{ typography: "subtitle2" }}>
          Tu calificación
        </FormLabel>
        <Rating
          name="rating"
          size="large"
          value={formik.values.rating}
          onChange={(_event, rating) => formik.setFieldValue("rating", rating)}
        />
        {showRatingError ? <FormHelperText>{formik.errors.rating}</FormHelperText> : null}
      </FormControl>
      <TextField label="Cuéntanos tu experiencia" multiline minRows={4} required {...textFieldProps(formik, "text")} />
      <VisibilitySelect
        value={visibility}
        onChange={setVisibility}
        disabled={formik.isSubmitting}
        privateOnlyReason={
          isPhotoPrivate ? "La foto es privada, así que la reseña también debe serlo." : undefined
        }
      />
      <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
        {formik.isSubmitting ? "Publicando…" : "Publicar reseña"}
      </Button>
      {isOnline ? null : <Alert severity="warning">Necesitas conexión para publicar tu reseña.</Alert>}
    </Stack>
  );
}

function ReviewNotAllowed({ photo, isAuthor }) {
  if (photo.review_id) {
    return (
      <Alert
        severity="info"
        action={
          <Button color="inherit" component={RouterLink} to={`/reviews/${photo.review_id}`}>
            Ver reseña
          </Button>
        }
      >
        Esta foto ya tiene una reseña.
      </Alert>
    );
  }
  if (!isAuthor) {
    return <Alert severity="info">Solo quien publicó la foto puede reseñar el plato.</Alert>;
  }
  return <Alert severity="info">Solo se pueden reseñar fotos de platos.</Alert>;
}

export default function ReviewCreatePage() {
  const { photoId } = useParams();
  const { user } = useSession();
  const [isPublished, setIsPublished] = useState(false);
  const photo = useApiRequest((signal) => api.activity.photo(photoId, { signal }), [photoId]);

  let content;
  if (photo.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState />;
  } else if (photo.status === REQUEST_STATUS.ERROR) {
    content = <ErrorState error={photo.error} onRetry={photo.reload} />;
  } else {
    const isAuthor = photo.data.author.id === user?.id;
    const canReview = isAuthor && photo.data.kind === "dish" && !photo.data.review_id;
    content = (
      <Stack spacing={2}>
        <PhotoImage src={photo.data.content_url} alt={photo.data.caption || photo.data.dish_name} />
        <Typography variant="h3" component="h2">
          {photo.data.dish_name}
        </Typography>
        {canReview ? <ReviewForm photo={photo.data} onPublished={() => setIsPublished(true)} /> : <ReviewNotAllowed photo={photo.data} isAuthor={isAuthor} />}
      </Stack>
    );
  }

  return (
    <>
      <TopBar title="Reseñar plato" showBack backTo={isPublished ? `/photos/${photoId}` : undefined} />
      <Box sx={{ p: 2 }}>{content}</Box>
    </>
  );
}
