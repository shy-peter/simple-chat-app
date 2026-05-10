# Appwrite Chat App

A real-time React chat application using Appwrite with friend requests and message read receipts.

## Available Versions

- **Web**: React + Vite (responsive for all screens)
- **Mobile**: React Native + Expo (iOS/Android)

For the mobile version, see [../chatapp-mobile/README.md](../chatapp-mobile/README.md)

## Features
- Email/password login and registration
- Friend request system (send, accept, reject)
- Real-time messaging with read receipts
- Chat persistence (survives page refresh)
- Friends list management
- Session keepalive during chat
- Instant message delivery
- Fully responsive design (mobile, tablet, desktop)

## Setup

1. Copy the example environment variables:

```bash
cp .env.example .env
```

2. Update `.env` with your Appwrite settings:
- `VITE_APPWRITE_ENDPOINT` → your Appwrite endpoint URL (example: `https://cloud.appwrite.io/v1`)
- `VITE_APPWRITE_PROJECT_ID` → your Appwrite project ID
- `VITE_APPWRITE_DATABASE_ID` → the database ID 
- `VITE_APPWRITE_MESSAGES_COLLECTION_ID` → messages collection name
- `VITE_APPWRITE_FRIEND_REQUESTS_COLLECTION_ID` → friend requests collection name
- `VITE_APPWRITE_FRIENDS_COLLECTION_ID` → friends collection name

3. Create Appwrite collections in your database:

   **messages** collection:
   - `senderEmail` (string)
   - `recipientEmail` (string)
   - `content` (string)
   - `isRead` (boolean, default: false)

   **friend_requests_** collection:
   - `fromEmail` (string)
   - `toEmail` (string)
   - `status` (string, default: "pending")

   **friends** collection:
   - `userEmail` (string)
   - `friendEmail` (string)

4. Set collection permissions for authenticated users to create, read, and update documents.

5. Install and run:

```bash
npm install
npm run dev
```

6. Open `http://localhost:5173` in your browser.

## Usage

1. Register or login with your email
2. Go to Friends tab to send friend requests
3. Accept incoming requests
4. Go to Chats tab to message accepted friends
5. Messages are persisted and show read status

## Responsive Design

The web app is fully responsive:
- **Mobile (< 480px)**: Optimized for small screens
- **Tablet (480px - 768px)**: Optimized layout
- **Desktop (> 768px)**: Full-featured interface

## Tech Stack
- React + Vite
- TypeScript
- Appwrite (Backend)
- Real-time subscriptions

## Project Structure
```
.
├── src/
│   ├── App.tsx          # Main component
│   ├── appwrite.ts      # Appwrite setup
│   ├── main.tsx         # Entry point
│   └── styles.css       # Responsive styles
├── index.html
├── package.json
└── .env.example
```
# simple-chat-app
