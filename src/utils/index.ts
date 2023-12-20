import { ApolloClient, NormalizedCacheObject } from '@apollo/client';

export interface ApolloClientFunctionProps {
  client: ApolloClient<NormalizedCacheObject>,
}
