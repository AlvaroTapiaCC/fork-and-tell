import { ListItem, ListItemAvatar, ListItemButton, ListItemText } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import { formatHandle } from "../../utils/format.js";
import UserAvatar from "./UserAvatar.jsx";

// A person in a list; `action` is an optional control on the right, such as
// the follow button of the search results.
export default function UserListItem({ user, secondaryText, action }) {
  return (
    <ListItem disablePadding secondaryAction={action}>
      <ListItemButton component={RouterLink} to={`/users/${user.handle}`} sx={{ pr: action ? 18 : 2 }}>
        <ListItemAvatar>
          <UserAvatar user={user} />
        </ListItemAvatar>
        <ListItemText primary={formatHandle(user.handle)} secondary={secondaryText ?? user.name} />
      </ListItemButton>
    </ListItem>
  );
}
