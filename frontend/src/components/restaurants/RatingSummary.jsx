import { Box, Rating, Stack, Typography } from "@mui/material";

// Summary of the public evaluations of a restaurant, as the backend computes
// it: overall average, total and one average per criterion.
export default function RatingSummary({ ratings, criterionNames }) {
  if (ratings.total === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Aún no tiene evaluaciones públicas.
      </Typography>
    );
  }
  return (
    <Stack
      direction="row"
      spacing={3}
      sx={{ alignItems: "center", bgcolor: "surface.primaryContainer", borderRadius: 3, p: 2 }}
    >
      <Stack sx={{ alignItems: "center", minWidth: 96 }}>
        <Typography variant="h1" component="p">
          {ratings.average.toFixed(1)}
        </Typography>
        <Rating value={ratings.average} precision={0.1} readOnly size="small" aria-hidden="true" />
        <Typography variant="caption" color="text.secondary">
          {ratings.total} {ratings.total === 1 ? "evaluación" : "evaluaciones"}
        </Typography>
      </Stack>
      <Box component="dl" sx={{ flexGrow: 1, m: 0 }}>
        {ratings.criteria.map((criterion) => (
          <Stack key={criterion.criterion} direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography component="dt" variant="caption">
              {criterionNames[criterion.criterion] ?? criterion.criterion}
            </Typography>
            <Typography component="dd" variant="caption" sx={{ fontWeight: 500, m: 0 }}>
              {criterion.average.toFixed(1)}
            </Typography>
          </Stack>
        ))}
      </Box>
    </Stack>
  );
}
