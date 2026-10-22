import { ThemeProvider } from "@mui/material/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { ErrorState } from "../src/components/common/StateView.jsx";
import VisibilitySelect from "../src/components/common/VisibilitySelect.jsx";
import { ApiError } from "../src/services/apiClient.js";
import theme from "../src/theme/theme.js";
import { VISIBILITY } from "../src/utils/activity.js";

function renderWithTheme(element) {
  return render(<ThemeProvider theme={theme}>{element}</ThemeProvider>);
}

test("the visibility choice explains its effect and reports changes", () => {
  const handleChange = vi.fn();
  renderWithTheme(<VisibilitySelect value={VISIBILITY.PUBLIC} onChange={handleChange} />);

  expect(screen.getByText(/feed de quienes te siguen/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /privado/i }));

  expect(handleChange).toHaveBeenCalledWith(VISIBILITY.PRIVATE);
});

test("a private photo forces a private review", () => {
  renderWithTheme(
    <VisibilitySelect
      value={VISIBILITY.PRIVATE}
      onChange={() => {}}
      privateOnlyReason="La foto es privada, así que la reseña también debe serlo."
    />,
  );

  expect(screen.getByRole("button", { name: /público/i })).toBeDisabled();
  expect(screen.getByText(/la reseña también debe serlo/)).toBeInTheDocument();
});

test("a network error is told apart from a server error", () => {
  const { unmount } = renderWithTheme(<ErrorState error={new ApiError("x", { kind: "network" })} />);
  expect(screen.getByText("Sin conexión")).toBeInTheDocument();
  unmount();

  renderWithTheme(<ErrorState error={new ApiError("x", { kind: "http", status: 500 })} onRetry={() => {}} />);
  expect(screen.getByText("No pudimos cargar esto")).toBeInTheDocument();
  expect(screen.getByText(/servidor no pudo responder/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
});
