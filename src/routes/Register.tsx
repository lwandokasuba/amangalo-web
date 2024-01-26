/* eslint-disable import/no-cycle */
import React from 'react';
// eslint-disable-next-line import/no-cycle
// import { Box } from '@mui/material';
import { RegisterForm } from '../components';
import { AmaColors } from '..';

export default function Register() {
  return (
    <div style={{ backgroundColor: AmaColors.secondary }}>
      <RegisterForm />
    </div>
  );
}
