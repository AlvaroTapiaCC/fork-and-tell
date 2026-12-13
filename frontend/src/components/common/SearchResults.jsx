import { List, Typography } from "@mui/material";

import { LIST_STATUS } from "../../hooks/useCursorList.js";
import { MINIMUM_TERM_LENGTH } from "../../utils/search.js";
import LoadMoreButton from "./LoadMoreButton.jsx";
import { ErrorState, LoadingState } from "./StateView.jsx";

// Incremental search results with their states: term too short, loading,
// error, no results and the paginated list.
export default function SearchResults({ list, term, renderItem, emptyState, shortTermHint }) {
  if (term.length < MINIMUM_TERM_LENGTH) {
    return (
      shortTermHint ?? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
          Escribe al menos {MINIMUM_TERM_LENGTH} caracteres para buscar.
        </Typography>
      )
    );
  }
  if (list.status === LIST_STATUS.LOADING) {
    return <LoadingState label="Buscando…" />;
  }
  if (list.status === LIST_STATUS.ERROR) {
    return <ErrorState error={list.error} onRetry={list.reload} />;
  }
  if (list.items.length === 0) {
    return emptyState;
  }
  return (
    <>
      <Typography variant="subtitle2" component="h2" sx={{ pt: 1 }}>
        Resultados
      </Typography>
      <List sx={{ bgcolor: "background.paper", borderRadius: 3 }} aria-live="polite">
        {list.items.map(renderItem)}
      </List>
      <LoadMoreButton list={list} />
    </>
  );
}
