import * as React from 'react';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import { useNavigate } from 'react-router-dom';
import {
  Avatar, Container, Drawer, Hidden, IconButton, Stack,
} from '@mui/material';
import { useAuth } from '../../context';
// eslint-disable-next-line import/no-cycle
import { AmaRoundedButton, HeadingButton } from '../AmaTypography';
import { AmaColors } from '../..';
import { LinearLoading } from '../LinearLoading';

export function NavBar() {
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();
  const handleClick = (to: string) => {
    navigate(to);
  };
  const { currentUser, logout, loadingCurrentUser } = useAuth();
  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="fixed" sx={{ bgcolor: AmaColors.darkSecondary }} elevation={0}>
        <Toolbar>
          <Box sx={{ flexGrow: 1 }}>
            <HeadingButton href="/">
              Amangalo
            </HeadingButton>
          </Box>
          <Hidden mdDown>
            <HeadingButton href="teams">Teams</HeadingButton>
            <HeadingButton href="league">Leagues</HeadingButton>
            <HeadingButton href="tournament">Tournaments</HeadingButton>
            {!currentUser ? (
              <AmaRoundedButton href="/login">
                Get Started
              </AmaRoundedButton>
            ) : (
              <>
                <IconButton onClick={() => handleClick('profile')}>
                  <Avatar sx={{
                    bgcolor: AmaColors.primary,
                    color: AmaColors.text.primary,
                  }}
                  >
                    {currentUser?.email?.charAt(0)}
                  </Avatar>
                </IconButton>
                <IconButton onClick={logout}>
                  <LogoutIcon sx={{ color: AmaColors.primary }} />
                </IconButton>
              </>
            )}
          </Hidden>
          <Hidden mdUp>
            <IconButton onClick={() => setOpen(!open)}>
              <MenuIcon sx={{ color: AmaColors.primary }} />
            </IconButton>
          </Hidden>
        </Toolbar>
        <LinearLoading activate={loadingCurrentUser} />
      </AppBar>
      <Drawer
        variant="temporary"
        anchor="right"
        open={open}
        sx={{
          '& .MuiDrawer-paper': { boxSizing: 'border-box', bgcolor: AmaColors.darkSecondary },
        }}
      >
        <Container sx={{ width: '400px' }}>
          <Stack direction="column" spacing={2} alignItems="center">
            <IconButton onClick={() => setOpen(!open)}>
              <CloseIcon sx={{ color: AmaColors.primary }} />
            </IconButton>
            <HeadingButton href="teams">Teams</HeadingButton>
            <HeadingButton href="league">Leagues</HeadingButton>
            <HeadingButton href="tournament">Tournaments</HeadingButton>
            {!currentUser ? (
              <HeadingButton href="/login">
                Get Started
              </HeadingButton>
            ) : (
              <Stack direction="row">
                <IconButton onClick={() => handleClick('profile')}>
                  <Avatar>{currentUser?.email?.charAt(0)}</Avatar>
                </IconButton>
                <IconButton onClick={logout}>
                  <LogoutIcon sx={{ color: AmaColors.primary }} />
                </IconButton>
              </Stack>
            )}
          </Stack>
        </Container>
      </Drawer>
    </Box>
  );
}
