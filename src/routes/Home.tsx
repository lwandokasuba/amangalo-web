import React from 'react';
import { Container, Grid } from '@mui/material';
import { Parallax, ParallaxLayer } from '@react-spring/parallax';
// eslint-disable-next-line import/no-cycle
import { AmaRoundedButton, Paragraph } from '../components/AmaTypography';
// import polygon from '../assets/polygon.svg';
// eslint-disable-next-line import/no-cycle
import { AmaColors } from '..';

export default function Home() {
  return (
    <Parallax pages={1} style={{ overflow: 'hidden' }}>
      <ParallaxLayer
        offset={0}
        speed={0.5}
        factor={1}
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: AmaColors.primary,
          // backgroundImage: `url(${polygon})`,
          // backgroundSize: 'cover',
          // backgroundPosition: 'center',
        }}
      >
        <Container maxWidth="md">
          <Grid
            container
            direction="column"
            justifyContent="center"
            alignItems="center"
            spacing={2}
          >
            <Grid item xs={12}>
              <Paragraph>
                Create and manage leagues, create tournaments, and track progress and results.
              </Paragraph>
            </Grid>
            <Grid item xs={12}>
              <AmaRoundedButton href="/login">
                Get Started
              </AmaRoundedButton>
            </Grid>
          </Grid>
        </Container>
      </ParallaxLayer>
      {/* <ParallaxLayer
        offset={0.99}
        speed={0.1}
        style={{
          backgroundColor: AmaColors.secondary,
        }}
      >
        <Container maxWidth="md">
          <Grid
            container
            direction="column"
            justifyContent="center"
            alignItems="center"
            spacing={2}
          >
            <Grid item xs={12}>
              <Paragraph>
                Create and manage leagues, create tournaments, and track progress and results.
              </Paragraph>
            </Grid>
            <Grid item xs={12}>
              <AmaRoundedButton>
                Get Started
              </AmaRoundedButton>
            </Grid>
          </Grid>
        </Container>
      </ParallaxLayer> */}
    </Parallax>
  );
}
