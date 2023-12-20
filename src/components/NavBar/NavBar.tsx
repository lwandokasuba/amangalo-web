import * as React from 'react';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import LogoutIcon from '@mui/icons-material/Logout';
import { useNavigate } from 'react-router-dom';
import { Avatar, Container, IconButton } from '@mui/material';
import { useAuth } from '../../context';

export function NavBar() {
  const navigate = useNavigate();
  const handleClick = (to: string) => {
    navigate(to);
  };
  const { currentUser, logout } = useAuth();
  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Container>
          <Toolbar>
            <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
              Amangalo
            </Typography>
            <Button onClick={() => handleClick('/')} color="inherit">Home</Button>
            <Button onClick={() => handleClick('league')} color="inherit">Leagues</Button>
            <Button onClick={() => handleClick('tournament')} color="inherit">Tournaments</Button>
            {!currentUser ? (
              <>
                <Button onClick={() => handleClick('register')} color="inherit">Register</Button>
                <Button onClick={() => handleClick('login')} color="inherit">Login</Button>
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
        </Container>
      </AppBar>
    </Box>
  );
}
