import React, { useContext } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { Provider as PaperProvider } from 'react-native-paper';
import { Provider } from 'react-redux';
import Toast from 'react-native-toast-message';

import Auth from './Context/Store/Auth';
import AuthGlobal from './Context/Store/AuthGlobal';
import store from './Redux/store';
import Header from './Shared/Header';
import Login from './Screens/User/Login';
import Main from './Navigators/Main';
import CashierNavigator from './Navigators/CashierNavigator';

const AuthenticatedApp = () => {
  const auth = useContext(AuthGlobal);

  if (auth.loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#0F766E" />
        <Text style={styles.statusText}>Checking staff account...</Text>
      </View>
    );
  }

  if (!auth.user) {
    return <Login authError={auth.error} />;
  }

  if (!auth.role) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Account not assigned</Text>
        <Text style={styles.statusText}>
          {auth.error || 'Ask an administrator to assign an account role.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            try {
              await auth.signOut();
            } catch (signOutError) {
              Toast.show({
                type: 'error',
                text1: 'Sign out failed',
                text2: signOutError.message || 'Please try again.',
              });
            }
          }}
          style={styles.signOutButton}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.app}>
      <Header />
      <View style={styles.dashboard}>
        {auth.role === 'admin' ? <Main /> : <CashierNavigator />}
      </View>
    </View>
  );
};

export default function App() {
  return (
    <Provider store={store}>
      <Auth>
        <PaperProvider>
          <NavigationContainer>
            <AuthenticatedApp />
          </NavigationContainer>
          <Toast />
        </PaperProvider>
      </Auth>
    </Provider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#F1F5F9' },
  dashboard: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F1F5F9',
  },
  title: { color: '#0F172A', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  statusText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 10,
  },
  signOutButton: {
    marginTop: 20,
    backgroundColor: '#0F766E',
    borderRadius: 10,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  signOutText: { color: '#FFFFFF', fontWeight: '700' },
});
