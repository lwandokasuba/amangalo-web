/* eslint-disable @typescript-eslint/strict-boolean-expressions */
/* eslint-disable @typescript-eslint/prefer-ts-expect-error */
/* eslint-disable react/no-unescaped-entities */
import React, { useEffect, useState } from 'react';
import {
  Avatar,
  Button,
  CssBaseline,
  TextField,
  Typography,
  Container,
  Toolbar,
  Grid,
  Link,
  InputAdornment,
  IconButton,
  Paper,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
// import { Loading } from '../Loading'
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context';
import { LinearLoading } from '../LinearLoading';

export function Login(): JSX.Element {
  const [email, setEmail] = useState<string>();
  const [password, setPassword] = useState<string>();
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const {
    login,
    loadingCurrentUser,
    setLoadingCurrentUser,
    errors,
    setErrors,
    currentUser,
  } = useAuth();
  const navigate = useNavigate();

  const handleMouseDownPassword = (event: {
    preventDefault: () => void;
  }): void => {
    event.preventDefault();
  };

  const handleClickShowPassword = (): void => {
    setShowPassword(!showPassword);
  };

  const handleSignIn = (e: { preventDefault: () => void }): void => {
    e.preventDefault();
    if (email && password) {
      setLoadingCurrentUser(true);
      login(email, password).catch((error) => {
        setErrors(error);
        setLoadingCurrentUser(false);
      });
    }
  };

  useEffect(() => {
    if (currentUser?.uid) {
      navigate('/');
    }
  }, [currentUser]);

  return (
    <Container component="main" maxWidth="sm">
      <CssBaseline />
      <Toolbar />
      <Paper>
        <LinearLoading activate={loadingCurrentUser} />
        <Grid
          container
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 6,
          }}
        >
          <Avatar sx={{ bgcolor: 'primary.main' }}>
            <LockOutlinedIcon />
          </Avatar>
          <Typography component="h1" variant="h5">
            Log In
          </Typography>
          <Typography variant="body2" color="error">
            {errors?.message}
          </Typography>
          <form noValidate>
            <TextField
              type="email"
              variant="outlined"
              margin="normal"
              required
              fullWidth
              id="email"
              name="email"
              placeholder="Email"
              autoComplete="email"
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              required
              fullWidth
              name="password"
              placeholder="Password"
              type={showPassword ? 'text' : 'password'}
              id="password"
              autoComplete="password"
              onChange={(e) => setPassword(e.target.value)}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label="toggle password visibility"
                      onClick={handleClickShowPassword}
                      onMouseDown={handleMouseDownPassword}
                      edge="end"
                    >
                      {showPassword ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button
              fullWidth
              variant="contained"
              color="primary"
              onClick={handleSignIn}
            >
              Log In
            </Button>
          </form>
          <Grid>
            <Link href="/register" align="center">
              Don't have an account? Sign Up
            </Link>
          </Grid>
        </Grid>
      </Paper>
      <Toolbar />
      <Toolbar />
    </Container>
  );
}
