import { ThemeProvider } from "@mui/material/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";

import RouteErrorPage from "../src/pages/RouteErrorPage.jsx";
import theme from "../src/theme/theme.js";

function BrokenView() {
  throw new Error("a view that cannot render");
}

afterEach(() => {
  vi.restoreAllMocks();
});

test("a view that fails shows the error page, and going home recovers without reloading", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const router = createMemoryRouter(
    [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { path: "/", element: <p>Inicio</p> },
          { path: "/broken", element: <BrokenView /> },
        ],
      },
    ],
    { initialEntries: ["/broken"] },
  );
  render(
    <ThemeProvider theme={theme}>
      <RouterProvider router={router} />
    </ThemeProvider>,
  );

  expect(await screen.findByText("Algo salió mal")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Volver al inicio" }));

  expect(await screen.findByText("Inicio")).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/");
});
