import { Alert, Box, Button, Stack, TextField } from "@mui/material";
import { useFormik } from "formik";
import { useState } from "react";
import { useParams } from "react-router-dom";
import * as Yup from "yup";

import PublishedState from "../components/common/PublishedState.jsx";
import VisibilitySelect from "../components/common/VisibilitySelect.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { ErrorState } from "../components/common/StateView.jsx";
import RestaurantChip from "../components/restaurants/RestaurantChip.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { api } from "../services/apiClient.js";
import { VISIBILITY } from "../utils/activity.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

function padNumber(number) {
  return String(number).padStart(2, "0");
}

function currentDateAndTime() {
  const now = new Date();
  return {
    date: `${now.getFullYear()}-${padNumber(now.getMonth() + 1)}-${padNumber(now.getDate())}`,
    time: `${padNumber(now.getHours())}:${padNumber(now.getMinutes())}`,
  };
}

// The fields hold local time; the backend needs an instant with its zone.
function toInstant(date, time) {
  return new Date(`${date}T${time}`).toISOString();
}

const checkInSchema = Yup.object({
  date: Yup.string().required("Indica la fecha."),
  time: Yup.string()
    .required("Indica la hora.")
    .test("not-in-future", "Una visita no puede estar en el futuro.", function isNotInFuture(time) {
      const { date } = this.parent;
      return !date || !time || new Date(`${date}T${time}`) <= new Date();
    }),
});

export default function CheckInPage() {
  const { restaurantId } = useParams();
  const isOnline = useOnlineStatus();
  const restaurant = useApiRequest((signal) => api.restaurants.detail(restaurantId, { signal }), [restaurantId]);
  const [visibility, setVisibility] = useState(VISIBILITY.PUBLIC);
  const [createdVisit, setCreatedVisit] = useState(null);

  const formik = useFormik({
    initialValues: currentDateAndTime(),
    validationSchema: checkInSchema,
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      try {
        const visit = await api.activity.createVisit({
          restaurant_id: restaurantId,
          visibility,
          occurred_at: toInstant(values.date, values.time),
        });
        setCreatedVisit(visit);
      } catch (error) {
        setStatus(errorMessage(error, "No fue posible registrar el check-in."));
      }
    },
  });

  if (createdVisit) {
    const visibilityText = createdVisit.visibility === VISIBILITY.PUBLIC ? "pública" : "privada";
    return (
      <>
        <TopBar title="Check-in" showBack backTo={`/restaurants/${restaurantId}`} />
        <PublishedState
          title="¡Check-in registrado!"
          description={`Tu visita a ${createdVisit.restaurant.name} quedó registrada como ${visibilityText}.`}
          primaryAction={{ to: `/restaurants/${restaurantId}/photos/new?kind=dish`, label: "Agregar una foto" }}
          secondaryAction={{ to: `/restaurants/${restaurantId}`, label: "Volver a la ficha" }}
        />
      </>
    );
  }

  // Without its restaurant the form cannot be sent; say so instead of a
  // placeholder that never fills in.
  if (restaurant.status === REQUEST_STATUS.ERROR) {
    return (
      <>
        <TopBar title="Check-in" showBack />
        <Box sx={{ p: 2 }}>
          <ErrorState error={restaurant.error} onRetry={restaurant.reload} />
        </Box>
      </>
    );
  }

  return (
    <>
      <TopBar title="Check-in" showBack />
      <Box sx={{ p: 2 }}>
        <Stack component="form" spacing={2.5} noValidate onSubmit={formik.handleSubmit}>
          <RestaurantChip restaurant={restaurant.data} />
          {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
          <TextField label="Fecha" type="date" required {...textFieldProps(formik, "date")} />
          <TextField label="Hora" type="time" required {...textFieldProps(formik, "time")} />
          <VisibilitySelect value={visibility} onChange={setVisibility} disabled={formik.isSubmitting} />
          <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
            {formik.isSubmitting ? "Registrando…" : "Confirmar check-in"}
          </Button>
          {isOnline ? null : <Alert severity="warning">Necesitas conexión para registrar tu visita.</Alert>}
        </Stack>
      </Box>
    </>
  );
}
