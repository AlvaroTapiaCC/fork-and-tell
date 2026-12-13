// Only the Latin subset and the weights the theme uses are bundled, so the
// service worker precaches a handful of font files instead of every subset.
import "@fontsource/roboto/latin-400.css";
import "@fontsource/roboto/latin-500.css";
import "@fontsource/roboto/latin-700.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./app/App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
