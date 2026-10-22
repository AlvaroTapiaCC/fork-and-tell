import { Alert, Snackbar } from "@mui/material";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

const FeedbackContext = createContext(null);

// One snackbar for the whole app, so the result of an action survives the
// navigation it usually triggers (e.g. "Reseña publicada" on the new page).
// MUI's Alert has role="alert", which screen readers announce.
export function FeedbackProvider({ children }) {
  const [message, setMessage] = useState(null);

  const showMessage = useCallback((text, severity = "success") => {
    setMessage({ text, severity, key: Date.now() });
  }, []);

  const closeMessage = () => setMessage(null);
  const value = useMemo(() => ({ showMessage }), [showMessage]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Snackbar
        key={message?.key}
        open={Boolean(message)}
        autoHideDuration={4000}
        onClose={closeMessage}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        {message ? (
          <Alert severity={message.severity} onClose={closeMessage} variant="filled">
            {message.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  return useContext(FeedbackContext);
}
