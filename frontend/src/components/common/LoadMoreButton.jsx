import { Alert, Button, Stack } from "@mui/material";

import { errorMessage } from "../../utils/format.js";

// Footer of a cursor-paginated list: the next page on demand, and the error of
// that page without hiding what was already loaded.
export default function LoadMoreButton({ list }) {
  if (!list.hasMore && !list.error) {
    return null;
  }
  return (
    <Stack spacing={1} sx={{ py: 2 }}>
      {list.error ? <Alert severity="error">{errorMessage(list.error)}</Alert> : null}
      {list.hasMore ? (
        <Button variant="outlined" onClick={list.loadMore} disabled={list.isLoadingMore}>
          {list.isLoadingMore ? "Cargando…" : "Cargar más"}
        </Button>
      ) : null}
    </Stack>
  );
}
