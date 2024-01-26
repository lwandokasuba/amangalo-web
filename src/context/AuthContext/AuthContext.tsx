/* eslint-disable @typescript-eslint/prefer-ts-expect-error */
/* eslint-disable @typescript-eslint/strict-boolean-expressions */
/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable @typescript-eslint/promise-function-async */
// @ts-ignore
import {
  AuthError, GoogleAuthProvider,
  signInWithEmailAndPassword, signInWithRedirect, getAuth, signInWithPopup, onAuthStateChanged,
} from 'firebase/auth';
import React, {
  createContext, FC, useContext, useEffect, useState,
} from 'react';
import { AuthContextType } from './AuthContext.types';
import { AuthProviderProps } from './AuthProvider.types';
import { UserType } from '../../types';
import { app } from '../../firebase';

const googleProvider = new GoogleAuthProvider();

const AuthContext = createContext<AuthContextType>(undefined!);

export const useAuth = () => useContext(AuthContext);

export const AuthProviderBase: FC<{
  children: React.ReactNode,
  auth: any
}> = ({ children, auth }) => {
  const [currentUser, setCurrentUser] = useState<UserType | undefined>(undefined);
  const [loadingCurrentUser, setLoadingCurrentUser] = useState(true);
  const [errors, setErrors] = useState<AuthError | undefined>();

  const login = (
    email: string,
    password: string,
  ) => signInWithEmailAndPassword(auth, email, password);

  const logout = () => auth.signOut();

  const continueWithGoogleRedirect = () => signInWithRedirect(auth, googleProvider);

  const continueWithGooglePopup = () => signInWithPopup(auth, googleProvider)
    .then((result) => {
      if (result.user) {
        result.user.getIdTokenResult().then((idTokenResult: any) => {
          setCurrentUser({
            displayName: result.user.displayName,
            email: result.user.email,
            uid: result.user.uid,
            admin: idTokenResult.claims.admin,
            token: idTokenResult.token,
          });
        });
      } else {
        setCurrentUser(undefined);
      }
      setLoadingCurrentUser(false);
    }).catch((error) => {
      setErrors(error.message);
    });

  useEffect(() => {
    onAuthStateChanged(auth, (user) => {
      if (user) {
        user.getIdTokenResult().then((idTokenResult) => {
          setCurrentUser({
            displayName: user.displayName,
            email: user.email,
            uid: user.uid,
            admin: idTokenResult.claims.admin,
            token: idTokenResult.token,
          });
        });
      } else {
        setCurrentUser(undefined);
      }
      setLoadingCurrentUser(false);
    });
  }, []);

  return (
    <AuthContext.Provider value={{
      currentUser,
      errors,
      loadingCurrentUser,
      continueWithGoogleRedirect,
      continueWithGooglePopup,
      login,
      logout,
      setErrors,
      setLoadingCurrentUser,
    }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function AuthProvider({ children }: AuthProviderProps) {
  const auth = getAuth(app);
  return (
    <AuthProviderBase auth={auth}>
      {children}
    </AuthProviderBase>
  );
}
