import { List, ListItem, ListItemAvatar, ListItemText, Skeleton, Stack } from "@mui/material";

// Placeholders with the shape of the content that is loading, so it fills in
// instead of appearing out of nowhere. Hidden from screen readers: the
// surrounding region announces the loading state.

const CHIP_WIDTHS = [72, 64, 52, 68, 80, 66, 96, 60];

export function ChipsSkeleton({ count = CHIP_WIDTHS.length }) {
  return (
    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }} aria-hidden="true">
      {CHIP_WIDTHS.slice(0, count).map((width, index) => (
        <Skeleton key={index} variant="rounded" width={width} height={32} sx={{ borderRadius: 4 }} />
      ))}
    </Stack>
  );
}

export function ListSkeleton({ rows = 3 }) {
  return (
    <List sx={{ bgcolor: "background.paper", borderRadius: 3 }} aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <ListItem key={index}>
          <ListItemAvatar>
            <Skeleton variant="circular" width={40} height={40} />
          </ListItemAvatar>
          <ListItemText primary={<Skeleton width="55%" />} secondary={<Skeleton width="80%" />} />
        </ListItem>
      ))}
    </List>
  );
}
