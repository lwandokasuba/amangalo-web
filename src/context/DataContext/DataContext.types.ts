// eslint-disable-next-line import/no-extraneous-dependencies
import {
  ApolloClient, NormalizedCacheObject,
} from '@apollo/client';

export interface DataContextProps {
  dataClient: ApolloClient<NormalizedCacheObject> | undefined,
}

export interface DataProviderProps {
  children?: React.ReactNode,
}
