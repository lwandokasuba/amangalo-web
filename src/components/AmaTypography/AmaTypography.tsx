/* eslint-disable react/prop-types */
/* eslint-disable react/jsx-props-no-spreading */
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React from 'react';
// eslint-disable-next-line import/no-cycle
import { AmaColors } from '../..';

export type HeadingProps = React.ComponentProps<typeof Typography>;

export function Heading({ children, align }: HeadingProps) {
  return (
    <Typography align={align} fontWeight="700" variant="h6" component="div" color="text.primary">
      {children}
    </Typography>
  );
}

export interface HeadingButtonProps extends React.ComponentProps<typeof Button> {
  // eslint-disable-next-line react/require-default-props
  bgcolor?: string,
}

export function HeadingButton({ children, sx, ...props }: HeadingButtonProps) {
  return (
    <Button {...props} variant="text" sx={{ textTransform: 'none', ...sx }}>
      <Heading>{children}</Heading>
    </Button>
  );
}

export function AmaRoundedButton({
  children, sx, bgcolor, ...props
}: HeadingButtonProps) {
  return (
    <Button
      {...props}
      variant="contained"
      sx={{
        textTransform: 'none', borderRadius: 20, bgcolor: bgcolor ?? AmaColors.darkSecondary, ...sx,
      }}
    >
      <Heading>{children}</Heading>
    </Button>
  );
}

export function SubHeading({ children, align }: HeadingProps) {
  return (
    <Typography align={align} fontWeight="700" variant="body1" component="div" color="text.secondary">
      {children}
    </Typography>
  );
}

export function Paragraph({ children, p }: HeadingProps) {
  return (
    <Typography fontWeight="700" variant="h5" component="div" align="center" p={p} color="text.secondary" paragraph>
      {children}
    </Typography>
  );
}

export function SubParagraph({ children }: HeadingProps) {
  return (
    <Typography fontWeight="400" variant="body2" component="div" color="text.secondary">
      {children}
    </Typography>
  );
}

export function Title({ children }: HeadingProps) {
  return (
    <Typography variant="h4" fontWeight="700" component="div" color="text.primary">
      {children}
    </Typography>
  );
}
