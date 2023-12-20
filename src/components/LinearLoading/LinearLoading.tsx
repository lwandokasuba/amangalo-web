/* eslint-disable @typescript-eslint/explicit-function-return-type */
import React from 'react';
import { Fade, LinearProgress } from '@mui/material';

export interface LinearLoadingProps {
  activate: boolean
}

export function LinearLoading({ activate }: LinearLoadingProps) {
  return (
    <Fade in={activate}>
      <LinearProgress />
    </Fade>
  );
}
