import * as React from 'react';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import LogoutIcon from '@mui/icons-material/Logout';
import { useNavigate } from 'react-router-dom';
import { Avatar, IconButton } from '@mui/material';
import { useAuth } from '../../context';
// eslint-disable-next-line import/no-cycle
import { HeadingButton } from '../AmaTypography';
import { AmaColors } from '../..';

export function NavBar() {
  const navigate = useNavigate();
  const handleClick = (to: string) => {
    navigate(to);
  };
  const { currentUser, logout } = useAuth();
  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="fixed" sx={{ bgcolor: AmaColors.darkSecondary }} elevation={0}>
        <Toolbar>
          <Box sx={{ flexGrow: 1 }}>
            <HeadingButton href="/">
              Amangalo
            </HeadingButton>
          </Box>
          <HeadingButton href="teams">Teams</HeadingButton>
          <HeadingButton href="league">Leagues</HeadingButton>
          <HeadingButton href="tournament">Tournaments</HeadingButton>
          {!currentUser ? (
            <>
              <HeadingButton href="register">Sign Up</HeadingButton>
              <HeadingButton href="login">Sign In</HeadingButton>
            </>
          ) : (
            <>
              <IconButton onClick={() => handleClick('profile')}>
                <Avatar>{currentUser?.email?.charAt(0)}</Avatar>
              </IconButton>
              <IconButton onClick={logout}>
                <LogoutIcon color="inherit" />
              </IconButton>
            </>
          )}
        </Toolbar>
      </AppBar>
    </Box>
  );
}
