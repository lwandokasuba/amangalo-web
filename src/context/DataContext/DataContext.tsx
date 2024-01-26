/* eslint-disable import/no-extraneous-dependencies */
import React, {
  createContext, useContext, useEffect, useState,
} from 'react';
import {
  ApolloClient,
  createHttpLink,
  InMemoryCache,
  NormalizedCacheObject,
} from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { DataContextProps, DataProviderProps } from './DataContext.types';
import { useAuth } from '../AuthContext';

const DataContext = createContext<DataContextProps>(undefined!);
export function useData() {
  return useContext(DataContext);
}

const inMemoryCache = new InMemoryCache();

export function DataProvider({
  children,
}: DataProviderProps) {
  const [dataClient, setDataClient] = useState<ApolloClient<NormalizedCacheObject>>();
  const { currentUser } = useAuth();

  useEffect(() => {
    if (currentUser?.token) {
      if (dataClient) {
        dataClient.clearStore();
      }
      const httpLink = createHttpLink({
        uri: 'https://amangalo-sptzutsnxa-uc.a.run.app',
      });

      const authLink = setContext((_, { headers }) => ({
        headers: {
          ...headers,
          authorization: `Bearer ${currentUser?.token}`,
        },
      }));

      const client = new ApolloClient({
        cache: inMemoryCache,
        link: authLink.concat(httpLink),
        connectToDevTools: true,
      });

      client.resetStore();
      setDataClient(client);
    }
  }, [currentUser]);

  return (
    <DataContext.Provider
      value={{
        dataClient,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}
