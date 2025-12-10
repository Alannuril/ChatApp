// app/chat.tsx
import NetInfo from "@react-native-community/netinfo";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { addDoc, onSnapshot, orderBy, query, serverTimestamp } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Button,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, messagesRef, storage } from "../firebase/config";

import { clearOutbox, getMessages, getOutbox, pushOutbox, saveMessages } from "../utils/chatStorage";

interface Message {
  id: string;
  text?: string;
  user: string;
  imageUrl?: string;
  createdAt: unknown;
  _localId?: string;
}

interface OutboxItem {
  type: "text" | "image";
  text?: string;
  imageBase64?: string;
  user: string;
  userUid: string;
  createdAt: number;
  _localId: string;
}

export default function ChatPage() {
  const [msg, setMsg] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const outboxFlushLock = useRef(false);

  // monitor connection
  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected);
    });
    NetInfo.fetch().then(state => setIsConnected(state.isConnected));
    return () => unsub();
  }, []);

  // auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
      if (!currentUser) {
        router.replace("/");
      }
    });
    return () => unsubscribe();
  }, []);

  // load cached messages and subscribe to server
  useEffect(() => {
    if (!isAuthReady) return;

    const loadCached = async () => {
      const cached = getMessages();
      if (cached?.length) setMessages(cached as Message[]);
    };
    loadCached();

    // subscribe to firestore
    const q = query(messagesRef, orderBy("createdAt", "asc"));
    const unsub = onSnapshot(
      q,
      snapshot => {
        const list: Message[] = [];
        snapshot.forEach(doc => {
          const data = doc.data();
          list.push({
            id: doc.id,
            text: data.text || "",
            user: data.user || "Unknown",
            imageUrl: data.imageUrl || "",
            createdAt: data.createdAt,
          } as Message);
        });
        setMessages(list);
        saveMessages(list);
      },
      err => {
        console.error("onSnapshot error", err);
      }
    );

    return () => unsub();
  }, [isAuthReady]);

  // flush outbox when regain connection
  useEffect(() => {
    if (isConnected) {
      flushOutbox();
    }
  }, [isConnected]);

  const flushOutbox = async () => {
    if (outboxFlushLock.current) return;
    outboxFlushLock.current = true;
    try {
      const items = getOutbox() as OutboxItem[];
      if (!items || !items.length) {
        outboxFlushLock.current = false;
        return;
      }

      for (const item of items) {
        try {
          if (item.type === "text") {
            await addDoc(messagesRef, {
              text: item.text,
              user: item.user,
              createdAt: serverTimestamp(),
            });
          } else if (item.type === "image" && item.imageBase64) {
            const filename = `images/${Date.now()}_${item.userUid || "unknown"}.jpg`;
            const storageRef = ref(storage, filename);

            const response = await fetch(`data:image/jpeg;base64,${item.imageBase64}`);
            const blob = await response.blob();

            await uploadBytes(storageRef, blob);
            const downloadURL = await getDownloadURL(storageRef);

            await addDoc(messagesRef, {
              user: item.user,
              imageUrl: downloadURL,
              createdAt: serverTimestamp(),
            });
          }
        } catch (e) {
          console.error("flushOutbox item error", e);
          throw e;
        }
      }

      await clearOutbox();
    } catch (e) {
      console.error("flushOutbox error", e);
    } finally {
      outboxFlushLock.current = false;
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace("/");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const sendMessage = async () => {
    if (!msg.trim() || !user?.email) {
      Alert.alert("Error", "Please enter a message and make sure you're logged in");
      return;
    }

    const payload: OutboxItem = {
      type: "text",
      text: msg.trim(),
      user: user.email,
      userUid: user.uid,
      createdAt: Date.now(),
      _localId: `local-${Date.now()}`
    };

    setMessages(prev => [
      ...prev,
      {
        id: payload._localId,
        text: payload.text,
        user: payload.user,
        createdAt: payload.createdAt,
        _localId: payload._localId
      }
    ]);

    setMsg("");

    if (isConnected) {
      try {
        await addDoc(messagesRef, {
          text: payload.text,
          user: payload.user,
          createdAt: serverTimestamp()
        });
      } catch (e) {
        console.error("sendMessage online error", e);
        await pushOutbox(payload);
        Alert.alert("Queued", "Message queued for sending due to network issue.");
      }
    } else {
      await pushOutbox(payload);
      Alert.alert("Offline", "You're offline — message saved and will be sent when online.");
    }
  };

  const sendImage = async () => {
    if (!user?.email) {
      Alert.alert("Error", "User not authenticated");
      return;
    }

    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        Alert.alert("Permission required", "Permission to access camera roll is required!");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.6,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const asset = result.assets[0];
      let base64 = asset.base64;

      if (!base64) {
        base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: "base64" });
        if (!base64) throw new Error("Failed to read image");
      }

      const payload: OutboxItem = {
        type: "image",
        imageBase64: base64,
        user: user.email,
        userUid: user.uid,
        createdAt: Date.now(),
        _localId: `local-img-${Date.now()}`
      };

      setMessages(prev => [
        ...prev,
        {
          id: payload._localId,
          user: payload.user,
          imageUrl: `data:image/jpeg;base64,${payload.imageBase64}`,
          createdAt: payload.createdAt,
          _localId: payload._localId
        }
      ]);

      if (isConnected) {
        try {
          const filename = `images/${Date.now()}_${user.uid}.jpg`;
          const storageRef = ref(storage, filename);
          const response = await fetch(`data:image/jpeg;base64,${payload.imageBase64}`);
          const blob = await response.blob();

          await uploadBytes(storageRef, blob);
          const downloadURL = await getDownloadURL(storageRef);

          await addDoc(messagesRef, {
            user: user.email,
            imageUrl: downloadURL,
            createdAt: serverTimestamp(),
          });
        } catch (e) {
          console.error("sendImage upload error", e);
          await pushOutbox(payload);
          Alert.alert("Queued", "Image queued for sending due to network issue.");
        }
      } else {
        await pushOutbox(payload);
        Alert.alert("Offline", "You're offline — image queued and will be sent when online.");
      }
    } catch (error) {
      console.error("sendImage error", error);
      Alert.alert("Error", `Failed to send image: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  // render
  if (!isAuthReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Initializing...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Please login first</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chat Room</Text>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 10 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View
            style={[
              styles.msgBox,
              item.user === user.email ? styles.myMsg : styles.otherMsg,
            ]}
          >
            <Text style={[
              styles.sender,
              { color: item.user === user.email ? '#fff' : '#666' }
            ]}>
              {item.user === user.email ? 'You' : item.user}
            </Text>
            {item.text ? (
              <Text style={[
                styles.messageText,
                { color: item.user === user.email ? '#fff' : '#000' }
              ]}>
                {item.text}
              </Text>
            ) : null}
            {item.imageUrl ? (
              <Image
                source={{ uri: item.imageUrl }}
                style={styles.image}
                onError={(error) => console.error("Image loading error:", error)}
              />
            ) : null}
          </View>
        )}
        ListEmptyComponent={() => (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No messages yet. Start the conversation!</Text>
          </View>
        )}
      />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Tulis pesan..."
          value={msg}
          onChangeText={setMsg}
          multiline
          maxLength={500}
        />
        <Button
          title="Send"
          onPress={sendMessage}
          disabled={!msg.trim()}
        />
        <TouchableOpacity onPress={sendImage} style={styles.imageButton}>
          <Text style={styles.cameraIcon}>📷</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /* same styles as before, keep them identical */
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 15, borderBottomWidth: 1, borderColor: '#E5E5EA', backgroundColor: '#f8f9fa'
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  logoutButton: { backgroundColor: '#ff4444', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 15 },
  logoutText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  loadingText: { fontSize: 16, color: '#666' },
  msgBox: { padding: 12, borderRadius: 12, marginVertical: 4, maxWidth: "80%", shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  myMsg: { backgroundColor: "#007AFF", alignSelf: "flex-end" },
  otherMsg: { backgroundColor: "#E5E5EA", alignSelf: "flex-start" },
  sender: { fontSize: 12, fontWeight: "600", marginBottom: 4 },
  messageText: { fontSize: 16, lineHeight: 20 },
  inputRow: { flexDirection: "row", padding: 10, borderTopWidth: 1, borderColor: "#E5E5EA", alignItems: "flex-end", backgroundColor: '#fff' },
  input: { flex: 1, borderWidth: 1, borderRadius: 20, padding: 12, marginRight: 10, borderColor: "#E5E5EA", maxHeight: 100, fontSize: 16 },
  image: { width: 200, height: 150, marginTop: 8, borderRadius: 12, resizeMode: 'cover' },
  imageButton: { marginLeft: 8, padding: 8, borderRadius: 20, backgroundColor: '#007AFF', justifyContent: 'center', alignItems: 'center' },
  cameraIcon: { fontSize: 20, color: '#fff' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 50 },
  emptyText: { fontSize: 16, color: '#666', textAlign: 'center' },
});
