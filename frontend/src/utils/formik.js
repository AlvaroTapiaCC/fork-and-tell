// Connects a Formik field to an MUI TextField: value, handlers and the
// validation message once the user has left the field (or tried to submit).
export function textFieldProps(formik, name) {
  const showError = Boolean(formik.touched[name] && formik.errors[name]);
  return {
    id: name,
    name,
    value: formik.values[name],
    onChange: formik.handleChange,
    onBlur: formik.handleBlur,
    error: showError,
    helperText: showError ? formik.errors[name] : undefined,
  };
}
