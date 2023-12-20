import { gql } from '@apollo/client';
import { ADDRESS_FIELDS } from './address.fields';
import { CONTACT_FIELDS } from './contact.fields';

export const PROFILE_FIELDS = gql`
  ${ADDRESS_FIELDS}
  ${CONTACT_FIELDS}
  fragment ProfileFields on Profile {
    id
    uid
    firstName
    lastName
    middleName
    dateOfBirth
    contact {
      ...ContactFields
    }
    address {
      ...AddressFields
    }
  }
`;
