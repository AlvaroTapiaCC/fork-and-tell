import { CssBaseline } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import { RouterProvider } from "react-router-dom";

import { FeedbackProvider } from "../contexts/FeedbackContext.jsx";
import { SessionProvider } from "../contexts/SessionContext.jsx";
import theme from "../theme/theme.js";
import { router } from "./router.jsx";

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <SessionProvider>
        <FeedbackProvider>
          <RouterProvider router={router} />
        </FeedbackProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
