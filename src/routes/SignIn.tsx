/* eslint-disable react/no-unescaped-entities */
/* eslint-disable import/no-cycle */
import {
  Box, Chip, Divider, Grid, IconButton, InputAdornment, Link, TextField, Typography,
} from '@mui/material';
import React, { useEffect } from 'react';
import GoogleIcon from '@mui/icons-material/Google';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import LoginIcon from '@mui/icons-material/Login';
import { VisibilityOff, Visibility } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { AmaRoundedButton, Heading, SubHeading } from '../components/AmaTypography';
import { AmaColors } from '..';
import { useAuth } from '../context';

export default function SignIn() {
  const [email, setEmail] = React.useState<string>('');
  const [password, setPassword] = React.useState<string>('');
  const [continueWithEmail, setContinueWithEmail] = React.useState<boolean>(false);
  const [showPassword, setShowPassword] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string>();
  const {
    login, setLoadingCurrentUser, currentUser, continueWithGoogleRedirect,
  } = useAuth();
  const navigate = useNavigate();

  const handleClickShowPassword = (): void => {
    setShowPassword(!showPassword);
  };

  useEffect(() => {
    if (currentUser?.uid) {
      navigate('/profile');
    }
  }, [currentUser]);

  return (
    <Grid
      sx={{ minHeight: '100vh', bgcolor: 'secondary.main' }}
      container
      direction="column"
      justifyContent="center"
      alignItems="center"
      spacing={1}
    >
      <Grid item xs={12}>
        <Heading>
          Welcome
        </Heading>
      </Grid>
      <Grid item xs={12}>
        <SubHeading>
          Sign in to your account to continue
        </SubHeading>
      </Grid>
      <Box m={1} />
      {error && (
        <Grid item xs={12}>
          <Typography color="error">
            {error}
          </Typography>
        </Grid>
      )}
      {continueWithEmail && (
        <Grid item xs={12}>
          <Chip
            label={email}
            icon={<EmailOutlinedIcon sx={{ color: AmaColors.primary }} />}
            onDelete={() => setContinueWithEmail(false)}
            color="primary"
            variant="outlined"
            sx={{ minWidth: '300px' }}
          />
        </Grid>
      )}
      <Grid item xs={12}>
        {!continueWithEmail ? (
          <TextField
            type="email"
            variant="outlined"
            margin="normal"
            required
            fullWidth
            id="email"
            name="email"
            placeholder="Enter your Email"
            autoComplete="email"
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
            sx={{ width: '300px' }}
          />
        ) : (
          <TextField
            type={showPassword ? 'text' : 'password'}
            variant="outlined"
            margin="normal"
            required
            fullWidth
            id="password"
            name="password"
            placeholder="Enter your Password"
            autoFocus
            onChange={(e) => setPassword(e.target.value)}
            sx={{ width: '300px' }}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label="toggle password visibility"
                    onClick={handleClickShowPassword}
                    edge="end"
                  >
                    {showPassword
                      ? <VisibilityOff sx={{ color: AmaColors.primary }} />
                      : <Visibility sx={{ color: AmaColors.primary }} />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
        )}
      </Grid>
      <Box m={1} />
      <Grid item xs={12}>
        <AmaRoundedButton
          sx={{ minWidth: '250px' }}
          onClick={() => {
            if (continueWithEmail && email && password) {
              setLoadingCurrentUser(true);
              login(email, password)
                .catch((err) => {
                  setError(err.message);
                });
            } else if (!continueWithEmail) {
              setContinueWithEmail(!continueWithEmail);
            }
          }}
          startIcon={!continueWithEmail ? (
            <EmailOutlinedIcon
              sx={{ color: AmaColors.primary }}
            />
          ) : (<LoginIcon sx={{ color: AmaColors.primary }} />)}
        >
          {continueWithEmail ? 'Sign In' : 'Continue with email'}
        </AmaRoundedButton>
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ color: AmaColors.primary }}>
          <SubHeading>
            Or
          </SubHeading>
        </Divider>
      </Grid>
      <Grid item xs={12}>
        <AmaRoundedButton
          onClick={() => {
            setLoadingCurrentUser(true);
            continueWithGoogleRedirect();
          }}
          startIcon={(
            <GoogleIcon
              sx={{ color: AmaColors.primary }}
            />
)}
        >
          Continue with google
        </AmaRoundedButton>
      </Grid>
      <Grid item xs={12}>
        <Link href="/register" align="center">
          Don't have an account? Sign Up
        </Link>
      </Grid>
    </Grid>
  );
}
