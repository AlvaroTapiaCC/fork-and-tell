import LockIcon from "@mui/icons-material/Lock";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { Chip } from "@mui/material";

export default function VisibilityChip({ visibility }) {
  const isPrivate = visibility === "private";
  return (
    <Chip
      size="small"
      variant={isPrivate ? "filled" : "outlined"}
      color={isPrivate ? "error" : "default"}
      icon={isPrivate ? <LockIcon /> : <VisibilityIcon />}
      label={isPrivate ? "Privado" : "Público"}
    />
  );
}
