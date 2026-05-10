import { Client, Account, Databases } from 'appwrite';

export const client = new Client()
  .setEndpoint(import.meta.env.VITE_APPWRITE_ENDPOINT || '')
  .setProject(import.meta.env.VITE_APPWRITE_PROJECT_ID || '');

export const account = new Account(client);
export const databases = new Databases(client);
export const databaseId = import.meta.env.VITE_APPWRITE_DATABASE_ID || '';
export const messagesCollectionId = import.meta.env.VITE_APPWRITE_MESSAGES_COLLECTION_ID || '';
export const friendRequestsCollectionId = import.meta.env.VITE_APPWRITE_FRIEND_REQUESTS_COLLECTION_ID || '';
export const friendsCollectionId = import.meta.env.VITE_APPWRITE_FRIENDS_COLLECTION_ID || '';
