import { useEffect, useState } from 'react';
import { account, client, databases, databaseId, messagesCollectionId, friendRequestsCollectionId, friendsCollectionId } from './appwrite';
import { Query, type Models } from 'appwrite';

type AppwriteUser = {
  $id: string;
  name: string;
  email: string;
};

type MessageItem = Models.Document & {
  senderEmail: string;
  recipientEmail: string;
  content: string;
  isRead?: boolean;
  $createdAt: string;
};

type FriendRequest = Models.Document & {
  fromEmail: string;
  toEmail: string;
  status: 'pending' | 'accepted' | 'rejected';
  $createdAt: string;
};

type Friend = Models.Document & {
  userEmail: string;
  friendEmail: string;
  $createdAt: string;
};

const formatDate = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

function App() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState<AppwriteUser | null>(null);
  const [tab, setTab] = useState<'chat' | 'friends'>('chat');
  const [friendEmail, setFriendEmail] = useState('');
  const [selectedFriend, setSelectedFriend] = useState<string>(() => {
    return localStorage.getItem('selectedFriend') || '';
  });
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<MessageItem[]>(() => {
    const saved = localStorage.getItem('chatMessages');
    return saved ? JSON.parse(saved) : [];
  });
  const [status, setStatus] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pendingRequests, setPendingRequests] = useState<FriendRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);

  const isConfigured = Boolean(
    databaseId &&
      messagesCollectionId &&
      import.meta.env.VITE_APPWRITE_ENDPOINT &&
      import.meta.env.VITE_APPWRITE_PROJECT_ID
  );

  // Persist selected friend and messages
  useEffect(() => {
    localStorage.setItem('selectedFriend', selectedFriend);
  }, [selectedFriend]);

  useEffect(() => {
    localStorage.setItem('chatMessages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    account
      .get()
      .then((response) => setUser(response as AppwriteUser))
      .catch(() => setUser(null));
  }, []);

  // Keep session alive and prevent logout during chat
  useEffect(() => {
    if (!user) return;

    const sessionCheckInterval = setInterval(() => {
      account.get().catch(() => {
        // Session expired, but don't log out during active chat
        console.warn('Session check: please re-authenticate if needed');
      });
    }, 60000); // Check every 60 seconds

    return () => clearInterval(sessionCheckInterval);
  }, [user]);

  useEffect(() => {
    if (!selectedFriend || !user) {
      setMessages([]);
      return;
    }

    loadMessages(selectedFriend);
    markMessagesAsRead(selectedFriend);

    const unsubscribe = client.subscribe(
      `databases.${databaseId}.collections.${messagesCollectionId}.documents`,
      (response) => {
        if (response.payload) {
          loadMessages(selectedFriend);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [selectedFriend, user]);

  useEffect(() => {
    if (!user) return;

    loadFriends();
    loadFriendRequests();

    const unsubscribe = client.subscribe(
      `databases.${databaseId}.collections.${friendRequestsCollectionId}.documents`,
      () => {
        loadFriendRequests();
      }
    );

    return () => {
      unsubscribe();
    };
  }, [user]);

  const loadMessages = async (friend: string) => {
    if (!user || !friend) return;

    try {
      const [outgoing, incoming] = await Promise.all([
        databases.listDocuments<MessageItem>(databaseId, messagesCollectionId, [
          Query.equal('senderEmail', user.email),
          Query.equal('recipientEmail', friend),
          Query.orderAsc('$createdAt'),
        ]),
        databases.listDocuments<MessageItem>(databaseId, messagesCollectionId, [
          Query.equal('senderEmail', friend),
          Query.equal('recipientEmail', user.email),
          Query.orderAsc('$createdAt'),
        ]),
      ]);

      const allMessages = [...outgoing.documents, ...incoming.documents].sort(
        (a, b) => new Date(a.$createdAt).getTime() - new Date(b.$createdAt).getTime()
      );
      setMessages(allMessages);
      setStatus('Chat loaded.');
    } catch (error) {
      setStatus('Unable to load messages.');
      console.error(error);
    }
  };

  const markMessagesAsRead = async (friend: string) => {
    if (!user || !friend) return;

    try {
      const unreadMessages = await databases.listDocuments<MessageItem>(databaseId, messagesCollectionId, [
        Query.equal('senderEmail', friend),
        Query.equal('recipientEmail', user.email),
      ]);

      for (const msg of unreadMessages.documents) {
        if (!msg.isRead) {
          await databases.updateDocument(databaseId, messagesCollectionId, msg.$id, {
            isRead: true,
          });
        }
      }
    } catch (error) {
      console.error('Error marking messages as read:', error);
    }
  };

  const loadFriends = async () => {
    if (!user) return;

    try {
      const response = await databases.listDocuments<Friend>(databaseId, friendsCollectionId, [
        Query.equal('userEmail', user.email),
      ]);
      setFriends(response.documents);
    } catch (error) {
      console.error('Error loading friends:', error);
    }
  };

  const loadFriendRequests = async () => {
    if (!user) return;

    try {
      const [pending, sent] = await Promise.all([
        databases.listDocuments<FriendRequest>(databaseId, friendRequestsCollectionId, [
          Query.equal('toEmail', user.email),
          Query.equal('status', 'pending'),
        ]),
        databases.listDocuments<FriendRequest>(databaseId, friendRequestsCollectionId, [
          Query.equal('fromEmail', user.email),
          Query.equal('status', 'pending'),
        ]),
      ]);

      setPendingRequests(pending.documents);
      setSentRequests(sent.documents);
    } catch (error) {
      console.error('Error loading friend requests:', error);
    }
  };

  const sendFriendRequest = async () => {
    if (!friendEmail.trim() || !user) {
      setStatus('Enter a friend email.');
      return;
    }

    if (friendEmail.trim() === user.email) {
      setStatus('You cannot add yourself.');
      return;
    }

    try {
      // Check if already friends
      const existingFriend = await databases.listDocuments<Friend>(databaseId, friendsCollectionId, [
        Query.equal('userEmail', user.email),
        Query.equal('friendEmail', friendEmail.trim()),
      ]);

      if (existingFriend.documents.length > 0) {
        setStatus('Already friends with this user.');
        return;
      }

      // Check if request already exists
      const existingRequest = await databases.listDocuments<FriendRequest>(databaseId, friendRequestsCollectionId, [
        Query.equal('fromEmail', user.email),
        Query.equal('toEmail', friendEmail.trim()),
        Query.equal('status', 'pending'),
      ]);

      if (existingRequest.documents.length > 0) {
        setStatus('Friend request already sent.');
        return;
      }

      await databases.createDocument(databaseId, friendRequestsCollectionId, 'unique()', {
        fromEmail: user.email,
        toEmail: friendEmail.trim(),
        status: 'pending',
      });

      setFriendEmail('');
      setStatus('Friend request sent!');
      await loadFriendRequests();
    } catch (error) {
      setStatus('Failed to send friend request.');
      console.error(error);
    }
  };

  const acceptFriendRequest = async (request: FriendRequest) => {
    if (!user) return;

    try {
      // Update request status
      await databases.updateDocument(databaseId, friendRequestsCollectionId, request.$id, {
        status: 'accepted',
      });

      // Create friendship
      await Promise.all([
        databases.createDocument(databaseId, friendsCollectionId, 'unique()', {
          userEmail: user.email,
          friendEmail: request.fromEmail,
        }),
        databases.createDocument(databaseId, friendsCollectionId, 'unique()', {
          userEmail: request.fromEmail,
          friendEmail: user.email,
        }),
      ]);

      setStatus('Friend request accepted!');
      await loadFriendRequests();
      await loadFriends();
    } catch (error) {
      setStatus('Failed to accept friend request.');
      console.error(error);
    }
  };

  const rejectFriendRequest = async (request: FriendRequest) => {
    try {
      await databases.updateDocument(databaseId, friendRequestsCollectionId, request.$id, {
        status: 'rejected',
      });
      setStatus('Friend request rejected.');
      await loadFriendRequests();
    } catch (error) {
      setStatus('Failed to reject friend request.');
      console.error(error);
    }
  };

  const handleLogin = async () => {
    try {
      setStatus('Signing in...');
      await account.createEmailSession(email, password);
      const response = await account.get();
      setUser(response as AppwriteUser);
      setStatus('Logged in successfully.');
    } catch (error) {
      setStatus('Login failed. Check your email and password.');
      console.error(error);
    }
  };

  const handleRegister = async () => {
    try {
      setStatus('Creating your account...');
      await account.create('unique()', email, password, email);
      await account.createEmailSession(email, password);
      const response = await account.get();
      setUser(response as AppwriteUser);
      setStatus('Account created and signed in.');
    } catch (error) {
      setStatus('Registration failed. Try a different email.');
      console.error(error);
    }
  };

  const handleLogout = async () => {
    try {
      await account.deleteSession('current');
      setUser(null);
      setSelectedFriend('');
      setMessages([]);
      localStorage.removeItem('selectedFriend');
      localStorage.removeItem('chatMessages');
      setStatus('Logged out.');
    } catch (error) {
      setStatus('Failed to log out.');
      console.error(error);
    }
  };

  const handleSend = async () => {
    if (!messageText.trim() || !selectedFriend || !user) {
      setStatus('Add a message.');
      return;
    }

    const messageContent = messageText.trim();

    // Optimistic UI update - add message immediately
    const optimisticMessage: MessageItem = {
      $id: Date.now().toString(),
      $collectionId: messagesCollectionId,
      $databaseId: databaseId,
      $createdAt: new Date().toISOString(),
      $updatedAt: new Date().toISOString(),
      $permissions: [],
      senderEmail: user.email,
      recipientEmail: selectedFriend,
      content: messageContent,
      isRead: false,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setMessageText('');

    try {
      await databases.createDocument(databaseId, messagesCollectionId, 'unique()', {
        senderEmail: user.email,
        recipientEmail: selectedFriend,
        content: messageContent,
        isRead: false,
      });
      setStatus('Message sent.');
    } catch (error) {
      // Remove optimistic message on error and reload
      setMessages((prev) => prev.filter((msg) => msg.$id !== optimisticMessage.$id));
      setStatus('Failed to send message.');
      await loadMessages(selectedFriend);
      console.error(error);
    }
  };

  return (
    <div className="container">
      <h1>Appwrite Chat</h1>
      {!isConfigured && (
        <div className="container" style={{ margin: '2rem auto' }}>
          <h2>Configuration Required</h2>
          <p>Please copy <code>.env.example</code> to <code>.env</code> and set your Appwrite values.</p>
        </div>
      )}
      {isConfigured && !user ? (
        <section>
          <h2>{mode === 'login' ? 'Sign in' : 'Register'}</h2>
          <form className="form" onSubmit={(event) => event.preventDefault()}>
            <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <div className="row">
              <button type="button" onClick={mode === 'login' ? handleLogin : handleRegister}>
                {mode === 'login' ? 'Login' : 'Register'}
              </button>
              <button type="button" className="secondary" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
                {mode === 'login' ? 'Create account' : 'Back to login'}
              </button>
            </div>
          </form>
          <p className="status">{status}</p>
        </section>
      ) : (
        <section>
          <div className="row">
            <div>
              <p>Signed in as <strong>{user?.email}</strong></p>
            </div>
            <button className="secondary" type="button" onClick={handleLogout}>
              Logout
            </button>
          </div>

          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${tab === 'chat' ? 'active' : ''}`}
              onClick={() => setTab('chat')}
            >
              Chats
            </button>
            <button
              type="button"
              className={`tab-btn ${tab === 'friends' ? 'active' : ''}`}
              onClick={() => setTab('friends')}
            >
              Friends {pendingRequests.length > 0 && `(${pendingRequests.length})`}
            </button>
          </div>

          {tab === 'chat' ? (
            <div className="chat-box">
              <h3>My Friends</h3>
              {friends.length === 0 ? (
                <p>No friends yet. Add friends from the Friends tab.</p>
              ) : (
                <div className="friends-list">
                  {friends.map((friend) => (
                    <button
                      key={friend.$id}
                      type="button"
                      className={`friend-item ${selectedFriend === friend.friendEmail ? 'active' : ''}`}
                      onClick={() => setSelectedFriend(friend.friendEmail)}
                    >
                      {friend.friendEmail}
                    </button>
                  ))}
                </div>
              )}

              {selectedFriend ? (
                <>
                  <div className="message-list">
                    {messages.length === 0 ? (
                      <p>No messages yet. Start a conversation!</p>
                    ) : (
                      messages.map((message) => {
                        const isMine = message.senderEmail === user!.email;
                        return (
                          <div key={message.$id} className={`message ${isMine ? 'sent' : 'received'}`}>
                            <div>{message.content}</div>
                            <div className="meta">
                              {isMine ? 'You' : message.senderEmail} • {formatDate(message.$createdAt)}
                              {!isMine && message.isRead && <span className="read-indicator"> ✓ Read</span>}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="row">
                    <textarea
                      rows={3}
                      placeholder="Type a message..."
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                    />
                  </div>
                  <div className="row">
                    <button type="button" onClick={handleSend}>
                      Send message
                    </button>
                  </div>
                </>
              ) : (
                <p>Select a friend to chat.</p>
              )}
            </div>
          ) : (
            <div className="friends-box">
              <h3>Add Friend</h3>
              <div className="row">
                <input
                  type="email"
                  placeholder="Friend email"
                  value={friendEmail}
                  onChange={(e) => setFriendEmail(e.target.value)}
                />
                <button type="button" onClick={sendFriendRequest}>
                  Send Request
                </button>
              </div>

              {pendingRequests.length > 0 && (
                <div>
                  <h4>Pending Requests ({pendingRequests.length})</h4>
                  <div className="requests-list">
                    {pendingRequests.map((request) => (
                      <div key={request.$id} className="request-item">
                        <span>{request.fromEmail}</span>
                        <div className="row">
                          <button type="button" onClick={() => acceptFriendRequest(request)}>
                            Accept
                          </button>
                          <button type="button" className="secondary" onClick={() => rejectFriendRequest(request)}>
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {sentRequests.length > 0 && (
                <div>
                  <h4>Sent Requests ({sentRequests.length})</h4>
                  <div className="requests-list">
                    {sentRequests.map((request) => (
                      <div key={request.$id} className="request-item">
                        <span>{request.toEmail}</span>
                        <span className="status-badge">Pending</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <h4>My Friends</h4>
              {friends.length === 0 ? (
                <p>No friends yet.</p>
              ) : (
                <div className="requests-list">
                  {friends.map((friend) => (
                    <div key={friend.$id} className="request-item">
                      <span>{friend.friendEmail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="status">{status}</p>
        </section>
      )}
    </div>
  );
}

export default App;
