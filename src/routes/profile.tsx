import React from 'react';
import {
  Box,
  Card, CardContent, CardHeader, Container, Grid, Toolbar, Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useData, useAuth } from '../context';
import { getProfileByUid } from '../graphql';
import { ProfileType } from '../types/Profile.types';
// eslint-disable-next-line import/no-cycle
import { AmaColors } from '..';

export default function Profile() {
  const [profile, setProfile] = React.useState<ProfileType>();
  const { dataClient } = useData();
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (currentUser && dataClient) {
      getProfileByUid({ client: dataClient, uid: currentUser.uid })
        .subscribe(({ data }) => {
          if (data?.profileByUid) {
            setProfile(data.profileByUid);
          }
        });
    } else {
      setProfile(undefined);
      navigate('/login');
    }
  }, [currentUser, dataClient]);
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: AmaColors.secondary }}>
      <Toolbar />
      <Toolbar />
      <Container maxWidth="md">
        <Grid
          container
          direction="row"
          justifyContent="flex-start"
          alignItems="center"
        >
          <Grid item xs={6}>
            <Card sx={{ bgcolor: AmaColors.darkSecondary }}>
              <CardHeader
                sx={{ bgcolor: AmaColors.darkSecondary }}
                title={(
                  <Typography color="text.primary" variant="h4">
                    {profile?.firstName}
                    {' '}
                    {profile?.lastName}
                  </Typography>
              )}
                subheader={(
                  <Typography color="text.secondary" variant="body1">
                    {profile?.contact?.email}
                  </Typography>
              )}
              />
              <CardContent>
                <Typography color="text.secondary" variant="body1">
                  {dayjs(profile?.dateOfBirth).format('DD/MM/YYYY')}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}
