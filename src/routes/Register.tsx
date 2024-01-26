import React from 'react';
import { RegisterForm } from '../components';
import { AmaColors } from '..';

export default function Register() {
  return (
    <div style={{ backgroundColor: AmaColors.secondary }}>
      <RegisterForm />
    </div>
  );
}
