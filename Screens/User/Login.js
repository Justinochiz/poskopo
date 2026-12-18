import React, { useContext, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AuthGlobal from '../../Context/Store/AuthGlobal';

const Login = ({ authError = '' }) => {
  const auth = useContext(AuthGlobal);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your staff email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await auth.signIn(email, password);
    } catch (signInError) {
      setError(signInError.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="storefront-outline" size={30} color="#0F766E" />
          </View>
          <Text style={styles.title}>Staff sign in</Text>
          <Text style={styles.subtitle}>
            Sign in with your assigned admin or cashier account.
          </Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="name@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            editable={!submitting}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            secureTextEntry
            textContentType="password"
            editable={!submitting}
            onSubmitEditing={handleSignIn}
          />

          {Boolean(error || authError) && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error || authError}
            </Text>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={handleSignIn}
            style={({ pressed }) => [
              styles.submitButton,
              (pressed || submitting) && styles.submitButtonPressed,
            ]}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Sign in</Text>
            )}
          </Pressable>
          <Text style={styles.footer}>
            Accounts are created and assigned a role by an administrator.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F1F5F9' },
  keyboardView: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#CCFBF1',
    marginBottom: 16,
  },
  title: { fontSize: 24, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 14, color: '#64748B', marginTop: 6, marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#0F172A',
    marginBottom: 16,
  },
  error: {
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  submitButton: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#0F766E',
  },
  submitButtonPressed: { opacity: 0.75 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  footer: { color: '#64748B', fontSize: 12, textAlign: 'center', marginTop: 16 },
});

export default Login;
