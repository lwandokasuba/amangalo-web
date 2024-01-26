// eslint-disable-next-line @typescript-eslint/prefer-ts-expect-error
// @ts-ignore
import { AuthError, UserCredential } from 'firebase/auth';
import { Dispatch, SetStateAction } from 'react';
import { UserType } from '../../types';

export interface AuthContextType {
  currentUser: UserType | undefined
  errors: TypeError | undefined
  loadingCurrentUser: boolean
  continueWithGoogleRedirect: () => Promise<void>
  continueWithGooglePopup: () => Promise<void>
  login: (email: string, password: string) => Promise<UserCredential>
  logout: () => Promise<void>
  setErrors: Dispatch<SetStateAction<AuthError | undefined>>
  setLoadingCurrentUser: Dispatch<SetStateAction<boolean>>
}
