import { List, Typography } from "@mui/material";

import { formatRelativeTime } from "../../utils/format.js";
import UserListItem from "../users/UserListItem.jsx";

// People the viewer follows who made a public visit here (épica 16).
export default function KnownVisitors({ knownVisitors }) {
  if (knownVisitors.total === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Ninguna persona que sigues ha registrado una visita pública aquí.
      </Typography>
    );
  }
  const hiddenCount = knownVisitors.total - knownVisitors.items.length;
  return (
    <>
      <List dense disablePadding>
        {knownVisitors.items.map((visitor) => (
          <UserListItem
            key={visitor.id}
            user={visitor}
            secondaryText={`Estuvo aquí ${formatRelativeTime(visitor.last_visit_at)}`}
          />
        ))}
      </List>
      {hiddenCount > 0 ? (
        <Typography variant="caption" color="text.secondary">
          y {hiddenCount} {hiddenCount === 1 ? "persona más" : "personas más"}
        </Typography>
      ) : null}
    </>
  );
}
