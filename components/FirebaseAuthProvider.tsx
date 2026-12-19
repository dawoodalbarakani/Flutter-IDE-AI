'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth, googleProvider, testFirestoreConnection } from '@/lib/firebase';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  firestoreOffline: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  user: null,
  authReady: false,
  firestoreOffline: false,
  authError: null,
  signInWithGoogle: async () => null,
  signOutUser: async () => {},
  clearAuthError: () => {},
});

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreOffline, setFirestoreOffline] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    void testFirestoreConnection().then((status) => {
      if (active && status.offline) {
        setFirestoreOffline(true);
      }
    });

    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        if (!active) return;
        setUser(nextUser);
        setAuthReady(true);
      },
      (err) => {
        if (!active) return;
        setAuthError(err.message);
        setAuthReady(true);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(getFirebaseAuth(), googleProvider);
      return cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
      return null;
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    try {
      await signOut(getFirebaseAuth());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-out failed.');
    }
  };

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
        firestoreOffline,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  return useContext(FirebaseAuthContext);
}
