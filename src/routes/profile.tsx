import React from 'react';
import {
  Card, CardContent, CardHeader, Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import { useData, useAuth } from '../context';
import { getProfileByUid } from '../graphql';
import { ProfileType } from '../types/Profile.types';

export default function Profile() {
  const [profile, setProfile] = React.useState<ProfileType>();
  const { dataClient } = useData();
  const { currentUser } = useAuth();

  React.useEffect(() => {
    if (currentUser && dataClient) {
      getProfileByUid({ client: dataClient, uid: currentUser.uid })
        .subscribe(({ data }) => {
          if (data?.profileByUid) {
            setProfile(data.profileByUid);
          }
        });
    }
  }, [currentUser, dataClient]);
  return (
    <>
      <Card>
        <CardHeader title="My Profile" />
        <CardContent>
          <Typography variant="body1" color="textSecondary" align="center">
            {profile?.firstName}
            {' '}
            {profile?.lastName}
          </Typography>
          <Typography variant="body1" color="textSecondary" align="center">
            {profile?.contact?.email}
          </Typography>
          <Typography variant="body1" color="textSecondary" align="center">
            {dayjs(profile?.dateOfBirth).format('DD/MM/YYYY')}
          </Typography>
        </CardContent>
      </Card>
    </>
  );
}
