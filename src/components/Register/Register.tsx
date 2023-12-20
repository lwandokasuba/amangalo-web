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
import { useAuth, useData } from '../../context';
import { LinearLoading } from '../LinearLoading';
import { DatePicker } from '../DatePicker';
import { createProfile } from '../../graphql';

export function RegisterForm(): JSX.Element {
  const [email, setEmail] = useState<string>();
  const [password, setPassword] = useState<string>();
  const [firstName, setFirstName] = useState<string>();
  const [lastName, setLastName] = useState<string>();
  const [middleName, setMiddleName] = useState<string>();
  const [phone1, setPhone] = useState<string>();
  const [phone2, setPhone2] = useState<string>();
  const [addressLine1, setAddressLine1] = useState<string>();
  const [addressLine2, setAddressLine2] = useState<string>();
  const [city, setCity] = useState<string>();
  const [province, setProvince] = useState<string>();
  const [country, setCountry] = useState<string>();
  const [postalCode, setPostalCode] = useState<string>();
  const [dateOfBirth, setDateOfBirth] = useState<string>();
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [disableButton, setDisableButton] = useState<boolean>(true);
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

  const { dataClient } = useData();

  useEffect(() => {
    if (dataClient && email && password && firstName && lastName && dateOfBirth) {
      setDisableButton(false);
    }
  }, [dataClient, email, password, firstName, lastName, dateOfBirth]);

  const handleSignUp = (e: { preventDefault: () => void }): void => {
    e.preventDefault();
    if (dataClient && email && password && firstName && lastName && dateOfBirth) {
      setLoadingCurrentUser(true);
      createProfile({
        client: dataClient,
        email,
        firstName,
        lastName,
        middleName,
        phone1,
        phone2,
        addressLine1,
        addressLine2,
        city,
        province,
        country,
        postalCode,
        dateOfBirth: parseInt(dateOfBirth, 10),
        password,
      })
        .then(() => {
          login(email, password);
        })
        .catch((err) => {
          setErrors(err);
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
            Register
          </Typography>
          <Typography variant="body2" color="error">
            {errors?.message}
          </Typography>
          <form noValidate>
            <TextField
              variant="outlined"
              margin="normal"
              required
              fullWidth
              id="firstName"
              name="firstName"
              placeholder="First Name"
              autoComplete="firstName"
              autoFocus
              onChange={(e) => setFirstName(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="middleName"
              name="middleName"
              placeholder="Middle Name"
              autoComplete="middleName"
              autoFocus
              onChange={(e) => setMiddleName(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              required
              fullWidth
              id="lastName"
              name="lastName"
              placeholder="Last Name"
              autoComplete="lastName"
              autoFocus
              onChange={(e) => setLastName(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="phone1"
              name="phone1"
              placeholder="Phone 1"
              autoComplete="phone1"
              autoFocus
              onChange={(e) => setPhone(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="phone2"
              name="phone2"
              placeholder="Phone 2"
              autoComplete="phone2"
              autoFocus
              onChange={(e) => setPhone2(e.target.value)}
            />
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
              fullWidth
              id="addressLine1"
              name="addressLine1"
              placeholder="Address Line 1"
              autoComplete="addressLine1"
              autoFocus
              onChange={(e) => setAddressLine1(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="addressLine2"
              name="addressLine2"
              placeholder="Address Line 2"
              autoComplete="addressLine2"
              autoFocus
              onChange={(e) => setAddressLine2(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="city"
              name="city"
              placeholder="City"
              autoComplete="city"
              autoFocus
              onChange={(e) => setCity(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="province"
              name="province"
              placeholder="Province"
              autoComplete="province"
              autoFocus
              onChange={(e) => setProvince(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="country"
              name="country"
              placeholder="Country"
              autoComplete="country"
              autoFocus
              onChange={(e) => setCountry(e.target.value)}
            />
            <TextField
              variant="outlined"
              margin="normal"
              fullWidth
              id="postalCode"
              name="postalCode"
              placeholder="Postal Code"
              autoComplete="postalCode"
              autoFocus
              onChange={(e) => setPostalCode(e.target.value)}
            />
            <DatePicker setValue={setDateOfBirth} />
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
              onClick={handleSignUp}
              disabled={disableButton}
            >
              Register
            </Button>
          </form>
          <Grid>
            <Link href="/login" align="center">
              Already have an account? Sign In
            </Link>
          </Grid>
        </Grid>
      </Paper>
      <Toolbar />
      <Toolbar />
    </Container>
  );
}
