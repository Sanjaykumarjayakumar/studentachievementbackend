import admin from 'firebase-admin';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(currentDir, '../../.env') });

let initialized = false;

const initializeFirebaseAdmin = () => {
  if (initialized) {
    return admin;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const privateKeyId = process.env.FIREBASE_PRIVATE_KEY_ID;

  if (!projectId || !clientEmail || !privateKey) {
    console.error('Missing Firebase Admin environment variables:');
    console.error(`  FIREBASE_PROJECT_ID: ${projectId ? 'yes' : 'no'}`);
    console.error(`  FIREBASE_CLIENT_EMAIL: ${clientEmail ? 'yes' : 'no'}`);
    console.error(`  FIREBASE_PRIVATE_KEY: ${privateKey ? 'yes' : 'no'}`);
    throw new Error(
      'Missing Firebase Admin environment variables. ' +
        'Please add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY to your .env file.'
    );
  }

  try {
    if (!privateKey.includes('-----BEGIN') || !privateKey.includes('-----END')) {
      throw new Error('FIREBASE_PRIVATE_KEY format is invalid. Must be a PEM-formatted private key.');
    }

    const certConfig = {
      type: 'service_account',
      project_id: projectId,
      private_key_id: privateKeyId || 'key-id',
      private_key: privateKey,
      client_email: clientEmail,
      client_id: '0',
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://oauth2.googleapis.com/token',
      auth_provider_x509_cert_url: 'https://www.googleapis.com/oauth2/v1/certs'
    };

    admin.initializeApp({
      credential: admin.credential.cert(certConfig)
    });

    console.log('Firebase Admin initialized successfully');
    initialized = true;
  } catch (error) {
    console.error('Failed to initialize Firebase Admin:', error.message);
    throw error;
  }

  return admin;
};

export const verifyFirebaseToken = async (idToken) => {
  try {
    const firebaseAdmin = initializeFirebaseAdmin();
    const decoded = await firebaseAdmin.auth().verifyIdToken(idToken);
    return decoded;
  } catch (error) {
    console.error('Token verification failed:', error.message);
    if (error.message.includes('Firebase has not been initialized')) {
      throw new Error('Firebase Admin SDK not initialized. Check your environment variables.');
    }
    if (error.message.includes('Decoding token')) {
      throw new Error('Invalid Firebase token format');
    }
    if (error.message.includes('Auth token revoked')) {
      throw new Error('Firebase token has been revoked');
    }
    throw new Error(`Token verification failed: ${error.message}`);
  }
};
