import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import { Box, Button, IconButton, LinearProgress, Stack, Typography } from "@mui/material";
import { useId } from "react";

import { ACCEPTED_PHOTO_TYPES } from "../../services/photoUpload.js";

const TILE_SIZE = 96;

function PhotoTile({ entry, onRemove, disabled }) {
  return (
    <Stack spacing={0.5} sx={{ width: TILE_SIZE }}>
      <Box sx={{ position: "relative" }}>
        <Box
          component="img"
          src={entry.previewUrl}
          alt={`Vista previa de ${entry.file.name}`}
          sx={{ width: TILE_SIZE, height: TILE_SIZE, objectFit: "cover", borderRadius: 2, display: "block" }}
        />
        {entry.uploadedPhoto ? null : (
          <IconButton
            size="small"
            onClick={() => onRemove(entry.id)}
            disabled={disabled}
            aria-label={`Quitar ${entry.file.name}`}
            sx={{ position: "absolute", top: -10, right: -10, bgcolor: "error.main", color: "error.contrastText", "&:hover": { bgcolor: "error.dark" } }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
      {entry.progress > 0 ? (
        <LinearProgress variant="determinate" value={entry.progress} aria-label={`Progreso de ${entry.file.name}`} />
      ) : null}
      {entry.error ? (
        <Typography variant="caption" color="error" role="alert">
          {entry.error}
        </Typography>
      ) : null}
    </Stack>
  );
}

// Previews of the chosen photos with their validation and progress, plus the
// "+" tile of the Figma to pick more. Upload logic lives in usePhotoUploads.
export default function PhotoPicker({ uploads, multiple = false, disabled = false, label }) {
  const inputId = useId();
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="label" htmlFor={inputId}>
        {label}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 2, pt: 1 }}>
        {uploads.entries.map((entry) => (
          <PhotoTile key={entry.id} entry={entry} onRemove={uploads.removeEntry} disabled={disabled} />
        ))}
        {uploads.canAddMore ? (
          <Button
            component="label"
            variant="outlined"
            disabled={disabled}
            sx={{ width: TILE_SIZE, height: TILE_SIZE, borderRadius: 2 }}
            aria-label={multiple ? "Agregar fotos" : "Elegir foto"}
          >
            <AddIcon />
            <input
              id={inputId}
              hidden
              type="file"
              accept={ACCEPTED_PHOTO_TYPES.join(",")}
              multiple={multiple}
              onChange={(event) => {
                uploads.addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </Button>
        ) : null}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        JPEG, PNG o WebP de hasta 10 MB.
      </Typography>
    </Stack>
  );
}
