import { Address } from './Address.types';
import { Contact } from './Contact.types';

export type ProfileType = {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: number;
  contact: Contact;
  address: Address;
};
