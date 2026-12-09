import CircularProgress from '@mui/material/CircularProgress';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { colors, fontSizes } from "@/theme/tokens";
import { useLingui } from '@lingui/react/macro';

/** Centered spinner; `height` reserves space so pages don't jump when data arrives. */
export function LoadingState({ height = 300, message }: { height?: number | string; message?: string }) {
  const { t } = useLingui();
  return (
    <Box
      sx={{
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
      }}
    >
      <CircularProgress
        color="primary"
        aria-label={message || t({ id: 'loadingState.default', message: 'Loading' })}
      />
      {message && <Typography>{message}</Typography>}
    </Box>
  );
}

export function ErrorState({
  message: messageProp,
  action,
  height = 200,
}: {
  message?: string;
  action?: ReactNode;
  height?: number | string;
}) {
  const { t } = useLingui();
  const message =
    messageProp ?? t({ id: 'errorState.default', message: 'Something went wrong. Please refresh.' });
  return (
    <Box
      role="alert"
      sx={{
        minHeight: height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        textAlign: 'center',
        p: 2,
      }}
    >
      <Typography sx={{ fontSize: fontSizes.md, color: colors.onSurfaceVariant }}>
        {message}
      </Typography>
      {action}
    </Box>
  );
}
