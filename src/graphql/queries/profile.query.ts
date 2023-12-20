import { gql } from '@apollo/client';
import { PROFILE_FIELDS } from '../fragments';
import { ApolloClientFunctionProps } from '../../utils';
import { ProfileType } from '../../types/Profile.types';

export const GET_PROFILES = gql`
  ${PROFILE_FIELDS}
  query GetProfiles {
    profiles {
      ...ProfileFields
    }
  }
`;

export function getProfiles({ client }: ApolloClientFunctionProps) {
  return client.watchQuery<{ profiles: ProfileType }>({
    query: GET_PROFILES,
  });
}

export const GET_PROFILE_BY_UID = gql`
  ${PROFILE_FIELDS}
  query GetProfileByUid($uid: ID!) {
    profileByUid(uid: $uid) {
      ...ProfileFields
    }
  }
`;

export interface GetProfileByUidProps extends ApolloClientFunctionProps {
  uid: string;
}

export function getProfileByUid({ client, uid }: GetProfileByUidProps) {
  return client.watchQuery<{ profileByUid: ProfileType }>({
    query: GET_PROFILE_BY_UID,
    variables: {
      uid,
    },
  });
}
