import { Alert, Button, Link, Stack, TextField, Typography } from "@mui/material";
import { useFormik } from "formik";
import { Link as RouterLink, useLocation } from "react-router-dom";
import * as Yup from "yup";

import AuthLayout from "../components/common/AuthLayout.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { errorMessage } from "../utils/format.js";
import { textFieldProps } from "../utils/formik.js";

const UNAUTHORIZED_STATUS = 401;

const loginSchema = Yup.object({
  email: Yup.string().trim().email("Ingresa un correo válido.").required("Ingresa tu correo."),
  password: Yup.string().required("Ingresa tu contraseña."),
});

function loginErrorMessage(error) {
  if (error.status === UNAUTHORIZED_STATUS) {
    return "Correo o contraseña incorrectos. Intenta nuevamente.";
  }
  return errorMessage(error);
}

export default function LoginPage() {
  const { login } = useSession();
  const isOnline = useOnlineStatus();
  const { search } = useLocation();

  const formik = useFormik({
    initialValues: { email: "", password: "" },
    validationSchema: loginSchema,
    onSubmit: async (values, { setStatus }) => {
      setStatus(null);
      try {
        // On success the session context changes and PublicOnlyRoute
        // redirects to the requested page.
        await login({ email: values.email.trim(), password: values.password });
      } catch (error) {
        setStatus(loginErrorMessage(error));
      }
    },
  });

  return (
    <AuthLayout title="Iniciar sesión">
      <Typography variant="body2" sx={{ mb: 3 }}>
        Bienvenido de vuelta. Ingresa tus datos para continuar.
      </Typography>
      <Stack component="form" spacing={2} noValidate onSubmit={formik.handleSubmit}>
        {formik.status ? (
          <Alert severity="error" variant="filled">
            {formik.status}
          </Alert>
        ) : null}
        <TextField
          label="Correo electrónico"
          type="email"
          autoComplete="username"
          required
          {...textFieldProps(formik, "email")}
        />
        <TextField
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          required
          {...textFieldProps(formik, "password")}
        />
        <Button type="submit" variant="contained" disabled={formik.isSubmitting || !isOnline}>
          {formik.isSubmitting ? "Ingresando…" : "Iniciar sesión"}
        </Button>
        {isOnline ? null : (
          <Typography variant="caption" role="status">
            Necesitas conexión para iniciar sesión.
          </Typography>
        )}
        <Typography variant="body2" sx={{ textAlign: "center" }}>
          ¿No tienes cuenta?{" "}
          <Link component={RouterLink} to={`/register${search}`} color="inherit" sx={{ fontWeight: 500 }}>
            Crear cuenta
          </Link>
        </Typography>
      </Stack>
    </AuthLayout>
  );
}
