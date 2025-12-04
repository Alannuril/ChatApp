import {
  View,
  TextInput,
  Button,
  FlatList,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useEffect, useState } from "react";
import { onSnapshot, addDoc, orderBy, query, serverTimestamp } from "firebase/firestore";
import { auth, messagesRef, storage } from "../firebase/config";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { onAuthStateChanged, User, signOut } from "firebase/auth";
import { router } from "expo-router";
import * as FileSystem from 'expo-file-system';

interface Message {
  id: string;
  text?: string;
  user: string;
  imageUrl?: string;
  createdAt: any;
}

export default function ChatPage() {
  const [msg, setMsg] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false); // Add this

  // Monitor auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true); // Auth state is ready
      if (!currentUser) {
        router.replace("/");
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Request permission for image picker
    (async () => {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Sorry, we need camera roll permissions to make this work!');
      }
    })();
  }, []);

  useEffect(() => {
    // Only fetch messages if user is authenticated AND auth is ready
    if (!user || !isAuthReady) return;

    const loadCachedMessages = async () => {
      try {
        const cached = await AsyncStorage.getItem("cachedMessages");
        if (cached) {
          setMessages(JSON.parse(cached));
        }
      } catch (error) {
        console.error("Error loading cached messages:", error);
      }
    };

    loadCachedMessages();

    // Add longer delay to ensure user token is properly set
    const timer = setTimeout(() => {
      const q = query(messagesRef, orderBy("createdAt", "asc"));

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const list: Message[] = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            if (data) {
              list.push({ 
                id: doc.id, 
                text: data.text || '',
                user: data.user || 'Unknown',
                imageUrl: data.imageUrl || '',
                createdAt: data.createdAt
              } as Message);
            }
          });
          setMessages(list);
          
          AsyncStorage.setItem("cachedMessages", JSON.stringify(list))
            .catch(error => console.error("Error caching messages:", error));
        },
        (error) => {
          console.error("Error fetching messages:", error);
          if (error.code === 'permission-denied') {
            Alert.alert(
              "Setup Required", 
              "Please update Firestore rules in Firebase Console:\n\nFirestore → Rules → Add:\nallow read, write: if request.auth != null;",
              [
                { text: "OK" }
              ]
            );
          } else {
            Alert.alert("Error", `Failed to load messages: ${error.message}`);
          }
        }
      );

      return () => unsubscribe();
    }, 2000); // Increase delay to 2 seconds

    return () => clearTimeout(timer);
  }, [user, isAuthReady]); // Add isAuthReady dependency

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

    try {
      await addDoc(messagesRef, {
        text: msg.trim(),
        user: user.email,
        createdAt: serverTimestamp(),
      });
      setMsg("");
    } catch (error: any) {
      console.error("Error sending message:", error);
      if (error.code === 'permission-denied') {
        Alert.alert("Permission Error", "You don't have permission to send messages.");
      } else {
        Alert.alert("Error", "Failed to send message. Please try again.");
      }
    }
  };

  const sendImage = async () => {
    if (!user?.email) {
      Alert.alert("Error", "User not authenticated");
      return;
    }

    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (permissionResult.granted === false) {
        Alert.alert("Permission required", "Permission to access camera roll is required!");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const uri = result.assets[0].uri;
      
      Alert.alert("Uploading", "Please wait while image is being uploaded...");

      // Fixed: Use string constant instead of EncodingType
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });

      // Convert base64 to blob
      const response = await fetch(`data:image/jpeg;base64,${base64}`);
      const blob = await response.blob();

      const filename = `images/${Date.now()}_${user.uid}.jpg`;
      const storageRef = ref(storage, filename);

      await uploadBytes(storageRef, blob);
      const downloadURL = await getDownloadURL(storageRef);

      await addDoc(messagesRef, {
        user: user.email,
        imageUrl: downloadURL,
        createdAt: serverTimestamp(),
      });

      Alert.alert("Success", "Image sent successfully!");

    } catch (error: any) {
      console.error("Error sending image:", error);
      console.error("Error details:", JSON.stringify(error));
      Alert.alert("Error", `Failed to send image: ${error.message}`);
    }
  };

  // Show loading while auth is initializing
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
      {/* Header with logout */}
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
                onError={(error) => {
                  console.error("Image loading error:", error);
                }}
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
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderColor: '#E5E5EA',
    backgroundColor: '#f8f9fa',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  logoutButton: {
    backgroundColor: '#ff4444',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 15,
  },
  logoutText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  msgBox: {
    padding: 12,
    borderRadius: 12,
    marginVertical: 4,
    maxWidth: "80%",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  myMsg: { 
    backgroundColor: "#007AFF", 
    alignSelf: "flex-end",
  },
  otherMsg: { 
    backgroundColor: "#E5E5EA", 
    alignSelf: "flex-start",
  },
  sender: { 
    fontSize: 12, 
    fontWeight: "600", 
    marginBottom: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  inputRow: {
    flexDirection: "row",
    padding: 10,
    borderTopWidth: 1,
    borderColor: "#E5E5EA",
    alignItems: "flex-end",
    backgroundColor: '#fff',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    padding: 12,
    marginRight: 10,
    borderColor: "#E5E5EA",
    maxHeight: 100,
    fontSize: 16,
  },
  image: { 
    width: 200, 
    height: 150, 
    marginTop: 8, 
    borderRadius: 12,
    resizeMode: 'cover',
  },
  imageButton: {
    marginLeft: 8,
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIcon: {
    fontSize: 20,
    color: '#fff',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
});
