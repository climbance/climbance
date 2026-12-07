import { Redirect } from 'expo-router';

import { APP_HOME } from '@climb/core';

export default function Entry() {
  return <Redirect href={APP_HOME} />;
}
