import { gql } from '@apollo/client';

export const ADDRESS_FIELDS = gql`
  fragment AddressFields on Address {
    addressLine1
    addressLine2
    city
    province
    postalCode
    country
  }
`;
