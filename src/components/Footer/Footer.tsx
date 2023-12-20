// Generate a footer using Material UI that is attached to the bottom of the page
// and contains a link to the GitHub repository for this project.

import React from 'react';
import { Link } from 'react-router-dom';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import LinkMui from '@mui/material/Link';
import { Container } from '@mui/material';

export function Footer() {
  return (
    <footer style={{
      position: 'absolute',
      bottom: 0,
      width: '100%',
      height: '60px',
      color: 'white',
      backgroundColor: 'black',
    }}
    >
      <Container>
        <Toolbar>
          <Typography variant="body1" color="textSecondary" align="center">
            <LinkMui
              component={Link}
              to="https://github.com/amangalo/frontend"
              color="white"
              underline="none"
            >
              Amangalo
            </LinkMui>
          </Typography>
        </Toolbar>
      </Container>
    </footer>
  );
}
