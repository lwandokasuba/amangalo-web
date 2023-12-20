import { gql } from '@apollo/client';
import { ApolloClientFunctionProps } from '../../utils';
import { PROFILE_FIELDS } from '../fragments';
import { ProfileType } from '../../types/Profile.types';

export const CREATE_PROFILE = gql`
  ${PROFILE_FIELDS}
  mutation CreateProfile($firstName: String!, $lastName: String!, $middleName: String, $dateOfBirth: Float, $addressLine1: String, $addressLine2: String, $city: String, $province: String, $country: String, $postalCode: String, $email: String!, $phone1: String, $phone2: String, $facebook: String, $twitter: String, $instagram: String, $website: String, $password: String) {
    createProfile(firstName: $firstName, lastName: $lastName, middleName: $middleName, dateOfBirth: $dateOfBirth, addressLine1: $addressLine1, addressLine2: $addressLine2, city: $city, province: $province, country: $country, postalCode: $postalCode, email: $email, phone1: $phone1, phone2: $phone2, facebook: $facebook, twitter: $twitter, instagram: $instagram, website: $website, password: $password) {
      ...ProfileFields
    }
  }  
`;

export interface CreateProfileProps extends ApolloClientFunctionProps {
  firstName: string;
  lastName: string;
  middleName?: string;
  dateOfBirth?: number;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  province?: string;
  country?: string;
  postalCode?: string;
  email: string;
  phone1?: string;
  phone2?: string;
  facebook?: string;
  twitter?: string;
  instagram?: string;
  website?: string;
  password: string;
}

export function createProfile(args: CreateProfileProps) {
  return args.client.mutate<{ createProfile: ProfileType }>({
    mutation: CREATE_PROFILE,
    variables: {
      ...args,
    },
  });
}
