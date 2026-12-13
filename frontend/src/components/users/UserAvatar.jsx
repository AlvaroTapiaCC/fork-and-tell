import { Avatar } from "@mui/material";

import { initials } from "../../utils/format.js";

export default function UserAvatar({ user, size = 40 }) {
  return (
    <Avatar
      aria-hidden="true"
      sx={{ width: size, height: size, fontSize: size * 0.4, bgcolor: "surface.avatar", color: "background.paper" }}
    >
      {initials(user.name ?? user.handle)}
    </Avatar>
  );
}
