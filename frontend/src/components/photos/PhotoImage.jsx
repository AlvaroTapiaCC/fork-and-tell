import { Box } from "@mui/material";

// Every published photo goes through here so it always has alternative text
// and the Figma placeholder background while it loads.
export default function PhotoImage({ src, alt, aspectRatio = "4 / 3", rounded = true, sx }) {
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      loading="lazy"
      sx={{
        display: "block",
        width: "100%",
        aspectRatio,
        objectFit: "cover",
        bgcolor: "surface.containerHighest",
        borderRadius: rounded ? 2 : 0,
        ...sx,
      }}
    />
  );
}
