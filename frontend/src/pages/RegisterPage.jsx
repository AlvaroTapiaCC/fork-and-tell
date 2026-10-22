import { Alert, Autocomplete, Button, Stack, TextField, Typography } from "@mui/material";
import { useFormik } from "formik";
import * as Yup from "yup";

import AuthLayout from "../components/common/AuthLayout.jsx";
import { useFeedback } from "../contexts/FeedbackContext.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { useApiRequest } from "../hooks/useApiRequest.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { api } from "../services/apiClient.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

const CONFLICT_STATUS = 409;
const HANDLE_PATTERN = /^@?[a-zA-Z0-9_]{3,30}$/;
const CONFLICT_MESSAGES = {
  email: "Ya existe una cuenta con este correo.",
  handle: "Este handle ya está en uso. Elige otro.",
};

// Same rules the backend applies, so most mistakes are caught before sending.
const registerSchema = Yup.object({
  name: Yup.string().trim().max(120, "Máximo 120 caracteres.").required("Ingresa tu nombre."),
  email: Yup.string().trim().email("Ingresa un correo válido.").required("Ingresa tu correo."),
  handle: Yup.string()
    .trim()
    .matches(HANDLE_PATTERN, "Entre 3 y 30 letras, números o guiones bajos.")
    .required("Elige un handle."),
  nationality: Yup.string().required("Elige tu nacionalidad."),
  password: Yup.string()
    .min(12, "La contraseña debe tener al menos 12 caracteres.")
    .max(128, "Máximo 128 caracteres.")
    .required("Elige una contraseña."),
});

export default function RegisterPage() {
  const { register } = useSession();
  const { showMessage } = useFeedback();
  const isOnline = useOnlineStatus();
  const countries = useApiRequest((signal) => api.auth.countries({ signal }), []);
  const countryOptions = countries.data ?? [];

  const formik = useFormik({
    initialValues: { name: "", email: "", handle: "", nationality: "", password: "" },
    validationSchema: registerSchema,
    onSubmit: async (values, { setFieldError, setStatus }) => {
      setStatus(null);
      try {
        await register({
          name: values.name.trim(),
          email: values.email.trim(),
          handle: values.handle.trim(),
          nationality: values.nationality,
          password: values.password,
        });
        showMessage("¡Cuenta creada! Ya puedes descubrir restaurantes.");
      } catch (error) {
        // The backend names the field already taken, so the form marks that
        // field instead of showing a generic error.
        const conflictField = error.payload?.detail?.field;
        if (error.status === CONFLICT_STATUS && CONFLICT_MESSAGES[conflictField]) {
          setFieldError(conflictField, CONFLICT_MESSAGES[conflictField]);
          return;
        }
        setStatus(errorMessage(error));
      }
    },
  });

  const selectedCountry = countryOptions.find((country) => country.code === formik.values.nationality) ?? null;
  const nationalityError = Boolean(formik.touched.nationality && formik.errors.nationality);

  return (
    <AuthLayout title="Crear cuenta">
      <Typography variant="body2" sx={{ mb: 3 }}>
        Únete a la comunidad de foodies y sibaritas viajeros.
      </Typography>
      <Stack component="form" spacing={2} noValidate onSubmit={formik.handleSubmit}>
        {formik.status ? (
          <Alert severity="error" variant="filled">
            {formik.status}
          </Alert>
        ) : null}
        <TextField label="Nombre completo" autoComplete="name" required {...textFieldProps(formik, "name")} />
        <TextField
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          required
          {...textFieldProps(formik, "email")}
        />
        <TextField
          label="Handle (@usuario)"
          autoComplete="username"
          required
          {...textFieldProps(formik, "handle")}
          helperText={
            textFieldProps(formik, "handle").helperText ?? "Tu identificador público, por ejemplo @sibarita."
          }
        />
        <Autocomplete
          id="nationality"
          options={countryOptions}
          loading={countries.status === "loading"}
          value={selectedCountry}
          getOptionLabel={(country) => country.name}
          isOptionEqualToValue={(option, value) => option.code === value.code}
          onChange={(_event, country) => formik.setFieldValue("nationality", country?.code ?? "")}
          onBlur={() => formik.setFieldTouched("nationality", true)}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Nacionalidad"
              required
              error={nationalityError || countries.status === "error"}
              helperText={
                countries.status === "error"
                  ? "No pudimos cargar los países. Revisa tu conexión."
                  : nationalityError
                    ? formik.errors.nationality
                    : undefined
              }
            />
          )}
        />
        <TextField
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          required
          {...textFieldProps(formik, "password")}
          helperText={textFieldProps(formik, "password").helperText ?? "Al menos 12 caracteres."}
        />
        <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
          {formik.isSubmitting ? "Creando cuenta…" : "Crear cuenta"}
        </Button>
        {isOnline ? null : (
          <Typography variant="caption" role="status">
            Necesitas conexión para crear una cuenta.
          </Typography>
        )}
      </Stack>
    </AuthLayout>
  );
}
