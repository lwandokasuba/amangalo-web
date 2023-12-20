import { gql } from '@apollo/client';

export const CONTACT_FIELDS = gql`
  fragment ContactFields on Contact {
    phone1
    phone
    email
    facebook
    twitter
    instagram
    website
  }
`;
