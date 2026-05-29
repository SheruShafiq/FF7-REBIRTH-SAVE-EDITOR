import { Box, Skeleton, Stack } from "@mui/material";

export function SectionSkeleton() {
  return (
    <Box sx={{ px: "clamp(24px, 3vw, 44px)", py: 3 }}>
      <Stack spacing={2.5}>
        <Skeleton variant="text" width={100} height={14} sx={{ bgcolor: "rgba(130, 244, 255, 0.08)" }} />
        <Skeleton variant="text" width={260} height={40} sx={{ bgcolor: "rgba(130, 244, 255, 0.1)" }} />
        <Stack direction="row" spacing={1}>
          <Skeleton variant="text" width={70} height={14} sx={{ bgcolor: "rgba(130, 244, 255, 0.07)" }} />
          <Skeleton variant="text" width={55} height={14} sx={{ bgcolor: "rgba(130, 244, 255, 0.07)" }} />
          <Skeleton variant="text" width={65} height={14} sx={{ bgcolor: "rgba(130, 244, 255, 0.07)" }} />
        </Stack>
        <Skeleton variant="rounded" height={72} sx={{ bgcolor: "rgba(130, 244, 255, 0.06)" }} />
        <Skeleton variant="rounded" height={180} sx={{ bgcolor: "rgba(130, 244, 255, 0.06)" }} />
        <Skeleton variant="rounded" height={140} sx={{ bgcolor: "rgba(130, 244, 255, 0.06)" }} />
        <Skeleton variant="rounded" height={220} sx={{ bgcolor: "rgba(130, 244, 255, 0.06)" }} />
      </Stack>
    </Box>
  );
}
